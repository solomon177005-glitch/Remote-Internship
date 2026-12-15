import { useEffect, useState } from 'react';
import { Award, FileText, Download, Loader2, AlertCircle, Lock, Sparkles } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { generateOfferLetterPdf, generateCertificatePdf } from '@/lib/pdf';
import type { Certificate, Enrollment, OfferLetter } from '@/lib/types';
import { formatDate } from '@/lib/utils';

export default function DocumentsPage() {
  const { user } = useAuth();
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [offer, setOffer] = useState<OfferLetter | null>(null);
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'offer' | 'certificate' | null>(null);

  useEffect(() => {
    async function load() {
      if (!user) return;
      const { data: enrollData, error: e1 } = await supabase
        .from('enrollments')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'enrolled')
        .maybeSingle();
      if (e1) {
        setError('Could not load your documents. Refresh to retry.');
        setLoading(false);
        return;
      }
      if (!enrollData) {
        setLoading(false);
        return;
      }
      setEnrollment(enrollData);
      const [{ data: offerData }, { data: certData }] = await Promise.all([
        supabase.from('offer_letters').select('*').eq('enrollment_id', enrollData.id).maybeSingle(),
        supabase.from('certificates').select('*').eq('user_id', user.id).maybeSingle(),
      ]);
      setOffer(offerData);
      setCertificate(certData);
      setLoading(false);
    }
    load();
  }, [user?.id]);

  async function downloadOffer() {
    if (!offer) return;
    setBusy('offer');
    try {
      await generateOfferLetterPdf(offer);
    } finally {
      setBusy(null);
    }
  }

  async function downloadCertificate() {
    if (!certificate) return;
    setBusy('certificate');
    try {
      await generateCertificatePdf(certificate);
    } finally {
      setBusy(null);
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="animate-spin text-slate-300" size={32} />
      </div>
    );
  }

  if (!enrollment) {
    return (
      <div className="max-w-xl mx-auto text-center py-16">
        <FileText className="mx-auto text-slate-300" size={40} />
        <h1 className="mt-4 text-2xl font-bold text-slate-900">No documents yet</h1>
        <p className="mt-2 text-slate-600">
          Enroll in the program to get your offer letter instantly.
        </p>
        <a href="/enroll" className="btn-primary mt-6">
          Go to enrollment
        </a>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">Your documents</h1>
        <p className="mt-2 text-slate-600">
          Generated in your browser from your records — re-download anytime.
        </p>
      </div>

      {/* Offer letter card */}
      <div className="card p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
              <FileText size={20} />
            </span>
            <div>
              <h2 className="font-semibold text-slate-900">Internship offer letter</h2>
              <p className="text-sm text-slate-500">
                {offer ? `Offer ID: ${offer.offer_id}` : 'Created when you enrolled'}
              </p>
            </div>
          </div>
          {offer && (
            <span className="badge bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
              Active
            </span>
          )}
        </div>

        {offer ? (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {[
                ['Name', offer.full_name],
                ['Track', offer.track],
                ['Duration', `${formatDate(offer.start_date)} – ${formatDate(offer.end_date)}`],
                ['Issued', formatDate(offer.issued_at)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-400">{k}</p>
                  <p className="mt-0.5 font-medium text-slate-800">{v}</p>
                </div>
              ))}
            </div>
            <button className="btn-primary mt-5" onClick={downloadOffer} disabled={busy !== null}>
              {busy === 'offer' ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Download size={16} />
              )}
              Download offer letter (PDF)
            </button>
          </>
        ) : (
          <p className="mt-4 text-sm text-slate-500">
            Your offer letter is generated automatically after enrollment.
          </p>
        )}
      </div>

      {/* Certificate card */}
      <div className="card p-7">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Award size={20} />
            </span>
            <div>
              <h2 className="font-semibold text-slate-900">Certificate</h2>
              {certificate && (
                <p className="text-sm text-slate-500">ID: {certificate.certificate_id}</p>
              )}
            </div>
          </div>
          {certificate && !certificate.revoked && (
            <span className="badge bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
              Issued
            </span>
          )}
        </div>

        {certificate ? (
          <>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {[
                ['Name', certificate.full_name],
                ['Track', certificate.track],
                ['Tier', certificate.tier],
                ['Completed', formatDate(certificate.completion_date)],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-slate-50 p-3.5">
                  <p className="text-xs text-slate-400">{k}</p>
                  <p className="mt-0.5 font-medium text-slate-800">{v}</p>
                </div>
              ))}
            </div>
            {certificate.revoked ? (
              <div className="mt-5 flex items-center gap-2 rounded-xl bg-red-50 text-red-700 text-sm px-4 py-3">
                <Lock size={16} /> This certificate was revoked by the program team.
              </div>
            ) : (
              <button
                className="btn-primary mt-5"
                onClick={downloadCertificate}
                disabled={busy !== null}
              >
                {busy === 'certificate' ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Download size={16} />
                )}
                Download certificate (PDF)
              </button>
            )}
          </>
        ) : (
          <div className="mt-4 flex items-start gap-3 rounded-xl bg-slate-50 ring-1 ring-slate-100 p-4">
            <Sparkles size={18} className="text-slate-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-slate-700">Not issued yet</p>
              <p className="mt-0.5 text-slate-500">
                Your certificate is issued after the program team approves your final
                submission. Keep going with your {enrollment.track} track!
              </p>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 text-red-700 text-sm px-4 py-3">
          <AlertCircle size={16} /> {error}
        </div>
      )}
    </div>
  );
}
