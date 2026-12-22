'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, CircleHelp, X } from 'lucide-react';
import type { Light, Result, StructureId, outcomes } from '@/lib/town';
import type { Scene } from './town-scene';
import { Says } from './resident';
import { Zoom } from './town';
import { ic } from './ui';

export type TownOutcome = NonNullable<ReturnType<typeof outcomes>> & { seen: number };

const ICON = { right: Check, guess: CircleHelp, miss: X };
const HOLD_MS = 450; // the light changes once the reviewer has had time to look

function line(result: Result, now: Light) {
  if (result === 'guess') return 'A guess counts neither way.';
  const parts = [now.fixed && `${now.fixed} right today`, now.due && `${now.due} still due`, now.missed && `${now.missed} back tomorrow`].filter(Boolean).join(', ');
  return `${result === 'miss' ? 'Its lights stay low until tomorrow.' : now.power === 1 ? 'Every light is on.' : 'More of its lights are on.'} ${parts}.`;
}

/** The answer's outcome on the map: the problem's structure up close, with its light and cracks changing.
 *  The words always show. The picture is left out when it cannot be drawn. */
export function TownAnswer({ town, result }: { town: TownOutcome; result: Result | null }) {
  const [scene, setScene] = useState<Scene | null>(null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null), mark = useRef<HTMLSpanElement>(null);

  useEffect(() => { import('./town-scene').catch(() => {}); }, []); // ready before the first answer

  useEffect(() => {
    if (!result) return;
    let gone = false, made: Scene | null = null;
    const fail = () => { setScene(null); setFailed(true); };
    // After the feedback has been painted, so the map never holds up the answer.
    const wait = requestAnimationFrame(() => setTimeout(async () => {
      try {
        const { createTown } = await import('./town-scene');
        if (gone) return;
        made = createTown(fail);
        if (made) setScene(made); else fail();
      } catch { if (!gone) fail(); }
    }));
    // Only as far as needed to clear the docked button, and the Scratch pad button above it where there is one.
    const page = box.current?.closest('.scroll'), dock = page?.querySelector('.dock'), pad = page?.parentElement?.querySelector('.fab');
    const covered = (dock?.clientHeight ?? 0) + (pad?.clientHeight ? pad.clientHeight + 12 : 0);
    const under = box.current && page ? box.current.getBoundingClientRect().bottom - (page.getBoundingClientRect().bottom - covered) : 0;
    if (under > 0) page!.scrollBy({ top: under, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return () => { gone = true; cancelAnimationFrame(wait); made?.destroy(); };
  }, [result]);

  useLayoutEffect(() => {
    if (!scene || !host.current || !result) return;
    const before = Object.fromEntries(Object.entries(town.before).map(([id, l]) => [id, 1 - l.power])) as Record<StructureId, number>;
    scene.mount(host.current, { damage: before, seen: town.seen, tags: { [town.id]: mark.current }, focus: town.id });
    const t = setTimeout(() => {
      scene.update({ damage: { ...before, [town.id]: 1 - town.after[result].power }, seen: town.seen });
      if (result === 'right') scene.celebrate(town.id);
    }, HOLD_MS);
    return () => clearTimeout(t);
  }, [scene, result, town]);

  if (!result) return null;
  const Icon = ICON[result];
  return (
    <div className="card townans" ref={box}>
      {!failed && (
        <div className="townpic" ref={host}>
          <div className="towntags" aria-hidden><span className={'mark ' + result} ref={mark} hidden={!scene}><Icon {...ic} strokeWidth={2.5} /></span></div>
          {scene && <Zoom scene={scene} />}
        </div>
      )}
      <p role="status"><b className="t">{town.name}</b><span className="sub">{line(result, town.after[result])}</span></p>
      <Says id={town.id} mood={result} />
    </div>
  );
}
