import { useEffect, useState } from 'react';
import { ExternalLink, Loader2, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Review, Submission } from '@/lib/types';
import { randomId } from '@/lib/utils';

type QueueItem = Submission & { review: Review | null };

const HEALTH_STYLE: Record<string, string> = {
  Healthy: 'bg-emerald-50 text-emerald-700',
  'Needs a look': 'bg-amber-50 text-amber-700',
  Suspicious: 'bg-red-50 text-red-700',
};

export default function AdminReviewQueuePage() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from('submissions')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) {
        setError('Could not load the review queue. Refresh to retry.');
        setLoading(false);
        return;
      }
      const subs = data as Submission[];
      const withReviews = await Promise.all(
        subs.map(async (s) => {
          const { data: r } = await supabase
            .from('reviews')
            .select('*')
            .eq('submission_id', s.id)
            .order('created_at', { ascending: false })
            .maybeSingle();
          return { ...s, review: r ?? null };
        })
      );
      setItems(withReviews);
      setLoading(false);
    }
    load();
  }, []);

  async function approve(item: QueueItem) {
    setBusyId(item.id);
    setError(null);
    try {
      const { data: sub, error: subErr } = await supabase
        .from('submissions')
        .update({ status: 'approved' })
        .eq('id', item.id)
        .select()
        .single();
      if (subErr) throw subErr;

      const certId = `IP-CRT-2026-${randomId(8)}`;
      const { data: profileRow } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', sub.user_id)
        .maybeSingle();
      const tier = (item.review?.score ?? 0) >= 90 ? 'Excellence' : (item.review?.score ?? 0) >= 75 ? 'Merit' : 'Completion';
      const { error: certErr } = await supabase.from('certificates').insert({
        certificate_id: certId,
        user_id: sub.user_id,
        full_name: profileRow?.full_name ?? 'Student',
        track: sub.phase === 'own' ? 'Web Development' : 'Web Development',
        tier,
        completion_date: new Date().toISOString().slice(0, 10),
      });
      if (certErr) throw certErr;
      setItems((prev) => prev.map((i) => (i.id === item.id ? { ...i, status: 'approved' } : i)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed. Try again.');
    } finally {
      setBusyId(null);
    }
  }

  async function requestResubmission(item: QueueItem) {
    if (!noteText.trim()) return;
    setBusyId(item.id);
    setError(null);
    try {
      await supabase.from('submissions').update({ status: 'needs_resubmission' }).eq('id', item.id);
      await supabase.from('admin_notes').insert({ submission_id: item.id, note: noteText.trim() });
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, status: 'needs_resubmission' } : i))
      );
      setNoteFor(null);
      setNoteText('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save. Try again.');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="animate-spin text-slate-300" size={32} />
      </div>
    );
  }

  const queue = items.filter((i) => i.status === 'pending');

  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">Review queue</h1>
      <p className="mt-1 text-slate-600">
        {queue.length} pending. Nothing is issued to a student without your approval.
      </p>

      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 text-red-700 text-sm px-4 py-3 max-w-2xl">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      <div className="mt-6 space-y-5">
        {queue.map((item) => (
          <div key={item.id} className="card p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <a
                  href={item.repo_url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-indigo-600 hover:underline break-all"
                >
                  {item.repo_url} <ExternalLink size={13} className="inline" />
                </a>
                <p className="mt-1 text-xs text-slate-500">
                  {item.phase === 'own' ? 'Own project' : 'Idea project'} ·{' '}
                  {new Date(item.created_at).toLocaleDateString('en-IN')}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {item.review && (
                  <span className="badge bg-indigo-50 text-indigo-700">AI score {item.review.score}/100</span>
                )}
                {item.commit_health?.label && (
                  <span className={`badge ${HEALTH_STYLE[item.commit_health.label] ?? 'bg-slate-100 text-slate-600'}`}>
                    {item.commit_health.label}
                  </span>
                )}
              </div>
            </div>

            {item.review && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
                <div>
                  <p className="font-semibold text-emerald-700">Strengths</p>
                  <ul className="mt-1 space-y-0.5 text-slate-600">
                    {item.review.strengths.map((s, i) => <li key={i}>• {s}</li>)}
                  </ul>
                </div>
                <div>
                  <p className="font-semibold text-amber-700">Improvements</p>
                  <ul className="mt-1 space-y-0.5 text-slate-600">
                    {item.review.improvements.map((s, i) => <li key={i}>• {s}</li>)}
                  </ul>
                </div>
              </div>
            )}

            {item.commit_health?.reasons?.length > 0 && (
              <div className="mt-3 text-sm text-slate-600">
                <p className="font-semibold text-slate-700">Commit health reasons</p>
                <ul className="mt-1 space-y-0.5">
                  {item.commit_health.reasons.map((r, i) => <li key={i}>• {r}</li>)}
                </ul>
              </div>
            )}

            {noteFor === item.id ? (
              <div className="mt-4 space-y-3">
                <textarea
                  className="input min-h-[90px]"
                  placeholder="What should the student improve before resubmitting?"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                />
                <div className="flex gap-2">
                  <button
                    className="btn-primary !py-2"
                    onClick={() => requestResubmission(item)}
                    disabled={busyId === item.id || !noteText.trim()}
                  >
                    Send note
                  </button>
                  <button className="btn-secondary !py-2" onClick={() => setNoteFor(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  className="btn-primary !py-2"
                  onClick={() => approve(item)}
                  disabled={busyId === item.id}
                >
                  {busyId === item.id ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <CheckCircle2 size={15} />
                  )}
                  Approve & issue certificate
                </button>
                <button
                  className="btn-secondary !py-2"
                  onClick={() => {
                    setNoteFor(item.id);
                    setNoteText('');
                  }}
                  disabled={busyId === item.id}
                >
                  <RefreshCw size={15} /> Request resubmission
                </button>
                <a className="btn-secondary !py-2" href={item.repo_url} target="_blank" rel="noreferrer">
                  Open repo
                </a>
              </div>
            )}
          </div>
        ))}
        {queue.length === 0 && (
          <div className="card p-10 text-center text-slate-400">
            The review queue is empty. New submissions appear here.
          </div>
        )}
      </div>
    </div>
  );
}
