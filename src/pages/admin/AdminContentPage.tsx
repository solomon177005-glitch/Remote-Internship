import { useEffect, useState } from 'react';
import { Loader2, AlertCircle, Plus, Trash2, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { TRACKS, type ProjectIdea, type Week } from '@/lib/types';

type Tab = 'weeks' | 'quiz' | 'ideas';

export default function AdminContentPage() {
  const [tab, setTab] = useState<Tab>('weeks');
  const [weeks, setWeeks] = useState<Week[]>([]);
  const [ideas, setIdeas] = useState<ProjectIdea[]>([]);
  const [quizText, setQuizText] = useState('');
  const [quizWeek, setQuizWeek] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const [{ data: weekData, error: e1 }, { data: ideaData, error: e2 }, { data: quizData, error: e3 }] =
        await Promise.all([
          supabase.from('weeks').select('*').order('week_number'),
          supabase.from('project_ideas').select('*').order('created_at'),
          supabase.from('quiz_bank').select('*').eq('week_number', 1).maybeSingle(),
        ]);
      if (e1 || e2 || e3) {
        setError('Could not load content. Refresh to retry.');
      } else {
        setWeeks(weekData ?? []);
        setIdeas(ideaData ?? []);
        if (quizData) setQuizText(JSON.stringify(quizData.questions, null, 2));
      }
      setLoading(false);
    }
    load();
  }, []);

  async function saveWeek(w: Week) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const { error } = await supabase
      .from('weeks')
      .update({ title: w.title, summary: w.summary, modules: w.modules, youtube_url: w.youtube_url, suggested_by: w.suggested_by })
      .eq('id', w.id);
    setNotice(error ? `Could not save week ${w.week_number}.` : `Week ${w.week_number} saved.`);
    if (!error) setNotice(`Week ${w.week_number} saved.`);
    setBusy(false);
  }

  async function saveQuiz() {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const parsed = JSON.parse(quizText);
      if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('Quiz must be a non-empty JSON array.');
      for (const q of parsed) {
        if (!q.id || !q.question || !Array.isArray(q.options) || q.options.length < 2 || typeof q.answer !== 'number') {
          throw new Error('Each question needs id, question, options (array) and answer (number).');
        }
      }
      const { error } = await supabase
        .from('quiz_bank')
        .upsert({ week_number: quizWeek, questions: parsed, updated_at: new Date().toISOString() });
      if (error) throw error;
      setNotice(`Quiz bank for week ${quizWeek} saved (${parsed.length} questions).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid JSON.');
    } finally {
      setBusy(false);
    }
  }

  async function addIdea() {
    setBusy(true);
    setError(null);
    const { data, error } = await supabase
      .from('project_ideas')
      .insert({ title: 'New idea', description: 'Describe the project.', track: TRACKS[0], difficulty: 'Easy', tech: [] })
      .select()
      .single();
    if (error) setError('Could not add idea.');
    else if (data) setIdeas((prev) => [...prev, data]);
    setBusy(false);
  }

  async function saveIdea(idea: ProjectIdea) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const { error } = await supabase
      .from('project_ideas')
      .update({ title: idea.title, description: idea.description, track: idea.track, difficulty: idea.difficulty, tech: idea.tech })
      .eq('id', idea.id);
    setNotice(error ? 'Could not save idea.' : 'Idea saved.');
    setBusy(false);
  }

  async function deleteIdea(id: string) {
    setBusy(true);
    const { error } = await supabase.from('project_ideas').delete().eq('id', id);
    if (!error) setIdeas((prev) => prev.filter((i) => i.id !== id));
    else setError('Could not delete idea.');
    setBusy(false);
  }

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Loader2 className="animate-spin text-slate-300" size={32} />
      </div>
    );
  }

  function updateWeek(weekNumber: number, patch: Partial<Week>) {
    setWeeks((prev) => prev.map((w) => (w.week_number === weekNumber ? { ...w, ...patch } : w)));
  }

  return (
    <div>
      <h1 className="text-3xl font-bold tracking-tight text-slate-900">Content manager</h1>
      <p className="mt-1 text-slate-600">Edit weeks, the quiz bank, and the project idea list.</p>

      <div className="mt-6 flex gap-2">
        {(['weeks', 'quiz', 'ideas'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold capitalize transition ring-1 ${
              tab === t
                ? 'bg-indigo-600 text-white ring-indigo-600'
                : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {t === 'ideas' ? 'Project ideas' : t === 'quiz' ? 'Quiz bank' : 'Weeks'}
          </button>
        ))}
      </div>

      {notice && (
        <div className="mt-4 rounded-xl bg-emerald-50 text-emerald-700 text-sm px-4 py-3">{notice}</div>
      )}
      {error && (
        <div className="mt-4 flex items-center gap-2 rounded-xl bg-red-50 text-red-700 text-sm px-4 py-3">
          <AlertCircle size={16} /> {error}
        </div>
      )}

      {tab === 'weeks' && (
        <div className="mt-6 space-y-4">
          {weeks.map((w) => (
            <div key={w.id} className="card p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-semibold text-slate-900">Week {w.week_number}</h2>
                <button className="btn-primary !py-2" onClick={() => saveWeek(w)} disabled={busy}>
                  <Save size={15} /> Save
                </button>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="label">Title</label>
                  <input className="input" value={w.title} onChange={(e) => updateWeek(w.week_number, { title: e.target.value })} />
                </div>
                <div>
                  <label className="label">YouTube URL</label>
                  <input className="input" value={w.youtube_url ?? ''} onChange={(e) => updateWeek(w.week_number, { youtube_url: e.target.value })} />
                </div>
              </div>
              <div className="mt-4">
                <label className="label">Summary</label>
                <textarea className="input min-h-[70px]" value={w.summary} onChange={(e) => updateWeek(w.week_number, { summary: e.target.value })} />
              </div>
              <div className="mt-4">
                <label className="label">Modules (JSON array of {'{ title, content }'})</label>
                <textarea
                  className="input min-h-[140px] font-mono text-xs"
                  value={JSON.stringify(w.modules, null, 2)}
                  onChange={(e) => {
                    try {
                      updateWeek(w.week_number, { modules: JSON.parse(e.target.value) });
                    } catch {
                      // keep last valid parse; the textarea holds the raw text
                    }
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'quiz' && (
        <div className="mt-6 card p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <label className="label">Week</label>
              <select className="input" value={quizWeek} onChange={(e) => setQuizWeek(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>Week {n}</option>
                ))}
              </select>
            </div>
            <button className="btn-primary !py-2" onClick={saveQuiz} disabled={busy}>
              <Save size={15} /> Save quiz bank
            </button>
          </div>
          <p className="mt-4 text-sm text-slate-500">
            Paste or edit the question bank as JSON (20-30 questions per week). The browser picks
            10 at random per attempt; passing score is 60%.
          </p>
          <textarea
            className="input mt-3 min-h-[380px] font-mono text-xs"
            value={quizText}
            onChange={(e) => setQuizText(e.target.value)}
            spellCheck={false}
          />
        </div>
      )}

      {tab === 'ideas' && (
        <div className="mt-6">
          <button className="btn-primary" onClick={addIdea} disabled={busy}>
            <Plus size={16} /> Add idea
          </button>
          <div className="mt-4 space-y-4">
            {ideas.map((idea) => (
              <div key={idea.id} className="card p-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label">Title</label>
                    <input
                      className="input"
                      value={idea.title}
                      onChange={(e) => setIdeas((prev) => prev.map((i) => (i.id === idea.id ? { ...i, title: e.target.value } : i)))}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label">Track</label>
                      <select
                        className="input"
                        value={idea.track}
                        onChange={(e) => setIdeas((prev) => prev.map((i) => (i.id === idea.id ? { ...i, track: e.target.value } : i)))}
                      >
                        {TRACKS.map((t) => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="label">Difficulty</label>
                      <select
                        className="input"
                        value={idea.difficulty}
                        onChange={(e) => setIdeas((prev) => prev.map((i) => (i.id === idea.id ? { ...i, difficulty: e.target.value as ProjectIdea['difficulty'] } : i)))}
                      >
                        {['Easy', 'Medium', 'Hard'].map((d) => <option key={d} value={d}>{d}</option>)}
                      </select>
                    </div>
                  </div>
                </div>
                <div className="mt-4">
                  <label className="label">Description</label>
                  <textarea
                    className="input min-h-[60px]"
                    value={idea.description}
                    onChange={(e) => setIdeas((prev) => prev.map((i) => (i.id === idea.id ? { ...i, description: e.target.value } : i)))}
                  />
                </div>
                <div className="mt-4">
                  <label className="label">Tech (comma separated)</label>
                  <input
                    className="input"
                    value={idea.tech.join(', ')}
                    onChange={(e) =>
                      setIdeas((prev) =>
                        prev.map((i) =>
                          i.id === idea.id ? { ...i, tech: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) } : i
                        )
                      )
                    }
                  />
                </div>
                <div className="mt-4 flex gap-3">
                  <button className="btn-primary !py-2" onClick={() => saveIdea(idea)} disabled={busy}>
                    <Save size={15} /> Save
                  </button>
                  <button className="btn-secondary !py-2 !text-red-600" onClick={() => deleteIdea(idea.id)} disabled={busy}>
                    <Trash2 size={15} /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
