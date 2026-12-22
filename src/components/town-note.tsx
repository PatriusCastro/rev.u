'use client';
import { useEffect } from 'react';
import { markNote } from '@/app/actions';

/** A private note. It counts as shown once it is on a screen, not when the server sends it. */
export function TownNote({ id, body, unread }: { id: string; body: string; unread: boolean }) {
  useEffect(() => { if (unread) markNote(id); }, [id, unread]);
  return <section className="card townnote" aria-label="A note for you"><span className="sub">A note for you</span><p>{body}</p></section>;
}
