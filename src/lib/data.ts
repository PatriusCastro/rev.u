import type { SupabaseClient } from '@supabase/supabase-js';
import { finalSweep, inSweep, rankTopics, type TopicStat } from './plan';
import { STRUCTURES, townLight, type Answered } from './town';
import { dayOf, daysBetween } from './schedule';

export type Topic = { id: string; subject_id: string; area: string; name: string; minutes: number; sort: number };
export type Subject = { id: string; name: string; weight: number; mock_items: number; mock_minutes: number };
export type Stat = TopicStat & { total: number };

/** Topics and subjects with the reviewer's accuracy per topic (from the topic_progress view). */
export async function topicStats(supabase: SupabaseClient) {
  const [{ data: topics }, { data: subjects }, { data: progress }] = await Promise.all([
    supabase.from('topics').select('id, subject_id, area, name, minutes, sort').order('sort'),
    supabase.from('subjects').select('id, name, weight, mock_items, mock_minutes').order('sort'),
    supabase.from('topic_progress').select('topic_id, total, answered, correct, seen'),
  ]);
  const weight = new Map((subjects ?? []).map((s) => [s.id, Number(s.weight)]));
  const subjectOf = new Map((topics ?? []).map((t) => [t.id, t.subject_id]));
  const stats = new Map<string, Stat>((progress ?? []).map((p) => [p.topic_id, {
    id: p.topic_id, weight: weight.get(subjectOf.get(p.topic_id)) ?? 0,
    answered: p.answered, correct: p.correct, unseen: p.total - p.seen, total: p.total,
  }]));
  return { topics: (topics ?? []) as Topic[], subjects: (subjects ?? []) as Subject[], stats };
}

/** What lights the town: repeats due now and today's answers. A mock exam counts once it is finished, so an open one gives nothing away. */
export async function townState(supabase: SupabaseClient) {
  const [{ data: due }, { data: today }] = await Promise.all([
    supabase.from('repeats').select('question_id, questions!inner(topic_id)').is('cleared_at', null).lte('due', dayOf()),
    supabase.from('answers').select('question_id, correct, guessed, questions!inner(topic_id), attempts!inner(mode, finished_at)').gte('created_at', `${dayOf()}T00:00:00+08:00`).order('created_at'),
  ]);
  const item = (r: { question_id: string; questions: unknown }) => ({ id: r.question_id, topic: (r.questions as { topic_id: string }).topic_id });
  const shown = (today ?? []).filter((x) => { const set = x.attempts as unknown as { mode: string; finished_at: string | null }; return set.mode !== 'mock' || set.finished_at; });
  const repeatsDone = shown.some((x) => (x.attempts as unknown as { mode: string }).mode === 'repeat');
  return { repeatsDone, repeats: (due ?? []).map(item), answers: shown.map((x) => ({ ...item(x), result: x.guessed ? 'guess' : x.correct ? 'right' : 'miss' }) as Answered) };
}

/** The note to show once a day's repeats are done: the one already shown today, or the oldest one not shown yet. */
export async function townNote(supabase: SupabaseClient) {
  const { data } = await supabase.from('town_notes').select('id, body, shown_at').or(`shown_at.is.null,shown_at.gte.${dayOf()}T00:00:00+08:00`)
    .order('shown_at', { nullsFirst: false }).order('created_at').limit(1).maybeSingle();
  return data && { id: data.id as string, body: data.body as string, unread: !data.shown_at };
}

/** Each structure in the town: its light, the reviewer's accuracy there and its weakest topic. */
export function townStructures({ repeats, answers }: Awaited<ReturnType<typeof townState>>, { topics, stats }: Awaited<ReturnType<typeof topicStats>>) {
  const light = townLight(repeats, answers);
  return STRUCTURES.map((s) => {
    const own = s.topics.flatMap((t) => stats.get(t) ?? []);
    const weakest = topics.find((t) => t.id === rankTopics(own.filter((t) => t.total > 0))[0]?.id);
    return {
      id: s.id, name: s.name, ...light[s.id],
      answered: own.reduce((n, t) => n + t.answered, 0), correct: own.reduce((n, t) => n + t.correct, 0),
      practice: weakest ? { id: weakest.id, name: weakest.name } : null,
    };
  });
}
export type Structure = ReturnType<typeof townStructures>[number];

/** Problem ids for the final sweep, empty until the last weeks before the exam. */
export async function sweepIds(supabase: SupabaseClient, examDate: string): Promise<string[]> {
  const today = dayOf();
  const daysLeft = daysBetween(today, examDate);
  if (!inSweep(daysLeft)) return [];
  // The inner join drops problems the reviewer can no longer see. Only each problem's latest answer is fetched.
  const { data } = await supabase.from('repeats').select('question_id, cleared_at, questions!inner(answers(created_at))').not('cleared_at', 'is', null)
    .order('created_at', { referencedTable: 'questions.answers', ascending: false }).limit(1, { referencedTable: 'questions.answers' });
  const cleared = (data ?? []).map((r) => {
    const last = (r.questions as unknown as { answers: { created_at: string }[] }).answers[0]?.created_at ?? r.cleared_at;
    return { id: r.question_id as string, ago: daysBetween(dayOf(last), today) };
  });
  return finalSweep(cleared, daysLeft).map((c) => c.id);
}

/** The problem's title, or its file name made readable: "trigonometry/tower-two-points" becomes "Tower two points". */
export function problemTitle(id: string, title?: string | null) {
  if (title) return title;
  const s = id.split('/').pop()!.replace(/-/g, ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
