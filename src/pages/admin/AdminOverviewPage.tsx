import { useEffect, useState } from 'react';
import {
  Users,
  FolderCheck,
  Hourglass,
  Award,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';

type Stats = {
  totalStudents: number;
  activeStudents: number;
  pendingSubmissions: number;
  certificatesIssued: number;
};

export default function AdminOverviewPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const [p, e, s, c] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student'),
        supabase.from('enrollments').select('user_id').eq('status', 'enrolled'),
        supabase.from('submissions').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('certificates').select('id', { count: 'exact', head: true }).eq('revoked', false),
      ]);
      if (p.error || e.error || s.error || c.error) {
        setError('Could not load stats. Refresh to retry.');
        setLoading(false);
        return;
      }
      const uniqueActive = new Set((e.data ?? []).map((r) => r.user_id)).size;
      setStats({
        totalStudents: p.count ?? 0,
        activeStudents: uniqueActive,
        pendingSubmissions: s.count ?? 0,
        certificatesIssued: c.count ?? 0,
      });
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="animate-spin text-slate-300" size={32} />
      </div>
    );
  }

  if (error || !stats) {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-red-50 text-red-700 text-sm px-4 py-3 max-w-lg">
        <AlertCircle size={16} /> {error ?? 'Stats unavailable.'}
      </div>
    );
  }

  const cards = [
    { label: 'Total students', value: stats.totalStudents, icon: Users, tint: 'bg-indigo-50 text-indigo-600' },
    { label: 'Active enrollments', value: stats.activeStudents, icon: FolderCheck, tint: 'bg-emerald-50 text-emerald-600' },
    { label: 'Submissions pending', value: stats.pendingSubmissions, icon: Hourglass, tint: 'bg-amber-50 text-amber-600' },
    { label: 'Certificates issued', value: stats.certificatesIssued, icon: Award, tint: 'bg-sky-50 text-sky-600' },
  ];

  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">Admin overview</h1>
      <p className="mt-2 text-slate-600">Program health at a glance.</p>

      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, tint }) => (
          <div key={label} className="card p-6">
            <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${tint}`}>
              <Icon size={18} />
            </span>
            <p className="mt-4 text-3xl font-bold text-slate-900">{value}</p>
            <p className="mt-1 text-sm text-slate-500">{label}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
