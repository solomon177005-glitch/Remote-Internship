# Project memory

## Product intent & audience

- InternPath (placeholder name): free remote 8-week tech internships for Indian college students.
- Core flows: public marketing → signup w/ consent → enrollment → offer letter → weekly learning/quizzes → project submissions → AI + commit review → admin approval → certificate (verifiable publicly at `/verify/:id`).
- Program structure: week 1 common (one quiz, 60% pass, unlimited retries, questions picked client-side from JSON bank); weeks 2–4 self-chosen project; weeks 5–8 project from admin idea list (auto-assigned by track if unpicked within 3 days of week 5). Milestones are soft ("suggested by" dates); single final deadline with 5-day grace. Five tracks: Web Dev, AI/ML, Data Analytics, App Development, UI/UX.
- Certificate tiers from AI score: 60–74 Completion, 75–89 Merit, 90+ Excellence. Nothing issues without admin approval.

## Brand personality & voice

- Trustworthy, encouraging, never punitive: "nobody fails" — low scores yield feedback + resubmission, not rejection.
- Commit-health reasons and AI feedback written in plain language.
- English only; consent and data-policy copy must be plain-language and transparent.

## Visual design & UX direction

- Clean, modern, trustworthy; indigo primary, white/slate backgrounds, Inter font, rounded cards, subtle shadows, smooth hover states.
- Desktop-first design, fully responsive/usable on mobile.
- Green "Verified" badge on verify page; clear "not found" state; clear errors (e.g., private GitHub repo).
- Offer letter + certificate PDFs generated in-browser (pdf-lib/jsPDF + QR library); certificate is landscape/elegant, links QR to `/verify/:id`; both regenerable from DB records.

## Decisions, constraints & rationale

- Stack: React + Vite + Tailwind + React Router; Supabase (auth incl. email + Google, DB with RLS, edge functions). `@/` path alias; lucide-react for icons (per `.bolt/prompt` global instructions).
- Tables: profiles, enrollments, offer_letters, weeks, quiz_attempts, projects, project_ideas, submissions, reviews, certificates. RLS: students see only own rows; admins see all; verify page reads only minimal public cert fields (non-revoked).
- Quizzes are pre-written JSON banks (20–30/week), no live AI calls; browser picks 10 at random.
- Commit analysis: rule-based serverless function using GitHub API with server-side token; checks ≥10 commits, 4+ days, no single commit >40% of lines, descriptive messages (flags "update"/"final"/"complete project"/multi-feature dumps), dates within program period; line details only for 10 largest + 20 earliest commits; label Healthy / Needs a look / Suspicious.
- AI review: Gemini API via edge function, key stored as server secret (never client-side); sends only key files (README, main sources, package file); result cached per submission.
- Admin revoke of certificates required an RLS policy fix (admins can UPDATE cert revoke state); resubmission notes are visible to students.
- Signup consent checkbox unticked by default; under-18 requires guardian name + email. Consent withdrawal pauses account; settings support data download (JSON) and typed-confirmation deletion.
- Seeded: 5 tracks, 8 weeks of placeholder content, 25 week-1 quiz questions, 10 project ideas, one admin account.
- Build passes; all views (public, student, admin) are implemented. Admin pages: overview stats, students table (search/filter/CSV), review queue (approve/request resubmission/open repo), content manager (weeks/quiz bank/ideas), certificates (revoke/re-issue, CSV).

## Open questions & assumptions

- Gemini API key must be added as a server secret before AI reviews generate; GitHub token optional (avoids rate limits).
- AI review currently triggers when a student opens a pending report — confirm desired trigger timing.
- "InternPath" is a placeholder name pending confirmation.