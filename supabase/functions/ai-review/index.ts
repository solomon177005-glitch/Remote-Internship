import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const KEY_FILE_NAMES = ["README.md", "readme.md", "package.json", "requirements.txt", "index.html", "main.py", "app.py", "index.js", "App.js", "index.tsx", "App.tsx"];

type AiReview = {
  score: number;
  strengths: string[];
  improvements: string[];
  structure_notes: string;
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const { submission_id } = await req.json();
    if (typeof submission_id !== "string") {
      return new Response(JSON.stringify({ error: "submission_id is required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // 1. Cache: return the existing review if one is already stored.
    const { data: existing } = await admin
      .from("reviews")
      .select("*")
      .eq("submission_id", submission_id)
      .order("created_at", { ascending: false })
      .maybeSingle();
    if (existing) {
      return new Response(JSON.stringify({ review: existing, cached: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: sub } = await admin.from("submissions").select("*").eq("id", submission_id).maybeSingle();
    if (!sub) {
      return new Response(JSON.stringify({ error: "Submission not found." }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const match = sub.repo_url.match(/^https?:\/\/github\.com\/([A-Za-z0-9-_.]+)\/([A-Za-z0-9-_.]+?)(?:\.git)?\/?$/);
    if (!match) {
      return new Response(JSON.stringify({ error: "Stored repo URL is not a valid GitHub URL." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const [, owner, repo] = match;
    const ghHeaders: Record<string, string> = { Accept: "application/vnd.github+json", "User-Agent": "InternPath-Review" };
    const ghToken = Deno.env.get("GITHUB_TOKEN");
    if (ghToken) ghHeaders.Authorization = `Bearer ${ghToken}`;

    // 2. Fetch only key files, not the whole repo.
    const fileTexts: string[] = [];
    const treeRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/git/trees/HEAD?recursive=1`, { headers: ghHeaders });
    let candidatePaths: string[] = KEY_FILE_NAMES;
    if (treeRes.ok) {
      const treeJson = await treeRes.json();
      const paths: string[] = (treeJson?.tree ?? [])
        .filter((t: { type: string }) => t.type === "blob")
        .map((t: { path: string }) => t.path);
      const sourcePaths = paths.filter((p) => /\.(js|jsx|ts|tsx|py|java|kt|dart|css|html)$/.test(p)).slice(0, 6);
      const readmePath = paths.find((p) => /^readme\.md$/i.test(p));
      const pkgPath = paths.find((p) => /package\.json$/.test(p));
      candidatePaths = [readmePath, pkgPath, ...sourcePaths].filter((p): p is string => Boolean(p));
    }
    for (const path of candidatePaths.slice(0, 8)) {
      const rawRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${encodeURIComponent(path)}`, { headers: ghHeaders });
      if (!rawRes.ok) continue;
      const rawJson = await rawRes.json();
      if (rawJson?.content && rawJson?.encoding === "base64") {
        const text = atob(rawJson.content.replace(/\n/g, ""));
        fileTexts.push(`--- ${path} ---\n${text.slice(0, 6000)}`);
      }
    }
    if (fileTexts.length === 0) {
      return new Response(JSON.stringify({ error: "Could not read any key files from this repo." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. Gemini API (key is a server secret, never in client code).
    const geminiKey = Deno.env.get("GEMINI_API_KEY");
    if (!geminiKey) {
      return new Response(JSON.stringify({ error: "AI review is not configured yet. Try again later." }), {
        status: 503,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const prompt = `You are reviewing a student internship project submission. Score it 0-100 and reply ONLY with JSON matching exactly:
{"score": <0-100 integer>, "strengths": ["..."], "improvements": ["..."], "structure_notes": "..."}
Be encouraging but honest. 60+ means completion, 75+ merit, 90+ excellence. Nobody fails: below 60 means detailed improvement feedback.

Project files:
${fileTexts.join("\n\n").slice(0, 40000)}`;

    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, responseMimeType: "application/json" },
        }),
      }
    );
    if (!geminiRes.ok) {
      return new Response(JSON.stringify({ error: `Gemini API error (${geminiRes.status}).` }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const geminiJson = await geminiRes.json();
    const rawText: string | undefined = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return new Response(JSON.stringify({ error: "AI returned an empty review. Try again." }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    let parsed: AiReview;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return new Response(JSON.stringify({ error: "AI review came back unreadable. Try again." }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (typeof parsed.score !== "number" || !Array.isArray(parsed.strengths) || !Array.isArray(parsed.improvements)) {
      return new Response(JSON.stringify({ error: "AI review was missing fields. Try again." }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: review, error: insertError } = await admin
      .from("reviews")
      .insert({
        submission_id,
        score: Math.max(0, Math.min(100, Math.round(parsed.score))),
        strengths: parsed.strengths.slice(0, 6).map(String),
        improvements: parsed.improvements.slice(0, 6).map(String),
        structure_notes: String(parsed.structure_notes ?? "").slice(0, 2000),
      })
      .select()
      .single();
    if (insertError) {
      return new Response(JSON.stringify({ error: "Could not save the review." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ review, cached: false }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Review failed." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
