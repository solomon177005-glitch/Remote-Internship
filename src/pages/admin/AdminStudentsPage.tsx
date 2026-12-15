import { useEffect, useMemo, useState } from 'react';
import { Search, Download, Loader2, AlertCircle } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { TRACKS } from '@/lib/types';
import { formatDate, downloadCsv } from '@/lib/utils';

type Row = {
  user_id: string;
  full_name: string;
  email: string;
  track: string | null;
  college: string | null;
  github_username: string | null;
  status: string | null;
  created_at: string | null;
};

export default function AdminStudentsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [track, setTrack] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from('enrollments')
        .select('user_id, full_name, email, track, college, github_username, status, created_at')
        .order('created_at', { ascending: false });
      if (error) setError('Could not load students. Refresh to retry.');
      else setRows(data ?? []);
      setLoading(false);
    }
    load();
  }, []);

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (track && r.track !== track) return false;
        if (status && r.status !== status) return false;
        if (search) {
          const q = search.toLowerCase();
          return (
            r.full_name.toLowerCase().includes(q) ||
            r.email.toLowerCase().includes(q) ||
            r.college?.toLowerCase().includes(q) ||
            r.github_username?.toLowerCase().includes(q)
          );
        }
        return true;
      }),
    [rows, search, track, status]
  );

  function exportCsv() {
    downloadCsv(
      `internpath-students-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Name', 'Email', 'Track', 'College', 'GitHub', 'Status', 'Enrolled on'],
      filtered.map((r) => [r.full_name, r.email, r.track, r.college, r.github_username, r.status, formatDate(r.created_at)]),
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
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Students</h1>
          <p className="mt-1 text-slate-600">{filtered.length} of {rows.length} shown</p>
        </div>
        <button className="btn-secondary" onClick={exportCsv} disabled={filtered.length === 0}>
          <Download size={16} /> Export CSV
        </button>
      </div>

      <div className="mt-6 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            className="input !pl-10"
            placeholder="Search name, email, college, GitHub…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="input sm:max-w-[180px]" value={track} onChange={(e) => setTrack(e.target.value)}>
          <option value="">All tracks</option>
          {TRACKS.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select className="input sm:max-w-[150px]" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="enrolled">Enrolled</option>
          <option value="withdrawn">Withdrawn</option>
        </select>
      </div>

      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 text-red-700 text-sm px-4 py-3">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      <div className="mt-5 card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-sm">
            <thead className="bg-slate-50">
              <tr>
                {['Student', 'Track', 'College', 'GitHub', 'Status', 'Enrolled'].map((h) => (
                  <th key={h} className="px-5 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr key={r.user_id + r.created_at} className="hover:bg-slate-50/60 transition">
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-slate-900">{r.full_name}</p>
                    <p className="text-xs text-slate-500">{r.email}</p>
                  </td>
                  <td className="px-5 py-3.5 text-slate-600">{r.track}</td>
                  <td className="px-5 py-3.5 text-slate-600">{r.college}</td>
                  <td className="px-5 py-3.5">
                    <a
                      href={`https://github.com/${r.github_username}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-indigo-600 hover:underline"
                    >
                      {r.github_username}
                    </a>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className={`badge ${r.status === 'enrolled' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                      {r.status === 'enrolled' ? 'Enrolled' : 'Withdrawn'}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-slate-500">{formatDate(r.created_at)}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-400">
                    No students match these filters.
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
