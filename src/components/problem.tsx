'use client';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, BookOpen, ChevronLeft, CircleCheck, CircleX, Clock, Flag, Lightbulb, Repeat } from 'lucide-react';
import { submitAnswer, finishAttempt, type AnswerResult } from '@/app/actions';
import { Reply, Says } from './resident';
import { ScratchPad } from './scratch-pad';
import { TownAnswer, type TownOutcome } from './town-answer';
import { ScheduleTracker, ic } from './ui';

export type ProblemProps = {
  attemptId: string; mode: 'practice' | 'repeat' | 'mock'; index: number; count: number;
  questionId: string; bodyHtml: string; figure: string | null; choices: { key: string; html: string }[];
  hintHtml: string; stage: string | null; deadline: number | null;
  /** Mock only: the saved choice for this problem, and which problems in the set have an answer. */
  saved?: string | null; answered?: boolean[];
  /** A quiz's title, shown in place of the mode name. */
  label?: string;
  /** What each result would do to this problem's structure. Null in a mock, or when the town is hidden. */
  town?: TownOutcome | null;
};

const NOT_SAVED = 'This was not saved. Check your connection, then tap it again.';
const MODE_LABEL = { practice: 'Practice', repeat: 'Repeat', mock: 'Mock exam' };

export function Problem(p: ProblemProps) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [picked, setPicked] = useState<string | null>(p.saved ?? null);
  const [result, setResult] = useState<Extract<AnswerResult, { correct: boolean }> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guess, setGuess] = useState(false);
  const [hint, setHint] = useState(false);
  const [shown, setShown] = useState(1);
  const page = useRef<HTMLDivElement>(null);
  const mock = p.mode === 'mock';
  const last = p.index + 1 === p.count;

  // With no connection the router would swap the app for the browser's error page, so stay here and say so.
  const move = (go: () => void) => { if (navigator.onLine) { setError(null); go(); } else setError('You seem to be offline. Check your connection, then tap it again.'); };
  // Mock problems are reached by position (?q=), so a reviewer can skip ahead and come back.
  const goTo = (i: number) => move(() => router.push(`?q=${i}`));
  const unanswered = (p.answered ?? []).filter((a, i) => !a && !(i === p.index && picked)).length;
  const finish = async () => {
    if (unanswered && !window.confirm(`${unanswered} ${unanswered === 1 ? 'problem has' : 'problems have'} no answer. Finish the exam anyway?`)) return;
    try { await finishAttempt(p.attemptId); } catch { return setError(NOT_SAVED); }
    router.refresh();
  };
  const send = (choice: string, then?: () => void | Promise<void>) => start(async () => {
    setError(null);
    let r: AnswerResult;
    try { r = await submitAnswer(p.attemptId, p.questionId, choice, guess); } catch { return setError(NOT_SAVED); }
    // The refresh also moves on when an earlier try did reach the server and only its reply was lost.
    if ('error' in r) { setError(r.error); router.refresh(); return; }
    if ('saved' in r) { if (then) await then(); else router.refresh(); return; }
    setResult(r);
    if (!r.correct) setShown(r.steps.length); // after a miss there is nothing left to try first, so nothing to tap for
  });
  const choose = (key: string) => { setPicked(key); if (!mock) send(key); };

  // A miss or a guess shows the solution first, then the map. A sure answer shows the map first.
  const learn = !!result && (!result.correct || guess);
  // Line the page up under the reply, starting as high as still shows the first step, or the map, above the docked button.
  useEffect(() => {
    if (!result) return;
    const box = page.current!, view = box.getBoundingClientRect(), y = (q: string) => box.querySelector(q)?.getBoundingClientRect();
    const reply = box.querySelector<HTMLElement>('.reply'), under = reply ? reply.offsetTop + reply.offsetHeight + 12 : view.top + 12;
    const room = view.bottom - box.querySelector('.dock')!.clientHeight - ((learn ? null : y('.townans')) ?? y('.steps li') ?? y('.after'))!.bottom - 8;
    const tops = ['.q', '.opts', '.after'].flatMap((q) => y(q)?.top ?? []).map((top) => top - under).filter((by) => box.scrollTop + by >= 0);
    box.querySelector<HTMLElement>('.after')!.focus({ preventScroll: true }); // the tapped choice is disabled now; the next Tab goes on from here
    if (reply || room < 0) box.scrollBy({ top: tops.find((by) => room + by >= 0) ?? tops.at(-1), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [result, learn]);

  const state = (key: string) => !result ? '' : key === result.answer ? 'right' : key === picked ? 'wrong' : '';

  // No pick means "Show me how": a calm amber note, not a red miss.
  const tone = result?.correct ? 'good' : picked ? 'bad' : 'how', Icon = { good: CircleCheck, bad: CircleX, how: BookOpen }[tone];
  const outcome = !result ? null : !result.correct ? 'miss' : guess ? 'guess' : 'right';
  const said = result && <><Icon {...ic} /><span>{result.message}</span></>;
  const map = p.town && !mock && <TownAnswer key="map" town={p.town} result={outcome} />;

  return (
    <main className="view">
      <div className="vh">
        <Link className="ib" href="/" aria-label="Back to Today"><ChevronLeft {...ic} /></Link>
        <div className="mid">
          <h1 className="t" style={{ margin: 0, fontSize: 'inherit' }}>{p.label ?? MODE_LABEL[p.mode]} {p.index + 1} of {p.count}</h1>
          <div className="segs" role="img" aria-label={`Problem ${p.index + 1} of ${p.count}`}>
            {Array.from({ length: p.count }, (_, i) => <i key={i} className={i === p.index ? 'c' : (mock ? p.answered?.[i] : i < p.index) ? 'd' : undefined} />)}
          </div>
        </div>
        {p.deadline ? <Timer attemptId={p.attemptId} deadline={p.deadline} />
          : p.mode === 'repeat' && p.stage ? <span className="pill"><Repeat {...ic} />{p.stage === '1' ? '1-day' : `${p.stage}-day`} repeat</span> : null}
      </div>
      <div className="solve">
        <div className="scroll" ref={page}>
          <div className="grp">
            {p.town && !mock && <div><p className="place"><b>{p.town.name}</b><span className="sub">{p.town.work}</span></p><Says id={p.town.id} mood={p.town.before[p.town.id].power < 1 ? 'dark' : 'lit'} story={p.town.story.ask} /></div>}
            <div className="q" dangerouslySetInnerHTML={{ __html: p.bodyHtml }} />
            {p.figure && <div className="card figc fig" dangerouslySetInnerHTML={{ __html: p.figure }} />}
          </div>
          <div className="grp">
            {!mock && !result && <label className="check"><input type="checkbox" checked={guess} disabled={pending} onChange={(e) => setGuess(e.target.checked)} />I am guessing</label>}
            <div className="opts">
              {p.choices.map((c) => (
                <button key={c.key} className={state(c.key) || (pending && picked === c.key ? 'saving' : undefined)} disabled={!!result || pending} aria-busy={pending && picked === c.key} aria-pressed={mock ? picked === c.key : undefined} onClick={() => choose(c.key)}>
                  <i>{c.key}</i><span dangerouslySetInnerHTML={{ __html: c.html }} />
                  {state(c.key) === 'wrong' ? <CircleX {...ic} className="st" /> : <CircleCheck {...ic} className="st" />}
                  {state(c.key) && <span className="sr-only">{state(c.key) === 'right' ? ', correct answer' : ', your answer'}</span>}
                </button>
              ))}
            </div>
            {!mock && !result && (
              <>
                <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 16 }}>
                  <button className="btn txt" onClick={() => setHint(!hint)} aria-expanded={hint}><Lightbulb {...ic} />{hint ? 'Hide the hint' : 'Show a hint'}</button>
                  <button className="btn txt" disabled={pending} onClick={() => send('')}><BookOpen {...ic} />Show me how</button>
                </div>
                <p className="sub flat">“Show me how” brings it back tomorrow.</p>
                {hint && <div className="hint" dangerouslySetInnerHTML={{ __html: p.hintHtml }} />}
              </>
            )}
            {mock && (
              <>
                <button className="btn pri full" disabled={!picked || pending} aria-busy={pending} onClick={() => picked && send(picked, last ? finish : () => goTo(p.index + 1))}>
                  {last ? 'Save and finish' : 'Save and next'}<ArrowRight {...ic} className="mv" />
                </button>
                <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 16 }}>
                  {p.index > 0 && <button className="btn txt" disabled={pending} onClick={() => goTo(p.index - 1)}><ChevronLeft {...ic} />Previous</button>}
                  {!last && <button className="btn txt" disabled={pending} onClick={() => goTo(p.index + 1)}>Skip for now</button>}
                  <button className="btn txt" disabled={pending} onClick={() => start(finish)}><Flag {...ic} />Finish exam</button>
                </div>
              </>
            )}
          </div>
          {error && !result && <p className="alert" role="alert">{error}</p>}
          {outcome && <div className="after" tabIndex={-1}>{p.town && <Reply id={p.town.id} mood={outcome} tone={tone} line={p.town.story[outcome]}>{said}</Reply>}<div className={`fb ${tone}${p.town ? ' bare small' : ''}`} role={p.town ? undefined : 'status'}>{said}</div></div>}
          {!learn && map}
          {result && (
            <div className="grp">
              <h2 className="label">Solution</h2>
              <ol className="steps">{result.steps.slice(0, shown).map((s, i) => <li key={i}><span dangerouslySetInnerHTML={{ __html: s }} /></li>)}</ol>
              {shown < result.steps.length
                ? <button className="btn sec full" onClick={() => setShown(shown + 1)}>Show next step ({shown} of {result.steps.length})</button>
                : result.correct && <p className="sub" style={{ margin: 0, textAlign: 'center' }}>All steps shown</p>}
            </div>
          )}
          {learn && map}
          {!mock && <ScheduleTracker stage={result ? result.stage : p.stage} />}
          {/* Docked to the bottom once answered, so the way forward is always in view. */}
          {result && (
            <div className="dock">
              {error && <p className="alert" role="alert">{error}</p>}
              <button className="btn pri full next" onClick={() => move(() => router.refresh())}>{last ? 'See how the set went' : 'Next problem'}<ArrowRight {...ic} className="mv" /></button>
            </div>
          )}
        </div>
        <ScratchPad problemHtml={p.bodyHtml} figure={p.figure} />
      </div>
    </main>
  );
}

function Timer({ attemptId, deadline }: { attemptId: string; deadline: number }) {
  const router = useRouter();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, deadline - now);
  useEffect(() => {
    if (left === 0) finishAttempt(attemptId).then(() => router.refresh(), () => {}); // offline: the server closes it at the next load
  }, [left, attemptId, router]);
  const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
  // The server and the browser read the clock a moment apart, so the first render can differ by a second.
  return <span className="pill timer" role="timer" aria-label={`${m} minutes left`} suppressHydrationWarning><Clock {...ic} />{m}:{String(s).padStart(2, '0')}</span>;
}
