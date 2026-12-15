import { useEffect, useState } from 'react';
import { Loader2, AlertCircle, Ban, RotateCcw, Download } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Certificate } from '@/lib/types';
import { formatDate, downloadCsv } from '@/lib/utils';

export default function AdminCertificatesPage() {
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from('certificates')
        .select('*')
        .order('issued_at', { ascending: false });
      if (error) setError('Could not load certificates. Refresh to retry.');
      else setCerts(data ?? []);
      setLoading(false);
    }
    load();
  }, []);

  async function toggleRevoke(cert: Certificate) {
    setBusyId(cert.id);
    setError(null);
    setNotice(null);
    const { error } = await supabase
      .from('certificates')
      .update({ revoked: !cert.revoked })
      .eq('id', cert.id);
    if (error) {
      setError(error.message.includes('permission') ? 'Could not update — service-role action needed.' : 'Update failed.');
    } else {
      setCerts((prev) => prev.map((c) => (c.id === cert.id ? { ...c, revoked: !cert.revoked } : c)));
      setNotice(cert.revoked ? `Certificate ${cert.certificate_id} re-issued.` : `Certificate ${cert.certificate_id} revoked.`);
    }
    setBusyId(null);
  }

  function exportCsv() {
    downloadCsv(
      `internpath-certificates-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Certificate ID', 'Student', 'Track', 'Tier', 'Completed', 'Revoked', 'Issued'],
      certs.map((c) => [c.certificate_id, c.full_name, c.track, c.tier, formatDate(c.completion_date), c.revoked ? 'Yes' : 'No', formatDate(c.issued_at)]),
    );
  }

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="animate-spin text-slate-300" size={32} />
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Certificates</h1>
          <p className="mt-1 text-slate-600">{certs.length} issued, {certs.filter((c) => c.revoked).length} revoked</p>
        </div>
        <button className="btn-secondary" onClick={exportCsv} disabled={certs.length === 0}>
          <Download size={16} /> Export CSV
        </button>
      </div>

      {notice && (
        <div className="mt-4 rounded-xl bg-emerald-50 text-emerald-700 text-sm px-4 py-3 max-w-2xl">{notice}</div>
      )}
      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 text-red-700 text-sm px-4 py-3 max-w-2xl">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      <div className="mt-5 card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className="bg-slate-50">
              <tr>
                {['Certificate ID', 'Student', 'Track', 'Tier', 'Completed', 'Status', 'Actions'].map((h) => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {certs.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/60 transition">
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-700">{c.certificate_id}</td>
                  <td className="px-5 py-3.5 font-medium text-slate-900">{c.full_name}</td>
                  <td className="px-5 py-3.5 text-slate-600">{c.track}</td>
                  <td className="px-5 py-3.5">
                    <span className={`badge ${c.tier === 'Excellence' ? 'bg-indigo-50 text-indigo-700' : c.tier === 'Merit' ? 'bg-sky-50 text-sky-700' : 'bg-slate-100 text-slate-600'}`}>
                      {c.tier}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-slate-500">{formatDate(c.completion_date)}</td>
                  <td className="px-5 py-3.5">
                    <span className={`badge ${c.revoked ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'}`}>
                      {c.revoked ? 'Revoked' : 'Active'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-2">
                      <a
                        href={`/verify/${c.certificate_id}`}
                        className="text-indigo-600 hover:underline text-xs font-medium"
                      >
                        Verify page
                      </a>
                      <button
                        onClick={() => toggleRevoke(c)}
                        disabled={busyId === c.id}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ring-1 transition disabled:opacity-40 ${
                          c.revoked
                            ? 'text-emerald-700 ring-emerald-200 hover:bg-emerald-50'
                            : 'text-red-600 ring-red-200 hover:bg-red-50'
                        }`}
                      >
                        {busyId === c.id ? (
                          <Loader2 size={13} className="animate-spin" />
                        ) : c.revoked ? (
                          <RotateCcw size={13} />
                        ) : (
                          <Ban size={13} />
                        )}
                        {c.revoked ? 'Re-issue' : 'Revoke'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {certs.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-slate-400">
                    No certificates issued yet. Approve submissions in the review queue.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
