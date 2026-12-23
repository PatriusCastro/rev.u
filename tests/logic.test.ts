import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, daysBetween, dayOf } from '../src/lib/schedule.ts';
import { rankTopics, dailyTarget, finalSweep, streak, weekDays } from '../src/lib/plan.ts';
import { parseProblem } from '../src/lib/content.ts';
import { inline, rich } from '../src/lib/math.ts';
import { STRUCTURES, WORK, inTownOrder, outcomes, townLight } from '../src/lib/town.ts';
import { RESIDENTS, setLine, speaker } from '../src/lib/residents.ts';
import { STORIES, story } from '../src/lib/stories.ts';
import { VERTEX, homes, people, structure, world } from '../src/lib/town-mesh.ts';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

test('day arithmetic', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(daysBetween('2026-11-21', '2026-11-28'), 7);
  assert.equal(dayOf('2026-11-21T17:00:00Z'), '2026-11-22', 'Manila is UTC+8');
});

test('weakest topics first, unknown between weak and strong', () => {
  const t = (id: string, answered: number, correct: number, weight = 35, unseen = 5) => ({ id, weight, answered, correct, unseen });
  const ranked = rankTopics([t('strong', 10, 9), t('unknown', 2, 2), t('weak', 10, 2), t('done', 10, 1, 35, 0)]);
  assert.deepEqual(ranked.map((x) => x.id), ['weak', 'unknown', 'strong', 'done']);
  const weighted = rankTopics([t('light', 10, 5, 30), t('heavy', 10, 5, 35)]);
  assert.equal(weighted[0].id, 'heavy', 'subject weight breaks ties');
});

test('daily target, streak and week', () => {
  assert.equal(dailyTarget(200, 128), 2);
  assert.equal(dailyTarget(15, 0), 15);
  const days = new Set(['2026-11-19', '2026-11-20']);
  assert.equal(streak(days, '2026-11-21', addDays), 2, 'today still empty keeps yesterday’s streak');
  assert.equal(streak(new Set([...days, '2026-11-21']), '2026-11-21', addDays), 3);
  assert.equal(streak(days, '2026-11-22', addDays), 0);
  assert.deepEqual(weekDays('2026-11-21', addDays).slice(0, 1), ['2026-11-16'], '21 Nov 2026 is a Saturday');
});

test('final sweep: last 21 days, not answered for 14, oldest first, 10 at most', () => {
  const c = (id: string, ago: number) => ({ id, ago });
  const ids = (daysLeft: number, list = [c('recent', 13), c('edge', 14), c('old', 40), c('mid', 20)]) => finalSweep(list, daysLeft).map((x) => x.id);
  assert.deepEqual(ids(21), ['old', 'mid', 'edge']);
  assert.deepEqual(ids(1), ['old', 'mid', 'edge']);
  assert.deepEqual(ids(22), [], 'too early');
  assert.deepEqual(ids(0), [], 'exam day');
  assert.deepEqual(ids(-3), [], 'after the exam');
  const many = ids(10, Array.from({ length: 12 }, (_, i) => c(String(i), 14 + i)));
  assert.equal(many.length, 10); assert.equal(many[0], '11');
});

const good = `topic: trigonometry/angles-of-elevation
answer: C
hint: Start at B.

From A the angle is 30°.

A. 20.00 m    B. 28.28 m    C. 34.64 m    D. 40.00 m

## Solution
Let $x$ be the distance.
---
$h = 20\\sqrt{3}$ m.`;

test('problem parser', () => {
  const p = parseProblem(good);
  assert.equal(p.body, 'From A the angle is 30°.');
  assert.deepEqual(p.choices.map((c) => c.text), ['20.00 m', '28.28 m', '34.64 m', '40.00 m']);
  assert.equal(p.steps.length, 2);
  assert.throws(() => parseProblem(good.replace('answer: C', 'answer: E')), /not one of the choices/);
  assert.throws(() => parseProblem(good.replace('answer: C\n', '')), /not one of the choices/);
  assert.throws(() => parseProblem(good.split('## Solution')[0]), /missing "## Solution"/);
  assert.throws(() => parseProblem(good.replace(/## Solution[\s\S]*/, '## Solution\n---\n')), /no steps/);
});

test('math renderer escapes text and renders math', () => {
  assert.match(inline('a <b> $x^2$'), /a &lt;b&gt; <span class="katex">/);
  assert.equal(rich('## Sine law\nUse it.\n\n- one\n- two'), '<h2>Sine law</h2><p>Use it.</p><ul><li>one</li><li>two</li></ul>');
});

test('town: every built-in topic belongs to one structure, in its own subject', () => {
  const dir = new URL('../content/lessons/', import.meta.url);
  const topics = readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\\/g, '/').slice(0, -3)).sort();
  assert.deepEqual(STRUCTURES.flatMap((s) => s.topics as readonly string[]).sort(), topics);
  assert.deepEqual(Object.keys(WORK).sort(), topics);
  for (const w of Object.values(WORK)) assert.ok(w.length <= 42 && !w.includes('\u2014'), w);
  for (const s of STRUCTURES) for (const t of s.topics) assert.match(readFileSync(new URL(t + '.md', dir), 'utf8'), new RegExp(`^subject: ${s.subject}\\s`), t);
});

test('town light: none due, some fixed, all fixed, some missed', () => {
  const dam = 'hydraulics/dams-hydrology', gate = 'hydraulics/fluid-flow';
  const due = (...ids: string[]) => ids.map((id) => ({ id, topic: dam }));
  const did = (result: 'right' | 'guess' | 'miss', ...ids: string[]) => ids.map((id) => ({ id, topic: dam, result }));
  const fresh = townLight([], []);
  assert.equal(Object.keys(fresh).length, 9);
  assert.ok(Object.values(fresh).every((l) => l.power === 1), 'a new reviewer sees every light on');
  assert.deepEqual(townLight(due('a', 'b', 'c'), []).dam, { due: 3, fixed: 0, missed: 0, power: 0 }, 'nothing fixed yet');
  assert.deepEqual(townLight(due('a', 'b'), did('right', 'c', 'd')).dam, { due: 2, fixed: 2, missed: 0, power: .5 });
  assert.deepEqual(townLight([], did('right', 'a', 'b', 'c')).dam, { due: 0, fixed: 3, missed: 0, power: 1 }, 'all fixed');
  assert.deepEqual(townLight([], did('miss', 'a', 'b')).dam, { due: 0, fixed: 0, missed: 2, power: 0 }, 'missing everything lights nothing');
  assert.equal(townLight([], [...did('right', 'a'), ...did('miss', 'b')]).dam.power, .5, 'a miss keeps its share of the light off');
  assert.deepEqual(townLight(due('a'), did('guess', 'b')).dam, { due: 1, fixed: 0, missed: 0, power: 0 }, 'a guess counts on neither side');
  assert.deepEqual(townLight([], [...did('miss', 'a'), ...did('right', 'a')]).dam, { due: 0, fixed: 1, missed: 0, power: 1 }, 'the latest answer counts');
  const mixed = townLight([...due('a'), { id: 'x', topic: 'u/abc123' }], [{ id: 'g', topic: gate, result: 'right' }]);
  assert.equal(mixed.gate.power, 1, 'structures do not share light');
  assert.equal(Object.values(mixed).reduce((n, l) => n + l.due, 0), 1, 'a topic a user wrote has no structure');
});

test('town outcomes: what one answer does to its structure', () => {
  const dam = 'hydraulics/dams-hydrology', due = [{ id: 'a', topic: dam }, { id: 'b', topic: dam }];
  const o = outcomes(due[0], due, [])!;
  assert.equal(o.id, 'dam');
  assert.equal(o.before.dam.power, 0);
  assert.deepEqual([o.after.right, o.after.miss, o.after.guess].map((l) => [l.due, l.fixed, l.missed, l.power]), [[1, 1, 0, .5], [1, 0, 1, 0], [1, 0, 0, 0]]);
  assert.equal(outcomes({ id: 'new', topic: dam }, [], [])!.after.miss.power, 0, 'a practice miss shows too');
  assert.equal(outcomes({ id: 'x', topic: 'u/abc123' }, [], []), null);
});

test('town shapes are whole triangles with real numbers', () => {
  const ok = (v: number[]) => v.length > 0 && v.length % (3 * VERTEX) === 0 && v.every(Number.isFinite);
  assert.ok(ok(world()));
  for (const s of STRUCTURES) for (const d of [0, .3, 1]) for (const seen of [0, .6, 1]) assert.ok(ok(structure(s.id, d, 1, seen)), `${s.id} at ${d}`);
  for (const d of [0, 1]) for (const s of [undefined, ...STRUCTURES]) {
    const all = Object.fromEntries(STRUCTURES.map((x) => [x.id, d])) as Parameters<typeof people>[0];
    assert.ok(ok(people(all, s ? { [s.id]: 1 } : {}, 2, s?.id)));
  }
});

const TONE = /fail|pass(ing|ed)? rate|passing|disappoint|let (us|me|them) down|ashamed|angry|lazy|hurry|wrong|\u2014/i;
test('residents: enough lines, none twice, none out of tone', () => {
  const lines = Object.values(RESIDENTS).flatMap((r) => [r.dark, r.lit]);
  assert.equal(Object.keys(RESIDENTS).length, STRUCTURES.length);
  for (const l of lines) assert.ok(l.length >= 3, 'at least three a state');
  const all = lines.flat();
  assert.equal(new Set(all).size, all.length, 'a line used in two places could show twice in a row');
  for (const l of all) assert.doesNotMatch(l, TONE, l);
});

test('stories: every problem in the town has its own, with no numbers in it', () => {
  const root = join(import.meta.dirname, '..', 'content', 'problems'), topics = new Set<string>(STRUCTURES.flatMap((s) => [...s.topics]));
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && f.name.endsWith('.txt'));
  const inTown = files.filter((f) => topics.has(parseProblem(readFileSync(join(f.parentPath, f.name), 'utf8')).topic)).map((f) => f.name.slice(0, -4));
  assert.deepEqual(Object.keys(STORIES).sort(), inTown.sort(), 'a new problem needs a story in src/lib/stories.ts');
  const asks = Object.values(STORIES).map(([, ask]) => ask), done = Object.values(STORIES).map(([, , d]) => d), miss = Object.values(STORIES).map(([, , , m]) => m);
  assert.equal(new Set(asks).size, asks.length); assert.equal(new Set(done).size, done.length); assert.equal(new Set(miss).size, miss.length);
  for (const id of Object.keys(STORIES)) {
    const s = story('any/' + id);
    for (const l of Object.values(s)) { assert.doesNotMatch(l, TONE, l); assert.doesNotMatch(l, /\d/, 'numbers belong to the problem: ' + l); assert.ok(l.length <= 125, l); }
    for (const l of [s.right, s.miss, s.guess]) assert.match(l, /Engineer/, 'an answer is spoken to the engineer');
    assert.ok(s.guess.includes(STORIES[id][0]), 'the reply names what the problem is about');
    assert.doesNotMatch(s.miss, /tomorrow/, 'the title above it says when it comes back');
  }
});

test('residents: the structure with the most repeats due speaks, then turns by day', () => {
  const s = (id: string, due: number, missed: number, power: number) => ({ id, due, missed, fixed: 0, power });
  assert.equal(speaker([s('a', 1, 4, 0), s('b', 3, 0, 0), s('c', 0, 0, 1)], 0).id, 'b');
  assert.equal(speaker([s('a', 0, 0, 1), s('b', 0, 2, 0)], 0).id, 'b');
  assert.deepEqual([0, 1, 2].map((d) => speaker([s('a', 0, 0, 1), s('b', 0, 0, 1)], d).id), ['a', 'b', 'a']);
});

test('set summary line comes from the real state', () => {
  const dam = 'hydraulics/dams-hydrology', wood = 'structural/timber', n = homes();
  assert.equal(Object.values(n).reduce((a, b) => a + b, 0), 19);
  const q = (id: string, topic = dam) => ({ id, topic }), did = (result: 'right' | 'miss' | 'guess', ...x: { id: string; topic: string }[]) => x.map((y) => ({ ...y, result }));
  assert.equal(setLine([q('a')], true, [], did('right', q('a')), n), 'The dam holds, and 4 homes have light again.');
  assert.equal(setLine([q('a'), q('w', wood)], true, [], did('right', q('a'), q('w', wood)), n), 'The inn and the dam hold, and 5 homes have light again.');
  assert.equal(setLine([q('w', wood)], true, [], did('right', q('w', wood)), n), 'The inn holds, and 1 home has light again.');
  assert.equal(setLine([q('a')], true, [q('b'), q('c')], did('right', q('a')), n), 'The dam is brighter. 2 repeats there are still waiting.');
  assert.equal(setLine([q('a')], true, [q('b')], did('miss', q('a')), n), 'The dam is resting. 1 repeat there is still waiting.');
  assert.equal(setLine([q('a')], true, [], did('miss', q('a')), n), 'The dam is resting. Its 4 homes have candles until tomorrow.');
  assert.equal(setLine([q('a')], false, [], did('right', q('a')), n), 'The dam holds, and 4 homes are still lit.');
  assert.equal(setLine([q('x', 'u/mine')], true, [], [], n), null);
});

test('a repeat set stays at one structure before the next and loses nothing', () => {
  const r = (id: string, topic: string) => ({ id, topic });
  const due = [r('w1', 'structural/timber'), r('mine', 'user/own'), r('d1', 'hydraulics/dams-hydrology'), r('w2', 'structural/statics-mechanics'), r('d2', 'hydraulics/hydrodynamics'), r('d3', 'hydraulics/dams-hydrology')];
  assert.deepEqual(inTownOrder(due).map((x) => x.id), ['d1', 'd2', 'd3', 'w1', 'w2', 'mine']);
  assert.deepEqual(inTownOrder([]), []);
});
