import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ArrowRight, BookOpen, CheckCheck, ChevronRight, CircleCheck, Clock, Flame, Map as MapIcon, Pencil } from 'lucide-react';
import { Submit } from '@/components/submit';
import { session } from '@/lib/supabase';
import { sweepIds, topicStats, townNote, townState, townStructures } from '@/lib/data';
import { rankTopics, dailyTarget, streak, weekDays, MIN_ANSWERS } from '@/lib/plan';
import { dayOf, addDays, daysBetween } from '@/lib/schedule';
import { setTown, startPractice, startRepeats, startSweep } from '@/app/actions';
import { Town } from '@/components/town';
import { TownNote } from '@/components/town-note';
import { SignOut } from '@/components/sign-out';
import { ThemeToggle } from '@/components/theme';
import { AreaIcon, Ring, ic } from '@/components/ui';

const MINUTES_PER_PROBLEM = 2;
const AGE_LABEL: Record<number, string> = { 1: 'from yesterday', 3: 'from 3 days ago', 7: 'from 7 days ago' };

/** A stop that starts a set. With `main`, it carries the screen's one green button. */
function StartStop({ n, action, main, tile, title, sub, button }: { n: number; action: () => Promise<void>; main: boolean; tile: React.ReactNode; title: string; sub: string; button: string }) {
  return (
    <div className="stop"><span className="node">{n}</span>
      <form action={action} className={main ? 'card' : undefined}>
        <Submit className={main ? 'item' : 'card item'}>
          {tile}
          <span><span className="t">{title}</span><span className="sub">{sub}</span></span>
          <ChevronRight {...ic} className="chev" />
        </Submit>
        {main && <div style={{ padding: '0 12px 12px' }}><Submit className="btn pri full" pendingText="Starting…">{button}<ArrowRight {...ic} className="mv" /></Submit></div>}
      </form>
    </div>
  );
}

export default async function Today() {
  const { supabase } = await session();
  const today = dayOf();
  const [{ data: profile }, { data: due }, { data: recent }, { data: open }, data, town] = await Promise.all([
    supabase.from('profiles').select('exam_date').single(),
    supabase.from('repeats').select('question_id, interval, questions!inner(topic_id)').is('cleared_at', null).lte('due', today),
    supabase.from('daily_answers').select('day, answered').gte('day', addDays(today, -400)),
    supabase.from('attempts').select('id, question_ids, answers(question_id)').eq('mode', 'repeat').is('finished_at', null).gte('started_at', `${today}T00:00:00+08:00`).order('started_at', { ascending: false }).limit(1),
    topicStats(supabase),
    townState(supabase),
  ]);
  if (!profile?.exam_date) redirect('/setup');

  const sweep = (await sweepIds(supabase, profile.exam_date)).length;
  const daysLeft = Math.max(0, daysBetween(today, profile.exam_date));
  const perDay = new Map<string, number>();
  for (const r of recent ?? []) perDay.set(r.day, r.answered);
  const doneToday = perDay.get(today) ?? 0;
  const unseen = [...data.stats.values()].reduce((n, s) => n + s.unseen, 0);
  const target = Math.max(doneToday, dailyTarget(unseen, daysLeft) + (due?.length ?? 0));
  const days = weekDays(today, addDays);
  const counts = days.map((d) => perDay.get(d) ?? 0);
  const top = Math.max(1, target, ...counts);
  const run = streak(new Set(perDay.keys()), today, addDays);
  const weekTotal = counts.reduce((a, b) => a + b, 0);
  const examDay = new Intl.DateTimeFormat('en-PH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(profile.exam_date));

  // Repeats card: a started set continues while it still holds a problem that is due, otherwise a new set starts.
  const answered = new Set(open?.[0]?.answers.map((a) => a.question_id));
  const dueIds = new Set(due?.map((r) => r.question_id));
  const cont = open?.[0]?.question_ids.filter((q: string) => dueIds.has(q) && !answered.has(q)).length ?? 0;
  const dueCount = cont || due?.length || 0;
  const ages = [1, 3, 7].map((i) => (due ?? []).filter((r) => r.interval === i).length);

  const ranked = rankTopics([...data.stats.values()]).filter((s) => s.unseen > 0 || s.answered > 0);
  const byId = new Map(data.topics.map((t) => [t.id, t]));
  const practice = ranked[0] && byId.get(ranked[0].id);
  const lesson = byId.get((ranked[1] ?? ranked[0])?.id ?? '');
  const offset = (dueCount ? 1 : 0) + (sweep ? 1 : 0);
  const total = offset + 2;
  // Today's target met and nothing due: say so, and make further practice optional rather than the main action.
  const done = !dueCount && doneToday > 0 && doneToday >= target;
  const promote = !dueCount && !done;

  const showTown = (await cookies()).get('revu_town')?.value !== 'off';
  const structures = townStructures(town, data);
  const finished = town.repeatsDone && !due?.length; // today's repeats are all answered
  const note = finished ? await townNote(supabase) : null;
  const problems = [...data.stats.values()].reduce((n, s) => n + s.total, 0);
  const calm = done
    ? { Icon: CircleCheck, title: 'Done for today', sub: `You worked ${doneToday} ${doneToday === 1 ? 'problem' : 'problems'}. Anything more is extra.` }
    : { Icon: Clock, title: 'No repeats due today', sub: 'Problems you miss or guess come back here on their day.' };
  const closing = structures.every((s) => s.power === 1) ? 'Every light is on. Nothing is due until tomorrow.' : 'Nothing is due until tomorrow. The last lights come on then.';
  // With nothing due, the town card carries the first stop's button, so a small phone shows it without scrolling.
  const first = !promote || !practice ? null : sweep ? { action: startSweep, button: 'Start final sweep' } : { action: startPractice.bind(null, practice.id), button: 'Start practice' };
  const repeats = (tone: 'pri' | 'inv') => cont
    ? <Link className={`btn ${tone} full`} href={`/attempt/${open![0].id}`}>Continue repeats<ArrowRight {...ic} className="mv" /></Link>
    : <form action={startRepeats}><Submit className={`btn ${tone} full`} pendingText="Starting…">Start repeats<ArrowRight {...ic} className="mv" /></Submit></form>;

  const plain = dueCount ? (
    <section className="hero" aria-label="Repeats">
      <div className="hrow"><span className="hchip">Stop 1 of {total}</span><span className="htime"><Clock {...ic} />About {dueCount * MINUTES_PER_PROBLEM} minutes</span></div>
      <div>
        <span className="htitle">{cont ? `${dueCount} ${dueCount === 1 ? 'repeat' : 'repeats'} left` : `${dueCount} ${dueCount === 1 ? 'repeat' : 'repeats'} due`}</span>
        <span className="hsub">Problems you missed or guessed before. Each one you get right moves a step closer to cleared.</span>
      </div>
      {!cont && <div className="ages">{ages.map((n, i) => <div key={i}><b>{n}</b>{AGE_LABEL[[1, 3, 7][i]]}</div>)}</div>}
      {repeats('inv')}
    </section>
  ) : (
    <div className={'card item' + (done ? ' done' : '')}><span className="tile"><calm.Icon {...ic} /></span><span><span className="t">{calm.title}</span><span className="sub">{calm.sub}</span></span><span /></div>
  );

  return (
    <main className="view">
      <div className="vh">
        <div>
          <h1 className="title">Today</h1>
          <span className="sub">{new Intl.DateTimeFormat('en-PH', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Manila' }).format(new Date())}</span>
        </div>
        <div className="acts">
          {run > 0 && <span className="pill"><Flame {...ic} />{run} {run === 1 ? 'day' : 'days'}</span>}
          <span className="signout"><ThemeToggle variant="icon" /><SignOut variant="icon" /></span>
        </div>
      </div>
      <div className="scroll"><div className="cols">
        <div className="grp" style={{ gap: 20 }}>
          {showTown ? (
            <Town structures={structures} seen={problems ? 1 - unseen / problems : 0} day={daysBetween('1970-01-01', today)} foot={dueCount ? (
              <>
                <div className="hrow"><span className="t big">{due!.length} {due!.length === 1 ? 'repeat' : 'repeats'} due</span><span className="sub">Stop 1 of {total}, about {due!.length * MINUTES_PER_PROBLEM} minutes</span></div>
                {cont > 0 && cont < due!.length && <span className="sub">{cont} left in the set you started.</span>}
                {repeats('pri')}
              </>
            ) : (
              <>
                <div><span className="t">{calm.title}</span><span className="sub">{finished && !note ? closing : calm.sub}</span></div>
                {first && <form action={first.action}><Submit className="btn pri full" pendingText="Starting…">{first.button}<ArrowRight {...ic} className="mv" /></Submit></form>}
              </>
            )}>{plain}</Town>
          ) : (
            <div className="grp">{plain}<form action={setTown.bind(null, true)}><Submit className="chip"><MapIcon {...ic} />Show the town</Submit></form></div>
          )}
          {note && <TownNote {...note} />}

          <div className="grp">
            <h2 className="label">{dueCount ? 'Then' : done ? 'If you want more' : 'Your route today'}</h2>
            {practice ? (
              <div className="route">
                {/* With no repeats due and the town hidden, the first stop becomes the screen's one main action. */}
                {sweep > 0 && (
                  <StartStop n={offset} action={startSweep} main={promote && !showTown} tile={<span className="tile"><CheckCheck {...ic} /></span>}
                    title="Final sweep" sub={`${sweep} cleared ${sweep === 1 ? 'problem' : 'problems'} not answered in the last 2 weeks`} button="Start final sweep" />
                )}
                <StartStop n={1 + offset} action={startPractice.bind(null, practice.id)} main={promote && !sweep && !showTown}
                  tile={<span className={'tile' + (ranked[0].answered >= MIN_ANSWERS && ranked[0].correct / ranked[0].answered < 0.5 ? ' w' : '')}><AreaIcon topicId={practice.id} /></span>}
                  title={practice.name} sub={`Practice ${Math.min(10, data.stats.get(practice.id)!.total)}, ${ranked[0].answered < MIN_ANSWERS ? 'a topic you have barely started' : 'your weakest topic'}`} button="Start practice" />
                {lesson && (
                  <div className="stop"><span className="node">{2 + offset}</span>
                    <Link className="card item" href={`/lesson/${lesson.id}`}>
                      <span className="tile"><BookOpen {...ic} /></span>
                      <span><span className="t">{lesson.name}</span><span className="sub">Lesson, {lesson.minutes} minutes</span></span>
                      <ChevronRight {...ic} className="chev" />
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div className="card empty">No topics yet. Once lessons are imported, your route appears here.</div>
            )}
          </div>
        </div>

        <div className="grp" style={{ gap: 20 }}>
          <div className="bento">
            <div className="card"><Ring value={doneToday / target} label={`${Math.round((100 * doneToday) / Math.max(1, target))}%`} /><div><span className="t">{doneToday} of {target}</span><span className="sub">problems today</span></div></div>
            <Link className="card" href="/setup">
              <div className="num">{daysLeft}</div>
              <div><span className="t">{daysLeft === 1 ? 'day' : 'days'} to the exam</span><span className="sub">{examDay} <Pencil {...ic} size={13} className="chev" /><span className="sr-only">Change exam date</span></span></div>
            </Link>
          </div>
          <div className="card wk">
            <div className="hrow"><h2 className="label">Problems solved this week</h2><span className="sub">{weekTotal} total</span></div>
            <div className="bars" role="img" aria-label={`Problems solved each day this week: ${counts.slice(0, days.indexOf(today) + 1).join(', ')} so far today`}>
              {counts.map((c, i) => <i key={i} className={days[i] === today ? 'n' : undefined} style={{ height: `${(100 * c) / top}%` }} />)}
            </div>
            <div className="days" aria-hidden>{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className={days[i] === today ? 'n' : undefined}>{d}</span>)}</div>
          </div>
        </div>
      </div></div>
    </main>
  );
}
