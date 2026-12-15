import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Download,
  Loader2,
  AlertCircle,
  ShieldOff,
  Trash2,
  CheckCircle2,
  FileJson,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';

export default function SettingsPage() {
  const { user, profile, signOut } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<'data' | 'withdraw' | 'delete' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState('');

  useEffect(() => {
    if (profile && !profile.consent_given_at) {
      setNotice('You have withdrawn consent. Your account is paused until you consent again.');
    }
  }, [profile?.consent_given_at]);

  async function downloadData() {
    if (!user) return;
    setBusy('data');
    setError(null);
    try {
      const [profileRes, enrollRes, offerRes, compRes, quizRes, projRes, subRes, certRes] =
        await Promise.all([
          supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
          supabase.from('enrollments').select('*').eq('user_id', user.id),
          supabase.from('offer_letters').select('*').eq('user_id', user.id),
          supabase.from('week_completions').select('*').eq('user_id', user.id),
          supabase.from('quiz_attempts').select('*').eq('user_id', user.id),
          supabase.from('projects').select('*').eq('user_id', user.id),
          supabase.from('submissions').select('*').eq('user_id', user.id),
          supabase.from('certificates').select('*').eq('user_id', user.id),
        ]);
      const errors = [profileRes.error, enrollRes.error, offerRes.error, compRes.error, quizRes.error, projRes.error, subRes.error, certRes.error];
      if (errors.some(Boolean)) throw new Error('Could not fetch all your data. Try again.');
      const bundle = {
        exported_at: new Date().toISOString(),
        profile: profileRes.data,
        enrollments: enrollRes.data,
        offer_letters: offerRes.data,
        week_completions: compRes.data,
        quiz_attempts: quizRes.data,
        projects: projRes.data,
        submissions: subRes.data,
        certificates: certRes.data,
      };
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `internpath-my-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice('Your data export has been downloaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed. Try again.');
    } finally {
      setBusy(null);
    }
  }

  async function withdrawConsent() {
    if (!user) return;
    setBusy('withdraw');
    setError(null);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ consent_given_at: null })
        .eq('id', user.id);
      if (error) throw error;
      setNotice('Consent withdrawn. Your account is paused; you can re-consent anytime.');
      window.setTimeout(() => signOut().then(() => navigate('/')), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not withdraw consent.');
    } finally {
      setBusy(null);
    }
  }

  async function deleteAccount() {
    if (!user || confirmDelete.toLowerCase() !== 'delete') return;
    setBusy('delete');
    setError(null);
    try {
      // Clear our own rows first (auth user deletion itself is done by the program team).
      await Promise.all([
        supabase.from('enrollments').delete().eq('user_id', user.id),
        supabase.from('week_completions').delete().eq('user_id', user.id),
        supabase.from('quiz_attempts').delete().eq('user_id', user.id),
        supabase.from('projects').delete().eq('user_id', user.id),
        supabase.from('submissions').delete().eq('user_id', user.id),
        supabase.from('certificates').delete().eq('user_id', user.id),
        supabase.from('profiles').delete().eq('id', user.id),
      ]);
      await signOut();
      navigate('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete your data.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Settings</h1>
        <p className="mt-2 text-slate-600">
          Manage your data and your consent. Changes here take effect immediately.
        </p>
      </div>

      {notice && (
        <div className="flex items-start gap-2 rounded-xl bg-emerald-50 text-emerald-700 text-sm px-4 py-3">
          <CheckCircle2 size={16} className="shrink-0 mt-0.5" /> {notice}
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 rounded-xl bg-red-50 text-red-700 text-sm px-4 py-3">
          <AlertCircle size={16} className="shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {/* Download data */}
      <div className="card p-7">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <FileJson size={18} className="text-indigo-600" /> Download my data
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Get a complete copy of everything we store about you as a JSON file: profile,
          enrollment, offer letter, quiz attempts, projects, submissions and certificates.
        </p>
        <button className="btn-primary mt-4" onClick={downloadData} disabled={busy !== null}>
          {busy === 'data' ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
          Export my data
        </button>
      </div>

      {/* Withdraw consent */}
      <div className="card p-7">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <ShieldOff size={18} className="text-amber-600" /> Withdraw consent
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          Pause all processing of your data. You keep your records but stop participating.
          You can re-consent by signing in again later.
        </p>
        <button className="btn-secondary mt-4" onClick={withdrawConsent} disabled={busy !== null}>
          {busy === 'withdraw' ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <ShieldOff size={16} />
          )}
          Withdraw consent
        </button>
      </div>

      {/* Delete account */}
      <div className="card p-7 ring-red-100">
        <h2 className="flex items-center gap-2 font-semibold text-slate-900">
          <Trash2 size={18} className="text-red-600" /> Delete my account and data
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          This permanently removes your enrollment, submissions, and personal data. Certificates
          already issued cannot be re-issued after this. This cannot be undone.
        </p>
        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <input
            className="input sm:max-w-xs"
            placeholder='Type "delete" to confirm'
            value={confirmDelete}
            onChange={(e) => setConfirmDelete(e.target.value)}
          />
          <button
            className="rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-500 disabled:opacity-40"
            onClick={deleteAccount}
            disabled={busy !== null || confirmDelete.toLowerCase() !== 'delete'}
          >
            {busy === 'delete' ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
            Delete everything
          </button>
        </div>
      </div>
    </div>
  );
}
