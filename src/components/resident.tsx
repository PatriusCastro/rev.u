'use client';
import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { RESIDENTS } from '@/lib/residents';
import type { Result, StructureId } from '@/lib/town';
import { ic } from './ui';

type Mood = 'dark' | 'lit' | Result;

// How each resident is drawn: long hair, a student with a book, and the color they wear.
const LOOK: Record<StructureId, { long?: boolean; student?: boolean; wear: string }> = {
  bridge: { long: true, student: true, wear: '#e2683a' }, dam: { wear: '#2f7f86' }, gate: { long: true, wear: '#b8452f' },
  wall: { student: true, wear: '#3e63c4' }, site: { long: true, student: true, wear: '#b0487a' }, school: { long: true, wear: '#0b8a6a' },
  inn: { long: true, wear: '#e07a3f' }, road: { wear: '#3e63c4' }, cross: { wear: '#7a4a9d' },
};
const HAIR = '#221a18';

/** A resident at home. Dark: a candle and two eyes watching. Lit: a lamp and a cat asleep. Decorative: the line beside it speaks. */
function Portrait({ id, mood }: { id: StructureId; mood: Mood }) {
  const { long, student, wear } = LOOK[id], lit = mood === 'lit' || mood === 'right', dim = mood === 'guess', kind = mood === 'miss';
  const skin = lit ? '#d9a077' : dim ? '#a87c60' : '#8d6552', frame = lit ? '#fff' : '#3a4d63';
  return (
    <svg viewBox="0 0 120 120" aria-hidden>
      <rect width="120" height="120" fill={lit ? '#ffe3a6' : dim ? '#7d6a57' : '#1b2b3f'} />
      <rect x="10" y="14" width="30" height="34" rx="3" fill={lit ? '#2b5876' : '#0f1c2b'} stroke={frame} strokeWidth="3" /><path d="M25 14v34M10 31h30" stroke={frame} strokeWidth="2" />
      <path d="M78 0v14" stroke="#4a5a6c" strokeWidth="2" />{(lit || dim) && <path d="M50 78L68 22h20l18 56z" fill="#fff3c4" opacity={lit ? .75 : .22} />}<path d="M66 24l5-11h14l5 11z" fill={lit ? '#0b6e55' : '#33485a'} />
      {long && <path d="M57 52c0-26 38-26 38 0 0 12 3 20 1 30H56c-2-10 1-18 1-30z" fill={HAIR} />}
      <path d="M50 100c0-20 10-27 26-27s26 7 26 27z" fill={wear} opacity={lit ? 1 : dim ? .8 : .7} /><path d="M71 64h10v13H71z" fill={skin} /><circle cx="76" cy="53" r="16" fill={skin} />
      <path d="M59 54c-2-17 8-22 18-22s18 6 16 22c-4-3-5-9-8-11-8 4-18 3-22 1-2 3-2 7-4 10z" fill={HAIR} />
      <g fill="none" stroke={HAIR} strokeWidth="2.4" strokeLinecap="round">
        {/* Smiling eyes when lit, soft open eyes after a miss, half-closed ones in the dark. */}
        {lit ? <path d="M68 53q2-3 4 0M80 53q2-3 4 0M70 60q6 6 12 0" /> : kind || dim ? <><path d="M66 47h7M79 47h7M71 61q5 4 10 0" /><circle cx="70" cy="53.5" r=".8" /><circle cx="82" cy="53.5" r=".8" /></> : <path d="M66 53h7M79 53h7M73 62h6" />}
      </g>
      <path d="M0 96h120v8H0z" fill={lit ? '#a8683a' : '#3d2f2b'} /><path d="M0 104h120v16H0z" fill={lit ? '#8a5330' : '#2c2321'} />
      {student ? <path d={lit ? 'M52 96l4-9q10-3 20 2 10-5 20-2l4 9z' : 'M58 96v-5h36v5z'} fill={lit ? '#fff' : '#50677d'} /> : <path d="M54 92q22-13 44 0l-3 5q-19-10-38 0z" fill={skin} />}
      {lit ? (
        <><path d="M8 96c0-16 34-18 38 0z" fill="#4a4146" /><path d="M8 96c-2-9 0-14 2-17l5 4 5-4c4 5 4 12 1 17z" fill="#5a5056" /><path d="M11 90q2 2 4 0M17 90q2 2 4 0" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" /></>
      ) : (
        <>
          {!dim && <><circle cx="32" cy="80" r="17" fill="#ffb84d" opacity=".22" /><circle cx="32" cy="80" r="9" fill="#ffb84d" opacity=".3" /><path d="M32 73q5 7 0 11-5-4 0-11z" fill="#ffc75a" /></>}
          <path d="M28.500 84h7v12h-7z" fill="#efe3c8" /><path d="M99 96c-1-9 0-15 2-18l4 4h4l4-4c3 6 3 13 1 18z" fill="#0c1119" /><circle cx="104.500" cy="88" r="2" fill="#ffe36b" /><circle cx="110.500" cy="88" r="2" fill="#ffe36b" />
        </>
      )}
    </svg>
  );
}

const STORE = 'revu_lines';
/** The next line of a pool, after the one this device showed last. */
function nextLine(pool: string, lines: readonly string[]) {
  try {
    const last = JSON.parse(localStorage.getItem(STORE) ?? '{}') as Record<string, number>, i = ((last[pool] ?? -1) + 1) % lines.length;
    localStorage.setItem(STORE, JSON.stringify({ ...last, [pool]: i }));
    return lines[i];
  } catch { return lines[Math.floor(Math.random() * lines.length)]; } // storage is off or damaged
}

/** Slides in over the whole app after an answer: the resident tells the engineer the result, then thanks them or says how
 *  things are. The page below stays usable, and the first tap, scroll or Escape there closes it. `children` is the result
 *  itself, which the page also shows, so nothing is lost when this closes. */
export function Reply({ id, mood, tone, line, children }: { id: StructureId; mood: Result; tone: string; line: string; children: React.ReactNode }) {
  const { name, role } = RESIDENTS[id];
  const [open, setOpen] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const off = new AbortController(), on = { signal: off.signal, passive: true };
    const outside = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    for (const type of ['pointerdown', 'wheel']) document.addEventListener(type, outside, on);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); }, on);
    return () => off.abort();
  }, []);
  if (!open) return null;
  const close = () => { box.current!.parentElement!.focus({ preventScroll: true }); setOpen(false); };
  return (
    <div className="reply" ref={box}>
      <div className={'fb bare ' + tone} role="status">{children}</div>
      <Portrait id={id} mood={mood} />
      <p><q>{line}</q><span className="sub">{name}, {role}</span></p>
      <button type="button" className="ib flat" aria-label="Close the message" onClick={close}><X {...ic} /></button>
    </div>
  );
}

/** A resident of the town and one line: `story` beside a problem, or the next of their own lines on Today. */
export function Says({ id, mood, story }: { id: StructureId; mood: 'dark' | 'lit'; story?: string }) {
  const { name, role, [mood]: lines } = RESIDENTS[id];
  const [line, setLine] = useState(story ?? '');
  useEffect(() => {
    if (story) return;
    // The device picks the line, so the server leaves the space empty and it fills in here.
    const f = requestAnimationFrame(() => setLine(nextLine(id + mood, lines)));
    return () => cancelAnimationFrame(f);
  }, [id, mood, lines, story]);
  return (
    <div className="says">
      <Portrait id={id} mood={mood} />
      <p><span className="sub">{name}, {role}</span><q>{line}</q></p>
    </div>
  );
}
