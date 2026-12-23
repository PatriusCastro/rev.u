'use client';
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react';
import { Check, Clock, Maximize, Minimize, Minus, Plus, X } from 'lucide-react';
import { speaker } from '@/lib/residents';
import { setTown, startPractice, startStructure } from '@/app/actions';
import type { Structure } from '@/lib/data';
import type { StructureId } from '@/lib/town';
import type { Scene } from './town-scene';
import { Says } from './resident';
import { Submit } from './submit';
import { ic, pct } from './ui';

const repeats = (n: number) => `${n} ${n === 1 ? 'repeat' : 'repeats'}`;
const damageOf = (list: Structure[]) => Object.fromEntries(list.map((s) => [s.id, 1 - s.power])) as Record<StructureId, number>;

const state = (s: Structure) => (s.due ? `${repeats(s.due)} due` : s.missed ? `${s.missed} back tomorrow` : 'nothing due');

/** Zoom for people who cannot pinch, or do not know they can. */
export function Zoom({ scene }: { scene: Scene }) {
  return (
    <div className="townzoom" role="group" aria-label="Zoom">
      <button type="button" aria-label="Zoom in" onClick={() => scene.zoomBy(1.4)}><Plus {...ic} /></button>
      <button type="button" aria-label="Zoom out" onClick={() => scene.zoomBy(1 / 1.4)}><Minus {...ic} /></button>
    </div>
  );
}

/** The town above the repeats button on Today. `children` is the plain card, shown until the town is drawn and
 *  whenever it cannot be. `seen` is the share of problems seen, 0 to 1. `day` picks who speaks when every light is on. */
export function Town({ structures, seen, day, foot, children }: { structures: Structure[]; seen: number; day: number; foot: React.ReactNode; children: React.ReactNode }) {
  const [scene, setScene] = useState<Scene | null>(null);
  const [failed, setFailed] = useState(false);
  const [plan, setPlan] = useState(false);
  const [full, setFull] = useState(false);
  const [open, setOpen] = useState<StructureId | null>(null);
  const [starting, start] = useTransition();
  const host = useRef<HTMLDivElement>(null);
  const tags = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    let gone = false, made: Scene | null = null;
    const fail = () => { setScene(null); setFailed(true); };
    // Two steps, so the page is painted and can be used before any of this starts.
    const wait = requestAnimationFrame(() => setTimeout(async () => {
      try {
        const { createTown } = await import('./town-scene');
        if (gone) return;
        made = createTown(fail);
        if (made) setScene(made); else fail();
      } catch { if (!gone) fail(); }
    }));
    return () => { gone = true; cancelAnimationFrame(wait); made?.destroy(); };
  }, []);

  const pick = (id: StructureId) => {
    if (starting) return;
    if (structures.find((s) => s.id === id)!.due) start(() => startStructure(id));
    else setOpen((now) => (now === id ? null : id));
  };
  const latest = useRef({ structures, seen, pick });
  useLayoutEffect(() => { latest.current = { structures, seen, pick }; });
  useLayoutEffect(() => {
    if (!scene || !host.current) return;
    const { structures, seen } = latest.current;
    scene.mount(host.current, { damage: damageOf(structures), seen, tags: tags.current, onPick: (id) => latest.current.pick(id) });
  }, [scene]);
  useEffect(() => { scene?.setFull(full); }, [scene, full]);
  useEffect(() => { scene?.update({ damage: damageOf(structures), seen }); }, [scene, structures, seen]);

  if (!scene) return <div className={failed ? undefined : 'townwait'}>{children}</div>;
  const shown = structures.find((s) => s.id === open);
  const resident = speaker(structures, day);
  const view = (on: boolean) => { setPlan(on); scene.setPlan(on); };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { if (open) setOpen(null); else setFull(false); }
    else if (e.key === 'Tab' && full) { // the page behind is covered, so Tab goes round inside the town
      const all = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled)')], edge = e.shiftKey ? all[0] : all[all.length - 1];
      if (document.activeElement !== edge && !(e.shiftKey && document.activeElement === e.currentTarget)) return;
      (e.shiftKey ? all[all.length - 1] : all[0]).focus();
    }
    else if (e.key === 'ArrowLeft') scene.turn(-.2);
    else if (e.key === 'ArrowRight') scene.turn(.2);
    else if (e.key === '+' || e.key === '=') scene.zoomBy(1.25);
    else if (e.key === '-') scene.zoomBy(.8);
    else return;
    e.preventDefault();
  };

  return (
    <section className="card town" aria-label="Your town">
      <div className={'townpic' + (full ? ' full' : '')} ref={host} tabIndex={0} role={full ? 'dialog' : 'group'} aria-modal={full || undefined} aria-label="The town. Left and right arrow keys turn it, plus and minus zoom." onKeyDown={keys}>
        <div className="towntags">
          {structures.map((s) => (
            <button key={s.id} type="button" ref={(el) => { tags.current[s.id] = el; }} className={s.due ? 'due' : s.missed ? 'later' : undefined} disabled={starting}
              aria-label={`${s.name}, ${state(s)}`} aria-expanded={s.due ? undefined : open === s.id} onClick={() => pick(s.id)}>
              <span aria-hidden>{s.due ? <b>{s.due}</b> : s.missed ? <Clock {...ic} size={16} strokeWidth={2.5} /> : <Check {...ic} size={16} strokeWidth={2.5} />}<em>{s.name}</em></span>
            </button>
          ))}
        </div>
        <div className="townctl">
          <div role="group" aria-label="View">
            <button type="button" aria-pressed={!plan} onClick={() => view(false)}>3D</button>
            <button type="button" aria-pressed={plan} onClick={() => view(true)}>2D plan</button>
          </div>
          <div>
            {!full && <form action={setTown.bind(null, false)}><Submit>Hide the town</Submit></form>}
            {/* Focused by hand: Safari does not focus a tapped button, and Escape is heard from inside the town. */}
            <button type="button" className="size" aria-label={full ? 'Exit full screen' : 'Full screen'} onClick={(e) => { e.currentTarget.focus(); setFull(!full); }}>{full ? <><Minimize {...ic} />Exit</> : <Maximize {...ic} />}</button>
          </div>
        </div>
        <Zoom scene={scene} />
        <div className="towninfo" role="status">
          {starting ? <p className="t">Starting…</p> : shown && (
            <>
              <div className="hrow">
                <span><span className="t">{shown.name}</span><span className="sub">{shown.answered ? `${pct(shown.correct, shown.answered)}% right, ${shown.answered} answered` : 'Not started yet'}{shown.fixed ? `. ${shown.fixed} right today` : ''}{shown.missed ? `. ${shown.missed} back tomorrow, and the light with ${shown.missed === 1 ? 'it' : 'them'}` : ''}</span></span>
                <button type="button" className="ib" aria-label="Close" onClick={() => { setOpen(null); tags.current[shown.id]?.focus(); }}><X {...ic} /></button>
              </div>
              {shown.practice && <form action={startPractice.bind(null, shown.practice.id)}><Submit className="btn sec full" pendingText="Starting…"><span>Practice {shown.practice.name}</span></Submit></form>}
            </>
          )}
        </div>
      </div>
      <div className="townfoot"><Says id={resident.id} mood={resident.power < 1 ? 'dark' : 'lit'} />{foot}</div>
    </section>
  );
}
