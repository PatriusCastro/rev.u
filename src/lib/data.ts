import type { SupabaseClient } from '@supabase/supabase-js';
import { finalSweep, inSweep, type TopicStat } from './plan';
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
