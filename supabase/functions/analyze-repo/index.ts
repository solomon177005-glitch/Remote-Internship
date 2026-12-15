import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const BAD_MESSAGES = new Set([
  "update",
  "updates",
  "final",
  "final version",
  "changes",
  "change",
  "fix",
  "fixed",
  "asdf",
  "asdfgh",
  "test",
  "commit",
  "initial commit",
  "done",
  "ok",
  "temp",
  "tmp",
  "wip",
]);

const AGGREGATE_PATTERNS = [
  /complete (the )?project/i,
  /added everything/i,
  /all features/i,
  /whole project/i,
  /final submission/i,
];

function isDescriptive(message: string): boolean {
  const m = message.trim();
  if (m.length < 8) return false;
  if (BAD_MESSAGES.has(m.toLowerCase())) return false;
  if (AGGREGATE_PATTERNS.some((p) => p.test(m))) return false;
  const words = m.split(/\s+/).length;
  return words >= 2;
}

function isAggregateMessage(message: string): boolean {
  const m = message.trim();
  if (AGGREGATE_PATTERNS.some((p) => p.test(m))) return true;
  // e.g. "added login, signup, dashboard and settings" — lists multiple features
  return (m.match(/,/g)?.length ?? 0) >= 3 || /\band\b.*(and|,)/i.test(m) && m.length > 40;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: userData } = await supabase.auth.getUser();
    if (!userData?.user) {
      return new Response(JSON.stringify({ error: "Sign in to submit." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { repo_url } = await req.json();
    if (typeof repo_url !== "string") {
      return new Response(JSON.stringify({ error: "repo_url is required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const match = repo_url.match(
      /^https?:\/\/github\.com\/([A-Za-z0-9-_.]+)\/([A-Za-z0-9-_.]+?)(?:\.git)?\/?$/
    );
    if (!match) {
      return new Response(
        JSON.stringify({ error: "Enter a valid GitHub repo URL, e.g. https://github.com/you/your-project" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    const [, owner, repo] = match;

    const ghHeaders: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "InternPath-Review",
    };
    const ghToken = Deno.env.get("GITHUB_TOKEN");
    if (ghToken) ghHeaders.Authorization = `Bearer ${ghToken}`;

    // 1. Repo exists and is public?
    const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, { headers: ghHeaders });
    if (repoRes.status === 404) {
      return new Response(
        JSON.stringify({
          error:
            "Repository not found or PRIVATE. Make it public on GitHub (Settings → General → Danger Zone → Change visibility), then submit again.",
          commit_health: { repoPublic: false, hasReadme: false, label: "Suspicious", reasons: ["Repo is private or does not exist."], commitCount: 0, daysWithCommits: 0 },
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }
    if (!repoRes.ok) {
      return new Response(JSON.stringify({ error: `GitHub API error (${repoRes.status}). Try again shortly.` }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const repoJson = await repoRes.json();
    if (repoJson.private === true) {
      return new Response(
        JSON.stringify({
          error:
            "This repository is PRIVATE. Make it public on GitHub (Settings → General → Danger Zone → Change visibility), then submit again.",
          commit_health: { repoPublic: false, hasReadme: false, label: "Suspicious", reasons: ["Repo is private."], commitCount: 0, daysWithCommits: 0 },
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 2. README present?
    const readmeRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/readme`, { headers: ghHeaders });
    const hasReadme = readmeRes.ok;

    // 3. Commits (up to 100 for analysis)
    const commitsRes = await fetch(
      `https://api.github.com/repos/${owner}/${repo}/commits?per_page=100`,
      { headers: ghHeaders }
    );
    if (!commitsRes.ok) {
      return new Response(JSON.stringify({ error: "Could not fetch commits from GitHub. Try again shortly." }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const commits = await commitsRes.json();
    const commitCount = Array.isArray(commits) ? commits.length : 0;
    const dates: string[] = [];
    const messages: string[] = [];
    const shas: { sha: string; date: string; message: string }[] = [];
    for (const c of commits ?? []) {
      const date = c?.commit?.author?.date ? String(c.commit.author.date).slice(0, 10) : null;
      const message = c?.commit?.message ?? "";
      if (date) dates.push(date);
      messages.push(message.split("\n")[0]);
      if (date) shas.push({ sha: c.sha, date, message: message.split("\n")[0] });
    }
    const daysWithCommits = new Set(dates).size;

    const reasons: string[] = [];
    let points = 0;
    if (commitCount >= 10) points++;
    else reasons.push(`Only ${commitCount} commit(s). Aim for 10+ small commits across the project.`);
    if (daysWithCommits >= 4) points++;
    else reasons.push(`Commits land on just ${daysWithCommits} day(s). Steady work on 4+ different days looks far healthier.`);
    if (hasReadme) points++;
    else reasons.push("No README found. Add one explaining what the project is and how to run it.");
    const descriptiveShare = commitCount ? messages.filter(isDescriptive).length / commitCount : 0;
    if (descriptiveShare >= 0.6) points++;
    else reasons.push("Most commit messages are vague (like \"update\" or \"final\"). Write messages that say what changed and why.");

    // line-share check on the 10 largest + 20 earliest commits needs per-commit stats
    let maxShare = 0;
    try {
      const detailShas = [...shas.slice(0, 20), ...shas.slice(-10)];
      const stats = await Promise.all(
        detailShas.map(async (s) => {
          const r = await fetch(`https://api.github.com/repos/${owner}/${repo}/commits/${s.sha}`, { headers: ghHeaders });
          if (!r.ok) return 0;
          const j = await r.json();
          const additions = (j?.stats?.additions as number) ?? 0;
          const deletions = (j?.stats?.deletions as number) ?? 0;
          return additions + deletions;
        })
      );
      const total = stats.reduce((a, b) => a + b, 0);
      if (total > 0) maxShare = Math.max(...stats) / total;
      if (maxShare > 0.4) {
        reasons.push("One single commit holds more than 40% of all the code. Break big drops of code into smaller commits.");
      } else {
        points++;
      }
    } catch {
      reasons.push("Could not measure per-commit size (GitHub rate limit?). We judged on the other signals.");
    }

    // Aggregate / suspicious messages
    const aggregates = messages.filter(isAggregateMessage);
    if (aggregates.length > 0) {
      reasons.push(`These commit messages bundle too much at once: "${aggregates.slice(0, 3).join('", "')}". Commit each feature separately.`);
    }

    // Commit dates inside program period (soft note only — enrollment dates unknown here)
    const years = new Set(dates.map((d) => d.slice(0, 4)));
    if (years.size > 0 && (years.has("2023") || years.has("2024"))) {
      reasons.push("Some commits are from before this cohort started — reuse of an old project is easy to spot.");
    }

    const label = points >= 4 && aggregates.length === 0 ? "Healthy" : points >= 2 ? "Needs a look" : "Suspicious";

    const commit_health = {
      label,
      reasons,
      commitCount,
      daysWithCommits,
      repoPublic: true,
      hasReadme,
    };

    return new Response(JSON.stringify({ commit_health }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Analysis failed." }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
