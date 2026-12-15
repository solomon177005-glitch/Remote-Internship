import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2, AlertCircle, ExternalLink, HeartPulse, Sparkles, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Submission, Review, AdminNote } from '@/lib/types';

const HEALTH_STYLE: Record<string, string> = {
  Healthy: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'Needs a look': 'bg-amber-50 text-amber-700 ring-amber-200',
  Suspicious: 'bg-red-50 text-red-700 ring-red-200',
};

const STATUS_STYLE: Record<string, string> = {
  approved: 'bg-emerald-50 text-emerald-700',
  needs_resubmission: 'bg-amber-50 text-amber-700',
  pending: 'bg-slate-100 text-slate-600',
};

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export default function ReviewReportPage() {
  const { submissionId } = useParams<{ submissionId: string }>();
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [notes, setNotes] = useState<AdminNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const { data: subData, error: subError } = await supabase
        .from('submissions')
        .select('*')
        .eq('id', submissionId)
        .maybeSingle();
      if (subError || !subData) {
        setError('Submission not found or not accessible.');
        setLoading(false);
        return;
      }
      setSubmission(subData);
      const [{ data: reviewData }, { data: noteData }] = await Promise.all([
        supabase.from('reviews').select('*').eq('submission_id', subData.id).order('created_at', { ascending: false }).maybeSingle(),
        supabase.from('admin_notes').select('*').eq('submission_id', subData.id).order('created_at', { ascending: false }),
      ]);
      setReview(reviewData);
      setNotes(noteData ?? []);

      // Kick off (or fetch the cached) AI review once the submission exists.
      if (!reviewData) {
        try {
          const { data: session } = await supabase.auth.getSession();
          const token = session.session?.access_token;
          if (token) {
            const res = await fetch(`${SUPABASE_URL}/functions/v1/ai-review`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
                Apikey: SUPABASE_ANON_KEY,
              },
              body: JSON.stringify({ submission_id: subData.id }),
            });
            const body = await res.json().catch(() => null);
            if (res.ok && body?.review) setReview(body.review as Review);
          }
        } catch {
          // The page already explains the review is being generated; refresh will pick it up.
        }
      }

      setLoading(false);
    }
    load();
  }, [submissionId]);

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="animate-spin text-slate-300" size={32} />
      </div>
    );
  }

  if (error || !submission) {
    return (
      <div className="max-w-xl mx-auto text-center py-16">
        <AlertCircle className="mx-auto text-amber-400" size={40} />
        <p className="mt-4 text-slate-600">{error ?? 'Submission not found.'}</p>
        <Link to="/submit" className="btn-secondary mt-6">Back to submissions</Link>
      </div>
    );
  }

  const health = submission.commit_health;

  return (
    <div className="max-w-3xl mx-auto">
      <Link to="/submit" className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800 transition">
        <ArrowLeft size={16} /> Submissions
      </Link>

      <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Review report</h1>
          <p className="mt-1 text-sm text-slate-500">
            {submission.phase === 'own' ? 'Own project' : 'Idea project'} ·{' '}
            {new Date(submission.created_at).toLocaleDateString('en-IN')}
          </p>
        </div>
        <span className={`badge !px-3 !py-1.5 ${STATUS_STYLE[submission.status]}`}>
          {submission.status === 'approved'
            ? 'Approved'
            : submission.status === 'needs_resubmission'
              ? 'Needs resubmission'
              : 'Pending review'}
        </span>
      </div>

      <a
        href={submission.repo_url}
        target="_blank"
        rel="noreferrer"
        className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:underline"
      >
        Open repo on GitHub <ExternalLink size={14} />
      </a>

      {/* AI review */}
      <div className="mt-8 card p-7">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <Sparkles size={18} className="text-indigo-600" /> AI code review
        </h2>
        {review ? (
          <>
            <div className="mt-5 flex items-end gap-4">
              <span className="text-5xl font-bold text-slate-900">{review.score}</span>
              <span className="text-slate-400 mb-1.5">/ 100</span>
              <div className="ml-auto text-right mb-1">
                <p className="text-xs text-slate-400">Tier this score earns</p>
                <p className="font-semibold text-slate-800">
                  {review.score >= 90 ? 'Excellence' : review.score >= 75 ? 'Merit' : 'Completion'}
                </p>
              </div>
            </div>
            <div className="mt-3 h-2.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-700"
                style={{ width: `${review.score}%` }}
              />
            </div>
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              <div>
                <h3 className="text-sm font-semibold text-emerald-700">Strengths</h3>
                <ul className="mt-2 space-y-1.5">
                  {review.strengths.map((s, i) => (
                    <li key={i} className="text-sm text-slate-600">• {s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-amber-700">Improvements</h3>
                <ul className="mt-2 space-y-1.5">
                  {review.improvements.map((s, i) => (
                    <li key={i} className="text-sm text-slate-600">• {s}</li>
                  ))}
                </ul>
              </div>
            </div>
            {review.structure_notes && (
              <div className="mt-6 rounded-xl bg-slate-50 p-4">
                <h3 className="text-sm font-semibold text-slate-700">Code structure notes</h3>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{review.structure_notes}</p>
              </div>
            )}
          </>
        ) : (
          <p className="mt-4 text-sm text-slate-500">
            Your AI review is being generated. Refresh this page in a minute — it will appear
            here automatically.
          </p>
        )}
      </div>

      {/* Commit health */}
      <div className="mt-5 card p-7">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <HeartPulse size={18} className="text-indigo-600" /> Commit health
        </h2>
        {health && health.label ? (
          <>
            <span className={`badge mt-4 ring-1 !px-3 !py-1.5 ${HEALTH_STYLE[health.label] ?? ''}`}>
              {health.label}
            </span>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                ['Commits', health.commitCount],
                ['Days with commits', health.daysWithCommits],
                ['Repo public', health.repoPublic ? 'Yes' : 'No'],
                ['README', health.hasReadme ? 'Yes' : 'No'],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-400">{label}</p>
                  <p className="mt-0.5 font-semibold text-slate-900">{String(value)}</p>
                </div>
              ))}
            </div>
            {health.reasons?.length > 0 && (
              <div className="mt-4">
                <h3 className="text-sm font-semibold text-slate-700">What we noticed</h3>
                <ul className="mt-2 space-y-1.5">
                  {health.reasons.map((r, i) => (
                    <li key={i} className="text-sm text-slate-600">• {r}</li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <p className="mt-4 text-sm text-slate-500">Commit analysis pending.</p>
        )}
      </div>

      {/* Admin notes */}
      {notes.length > 0 && (
        <div className="mt-5 card p-7">
          <h2 className="font-semibold text-slate-900">Reviewer notes</h2>
          <div className="mt-3 space-y-3">
            {notes.map((n) => (
              <div key={n.id} className="rounded-xl bg-slate-50 p-4">
                <p className="text-sm text-slate-700">{n.note}</p>
                <p className="mt-1.5 text-xs text-slate-400">
                  {new Date(n.created_at).toLocaleDateString('en-IN')}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {submission.status === 'needs_resubmission' && (
        <div className="mt-6 card p-6 bg-amber-50/50 ring-amber-100">
          <h2 className="font-semibold text-amber-800 flex items-center gap-2">
            <RefreshCw size={16} /> Nobody fails here
          </h2>
          <p className="mt-1.5 text-sm text-amber-700">
            Address the feedback above, push your improvements, and submit the repo again.
            Resubmissions are normal and expected.
          </p>
          <Link to="/submit" className="btn-primary mt-4">Resubmit repo</Link>
        </div>
      )}
    </div>
  );
}
