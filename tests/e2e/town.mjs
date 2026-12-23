// The town on Today, against a running app and local Supabase: counts, light, touch, keyboard, reduced motion, no WebGL.
// Usage: node tests/e2e/town.mjs. Parts run side by side, each with its own user. Same settings as uat.mjs.
import { chromium } from 'playwright-core';
import { mkdirSync, readFileSync } from 'node:fs';
import { story } from '../../src/lib/stories.ts';
const BASE = process.env.BASE ?? 'http://localhost:3000';
const env = Object.fromEntries(readFileSync('.env.local', 'utf8').replace(/\r/g, '').trim().split('\n').map((l) => l.split(/=(.*)/s).slice(0, 2)));
const API = env.NEXT_PUBLIC_SUPABASE_URL, SR = env.SUPABASE_SERVICE_ROLE_KEY;
const H = { apikey: SR, Authorization: `Bearer ${SR}`, 'Content-Type': 'application/json', Prefer: 'return=representation' };
const rest = async (path, method = 'GET', body) => { const r = await fetch(`${API}/rest/v1/${path}`, { method, headers: H, body: body && JSON.stringify(body) }), j = await r.json(); if (!r.ok) throw new Error(path + ' ' + JSON.stringify(j)); return j; };
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date());
const shots = import.meta.dirname + '/out/'; mkdirSync(shots, { recursive: true });
const results = [];
const check = (name, ok, extra = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra !== '' ? `  (${extra})` : ''}`);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const questions = await rest('questions?select=id,answer,topic_id&owner_id=is.null&order=id');

/** A new reviewer with repeats due: { topic: how many }. Counts every draw call the page makes. */
async function reviewer(tag, due = {}, options = {}, setup = () => {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
  await ctx.addInitScript(() => {
    window.frames30 = 0;
    const use = WebGL2RenderingContext.prototype.clearColor; // called once for each frame drawn
    WebGL2RenderingContext.prototype.clearColor = function (...a) { window.frames30++; window.townGl = this; return use.apply(this, a); };
  });
  await ctx.addInitScript(setup);
  const page = await ctx.newPage(); page.setDefaultTimeout(10000);
  page.errors = []; page.on('pageerror', (e) => page.errors.push(String(e)));
  const email = `town-${tag}-${Date.now()}@revu.test`;
  await page.goto(BASE + '/login?mode=signup'); await page.fill('input[name=email]', email); await page.fill('input[name=password]', 'town-pass-12');
  await page.click('button:has-text("Create account")'); await page.waitForURL('**/setup');
  await page.fill('input[name=exam_date]', '2027-03-01'); await page.click('text=Save exam date'); await page.waitForURL(BASE + '/');
  page.uid = (await (await fetch(`${API}/auth/v1/admin/users?per_page=1000`, { headers: H })).json()).users.find((u) => u.email === email).id;
  const rows = Object.entries(due).flatMap(([t, n]) => questions.filter((q) => q.topic_id === t).slice(0, n));
  if (rows.length) await rest('repeats', 'POST', rows.map((q) => ({ user_id: page.uid, question_id: q.id, interval: 1, due: today, misses: 1 })));
  page.home = async () => { await page.goto(BASE + '/'); await page.waitForSelector('.town canvas'); };
  page.frames30 = async (ms) => { const a = await page.evaluate(() => window.frames30); await page.waitForTimeout(ms); return await page.evaluate(() => window.frames30) - a; };
  page.labels = () => page.locator('.towntags button').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')));
  return page;
}
const DUE = { 'hydraulics/dams-hydrology': 3, 'structural/analysis': 2, 'structural/timber': 1 };
const sum = (labels) => labels.reduce((n, l) => n + Number(l.match(/(\d+) repeats? due/)?.[1] ?? 0), 0);
const place = (page, name) => page.locator(`.towntags button[aria-label^="${name}"]`).evaluate((b) => b.style.transform);
const answer = async (page, right, guess = false) => {
  const id = await page.evaluate(() => location.pathname.split('/')[2]);
  const [a] = await rest(`attempts?select=question_ids,answers(question_id)&id=eq.${id}`);
  const q = questions.find((x) => x.id === a.question_ids.find((i) => !a.answers.some((y) => y.question_id === i)));
  if (guess) await page.click('label.check:has-text("I am guessing")');
  await page.click(`.opts button:has(i:text-is("${right ? q.answer : 'ABCD'.replace(q.answer, '')[0]}"))`); await page.waitForSelector('.fb');
  return a.question_ids;
};

const PARTS = {
  async 'counts and light'() {
    const page = await reviewer('light', DUE);
    // A topic this user wrote has no structure. Its repeat still counts and still opens from Start repeats.
    const topic = `u/town${Date.now()}`, [sample] = await rest('questions?select=*&limit=1'), [area] = await rest('topics?select=*&limit=1');
    await rest('topics', 'POST', { ...area, id: topic, name: 'My own topic', owner_id: page.uid });
    await rest('questions', 'POST', { ...sample, id: topic + '-q', topic_id: topic, owner_id: page.uid });
    await rest('repeats', 'POST', { user_id: page.uid, question_id: topic + '-q', interval: 1, due: today, misses: 1 });
    await page.goto(BASE + '/notebook?tab=today'); const notebook = await page.locator('.rows .item').count();
    await page.home();
    const labels = await page.labels(), title = await page.textContent('.townfoot .big');
    check('nine structures, each a button with its state in words', labels.length === 9 && labels.every((l) => /, (\d+ repeats? due|nothing due)$/.test(l)));
    check('count matches the notebook', notebook === 7 && title === '7 repeats due', `notebook ${notebook}, town "${title}"`);
    check('structures hold every repeat but the one with no structure', sum(labels) === 6, sum(labels));
    check('one filled green control', await page.locator('.btn.pri:visible, .hero:visible').count() === 1);
    for (const [w, h] of [[360, 740], [768, 1024], [1280, 800]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(250);
      const m = await page.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect(), s = document.querySelector('.scroll');
        const nav = [...document.querySelectorAll('nav')].map((n) => n.getBoundingClientRect()).filter((r) => r.width > r.height && r.height)[0];
        return { wide: document.documentElement.scrollWidth > innerWidth || s.scrollWidth > s.clientWidth, share: box('.townpic').height / innerHeight, button: box('.townfoot .btn').bottom, floor: nav && nav.top > innerHeight / 2 ? nav.top : innerHeight };
      });
      check(`${w}px: no sideways scroll, main button in view`, !m.wide && m.button <= m.floor, `button ends at ${Math.round(m.button)}, visible to ${Math.round(m.floor)}`);
      if (w === 360) check('360px: the picture is about 45% of the screen', m.share > .4 && m.share <= .46, m.share.toFixed(2));
      const tags = await page.locator('.towntags button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect()).map((r) => [r.x, r.y, r.width, r.height]));
      const near = Math.min(...tags.flatMap((a, i) => tags.slice(0, i).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1]))));
      check(`${w}px: 44px tap areas that do not cover each other`, tags.every((t) => t[2] > 43.9 && t[3] > 43.9) && near >= 40, `smallest ${Math.min(...tags.map((t) => Math.min(t[2], t[3]))).toFixed(3)}px, closest centres ${Math.round(near)}px`);
      await page.screenshot({ path: `${shots}town-${w}.png` });
    }
    await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
    const axe = await page.evaluate(async () => (await window.axe.run('.town', { resultTypes: ['violations'] })).violations.map((v) => `${v.id}: ${v.nodes[0].target}`));
    check('axe finds nothing in the town', axe.length === 0, axe.join('; '));
    // Tapping the dam starts only the dam. Right, guessed and missed answers then change its light by the rule.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('.towntags button[aria-label^="Gravity dam"]'); await page.waitForURL('**/attempt/**');
    const set = await answer(page, true);
    check('a structure starts only its own repeats', set.length === 3 && set.every((id) => questions.find((q) => q.id === id)?.topic_id.startsWith('hydraulics/')), set.length);
    await page.home();
    check('a repeat answered right leaves the structure', (await page.labels()).includes('Gravity dam, 2 repeats due'));
    check('the started set can be continued', await page.isVisible('.townfoot >> text=2 left in the set you started.') && await page.isVisible('text=Continue repeats'));
    await page.click('text=Continue repeats'); await page.waitForURL('**/attempt/**'); await answer(page, true, true); await page.home();
    check('a guessed repeat is not due today', (await page.labels()).includes('Gravity dam, 1 repeat due'));
    await page.click('text=Continue repeats'); await page.waitForURL('**/attempt/**'); await answer(page, true); await page.home();
    check('structure with everything answered reads as sound', (await page.labels()).includes('Gravity dam, nothing due'));
    await page.click('.towntags button[aria-label^="Gravity dam"]');
    const info = await page.textContent('.towninfo');
    check('a guess is not counted as fixed', info.includes('2 right today'), info);
    await page.click('text=Start repeats'); await page.waitForURL('**/attempt/**');
    const [a] = await rest(`attempts?select=question_ids&id=eq.${page.url().split('/')[4].split('?')[0]}`);
    check('Start repeats still includes the topic the user wrote', a.question_ids.includes(topic + '-q') && a.question_ids.length === 4, a.question_ids.length);
    check('no page errors', page.errors.length === 0, page.errors.join('; '));
  },
  async 'missed repeats'() {
    const page = await reviewer('miss', { 'structural/timber': 2 }); await page.home();
    await page.click('text=Start repeats'); await page.waitForURL('**/attempt/**'); await answer(page, false); await page.home();
    await page.click('text=Continue repeats'); await page.waitForURL('**/attempt/**'); await answer(page, false); await page.home();
    check('missing everything does not light the structure', (await page.labels()).includes('Seaside inn, 2 back tomorrow') && await page.isVisible('.townfoot >> text=No repeats due today'), (await page.labels())[2]);
    await page.click('.towntags button[aria-label^="Seaside inn"]'); await page.waitForTimeout(400);
    check('and says when it comes back', (await page.textContent('.towninfo')).includes('2 back tomorrow, and the light with them'), await page.textContent('.towninfo'));
    await page.screenshot({ path: shots + 'town-missed.png' });
  },
  async 'every answer on the map'() {
    const page = await reviewer('each'); await page.home();
    await page.click('button:has-text("Start practice")'); await page.waitForURL('**/attempt/**');
    const words = [];
    for (const [i, [right, guess, kind]] of [[true, false, 'right'], [false, false, 'miss'], [true, true, 'guess'], [true, false, 'right']].entries()) {
      await answer(page, right, guess); if (!i) await page.waitForTimeout(400); if (!i) await page.locator('.townans').evaluate((e) => new Promise((r) => { let y; const same = () => { const now = e.getBoundingClientRect().y; if (now === y) r(); else { y = now; setTimeout(same, 150); } }; same(); })); await page.waitForSelector('.townans canvas'); await page.waitForSelector(`.townans .mark.${kind}:visible`);
      words.push(await page.textContent('.townans p')); await page.waitForTimeout(900); await page.screenshot({ path: `${shots}town-answer-${i + 1}-${kind}.png` });
      if (!i) {
        const [map, dock] = await Promise.all(['.townans', '.dock'].map((x) => page.locator(x).boundingBox()));
        const moved = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.scrollTop && !e.matches('.scroll')).length);
        check('only the problem scrolled', moved === 0, moved);
        check('the map scrolls into view above the next button', map.height > 240 && map.y >= 60 && map.y + map.height <= dock.y + 17, `map ends at ${Math.round(map.y + map.height)}, button bar starts at ${Math.round(dock.y)}`);
        check('one canvas, so contexts do not pile up', await page.locator('canvas:not(.padc canvas)').count() === 1);
        await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' });
        const axe = await page.evaluate(async () => (await window.axe.run('.townans', { resultTypes: ['violations'] })).violations.map((v) => v.id)); check('axe finds nothing in the answer map', axe.length === 0, axe.join());
      }
      await page.click('.next'); await page.waitForSelector('.townans', { state: 'detached' });
    }
    check('right, missed and guessed practice answers each show on the map', /Every light is on\. 1 right today/.test(words[0]) && /stay low until tomorrow\. 1 right today, 1 back tomorrow/.test(words[1]) && /counts neither way/.test(words[2]) && /More of its lights are on\. 2 right today, 1 back tomorrow/.test(words[3]), words.join(' | '));
    await page.home();
    const name = words[0].split(/Every|More|Its/)[0];
    check('Today agrees with the last answer', (await page.labels()).includes(`${name}, 1 back tomorrow`), name);
    check('no page errors', page.errors.length === 0, page.errors.join('; '));
  },
  async 'mock exam'() {
    const page = await reviewer('mock'); await page.home();
    await page.goto(BASE + '/subjects/math'); await page.click('text=Take a mock exam'); await page.waitForURL('**/attempt/**');
    await page.click('.opts button >> nth=0'); await page.click('button:has-text("Save and next")'); await page.waitForSelector('h1:has-text("Mock exam 2 of")');
    check('a mock exam shows no map and no residents', await page.locator('.townans, .says, .reply').count() === 0);
    await page.home(); check('an open mock changes nothing in the town', (await page.labels()).every((l) => l.endsWith('nothing due')));
  },
  async 'residents and notes'() {
    const page = await reviewer('notes', { 'structural/timber': 2 }); await page.home();
    const said = async (at = '.says') => { await page.waitForFunction((q) => document.querySelector(q + ' q')?.textContent, at); return page.textContent(at + ' p'); };
    const first = await said(); await page.screenshot({ path: shots + 'res-today-dark.png' });
    check('one resident on Today, from the structure with repeats due', await page.locator('.says').count() === 1 && first.startsWith('Ate Grace, innkeeper'), first);
    await page.home(); const second = await said(); check('the next visit has another line', second !== first && second.startsWith('Ate Grace'), second);
    await page.click('text=Start repeats'); await page.waitForURL('**/attempt/**');
    check('the resident is on the problem', (await said()).startsWith('Ate Grace'));
    check('the problem names its place and why it is there', await page.innerText('.place b') === 'Seaside inn' && await page.innerText('.place .sub') === 'Its timber posts and joists'); await page.screenshot({ path: shots + 'res-problem.png' });
    const [set] = await rest(`attempts?select=question_ids&id=eq.${page.url().split('/')[4].split('?')[0]}`), told = story(set.question_ids[0]); check('and tells the story of this problem', (await said()).endsWith(told.ask), told.ask);
    await answer(page, true); const after = await said('.reply'); check('and thanks the engineer about the same thing', after.includes(told.right) && after.endsWith('Ate Grace, innkeeper'), after);
    await page.waitForTimeout(1300); await page.screenshot({ path: shots + 'res-answer.png' });
    await page.click('.next'); await page.waitForSelector('.townans', { state: 'detached' }); await answer(page, true); const again = await said('.reply');
    check('two answers in a row get different lines', again !== after, again);
    await page.click('.next'); await page.waitForSelector('.townline');
    check('the summary counts homes from the real state', await page.textContent('.townline') === 'The inn holds, and 1 home has light again.', await page.textContent('.townline')); await page.screenshot({ path: shots + 'res-summary.png' });
    await page.home(); check('all done, no note', (await page.textContent('.townfoot')).includes('Every light is on. Nothing is due until tomorrow.') && await page.locator('.townnote').count() === 0);
    await rest('town_notes', 'POST', [{ user_id: page.uid, body: 'Second note', created_at: '2026-12-02T00:00:00Z' }]); await rest('town_notes', 'POST', [{ user_id: page.uid, body: 'First note, <b>as typed</b>', created_at: '2026-12-01T00:00:00Z' }]);
    await page.home(); check('the oldest note shows, as plain text', (await page.textContent('.townnote p')) === 'First note, <b>as typed</b>'); await page.waitForTimeout(700); await page.screenshot({ path: shots + 'res-note.png' });
    const saved = await rest(`town_notes?select=body,shown_at&user_id=eq.${page.uid}&order=created_at`); check('only that note is marked shown', !!saved[0].shown_at && !saved[1].shown_at);
    await page.home(); check('the same note stays for the day', (await page.textContent('.townnote p')).startsWith('First note'));
    await page.click('text=Hide the town'); await page.waitForSelector('text=Show the town'); check('hiding the town hides residents, not the note', await page.locator('.says').count() === 0 && await page.isVisible('.townnote'));
    check('no page errors', page.errors.length === 0, page.errors.join('; '));
    const other = await reviewer('nonote', { 'structural/timber': 1 }); await rest('town_notes', 'POST', [{ user_id: other.uid, body: 'Not yet' }]);
    await other.home(); check('no note while repeats are due', await other.locator('.townnote').count() === 0);
    await other.click('text=Start repeats'); await other.waitForURL('**/attempt/**'); await answer(other, false); await other.click('.next'); await other.waitForSelector('.townline');
    check('a missed set is told kindly', await other.textContent('.townline') === 'The inn is resting. Its home has candles until tomorrow.', await other.textContent('.townline'));
    await other.home(); check('a note shows even when some were missed', await other.isVisible('.townnote'));
  },
  async 'the moment after an answer'() {
    const page = await reviewer('moment', { 'structural/analysis': 3 }), ctx = page.context(), small = { width: 360, height: 640 };
    await page.setViewportSize(small); await page.home();
    await page.click('text=Start repeats'); await page.waitForURL('**/attempt/**'); await page.waitForTimeout(500);
    const ids = (await rest(`attempts?select=question_ids&id=eq.${page.url().split('/')[4].split('?')[0]}`))[0].question_ids;
    const wrongKey = async () => { const [a] = await rest(`attempts?select=question_ids,answers(question_id)&id=eq.${page.url().split('/')[4].split('?')[0]}`), done = a.answers.map((x) => x.question_id); return 'ABCD'.replace(questions.find((q) => q.id === a.question_ids.find((x) => !done.includes(x))).answer, '')[0]; };
    const title = await page.textContent('h1'), key = await wrongKey(), pick = `.opts button:has(i:text-is("${key}"))`;
    await ctx.setOffline(true); await page.click(pick); await page.waitForSelector('.alert');
    check('offline: the problem stays, and says the answer was not saved', await page.textContent('h1') === title && (await page.textContent('.alert')).includes('not saved') && await page.isEnabled(pick)); await page.screenshot({ path: shots + 'moment-offline.png' });
    await ctx.setOffline(false); await page.click(pick); await page.waitForSelector('.reply'); await page.waitForTimeout(1400); await page.screenshot({ path: shots + 'moment-miss-360.png' });
    check('back online: the same tap is saved', await page.locator('.alert').count() === 0);
    const y = (s) => page.locator(s).first().evaluate((e) => { const r = e.getBoundingClientRect(); return [r.top, r.bottom]; }), dock = await y('.next');
    const [say, step] = [await y('.reply'), await y('.steps li')];
    check('a miss shows the reply and the first step without scrolling', say[0] >= 0 && step[0] >= say[1] && step[1] <= dock[0], `reply ${say.map(Math.round)}, step ${step.map(Math.round)}, button ${Math.round(dock[0])}`);
    const under = await page.evaluate((b) => [...document.querySelectorAll('.q, .opts button, .after .fb')].filter((e) => { const r = e.getBoundingClientRect(); return r.top < b - 1 && r.bottom > b + 1; }).map((e) => e.className), say[1]); check('nothing is half hidden under the reply', !under.length, under.join());
    const [{ steps }] = await rest(`questions?select=steps&id=eq.${ids[0]}`), open = await page.locator('.steps li').count(); check('a miss opens the whole solution at once', open > 1 && open === steps.length && await page.locator('text=Show next step').count() === 0, open);
    check('after an answer the guess box is gone', await page.locator('.solve .check').count() === 0);
    check('after a miss the solution comes before the map', await page.evaluate(() => !!(document.querySelector('.steps').compareDocumentPosition(document.querySelector('.townans')) & 4)));
    const covers = () => page.evaluate(() => { const f = document.querySelector('.fab').getBoundingClientRect(), bar = document.querySelector('.dock').getBoundingClientRect().top; return [...document.querySelectorAll('.scroll button')].filter((e) => { const r = e.getBoundingClientRect(); return (e.closest('.dock') || (r.top + r.bottom) / 2 < bar) && r.right > f.left && r.left < f.right && r.bottom > f.top && r.top < f.bottom; }).map((e) => e.innerText || e.getAttribute('aria-label')); });
    const mid = await covers(); await page.evaluate(() => { document.querySelector('.scroll').scrollTop = 1e5; }); await page.waitForTimeout(300); const end = await covers();
    check('the scratch pad button covers no button', !mid.length && !end.length, [...mid, ...end].join()); check('and still has its name', await page.getByRole('button', { name: 'Scratch pad', exact: true }).count() === 1);
    await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' }); const axe = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ['violations'] })).violations.map((v) => v.id)); check('axe finds nothing on the answered problem', axe.length === 0, axe.join());
    await ctx.setOffline(true); await page.click('.next'); await page.waitForSelector('.dock .alert'); check('offline: Next problem stays and says why', await page.isVisible('.after .fb')); await ctx.setOffline(false);
    // The answer reached the server but its reply was lost: trying again moves on instead of getting stuck.
    await page.click('.next'); await page.waitForSelector('.after', { state: 'detached' }); const second = await page.textContent('h1'), again = `.opts button:has(i:text-is("${await wrongKey()}"))`;
    await page.route('**/attempt/**', async (r) => { if (r.request().method() !== 'POST') return r.continue(); await r.fetch(); await r.abort(); }); await page.click(again); await page.waitForSelector('.alert'); await page.unroute('**/attempt/**');
    await page.click(again); await page.waitForFunction((t) => document.querySelector('h1').textContent !== t, second); check('a lost reply does not block the set', true);
    const third = `.opts button:has(i:text-is("${questions.find((q) => q.id === ids[2]).answer}"))`; await page.waitForSelector('.opts button:not(:disabled)'); check('Show me how says it comes back', await page.isVisible('text=“Show me how” brings it back tomorrow.'));
    await page.focus(third); await page.keyboard.press('Enter'); await page.waitForSelector('.reply'); check('a right answer still opens one step at a time', await page.locator('.steps li').count() === 1 && await page.isVisible('text=Show next step')); check('keyboard: focus goes to the reply, not back to the page', await page.evaluate(() => document.activeElement.matches('.after')));
    await page.click('.next'); await page.waitForSelector('.rows'); await page.waitForTimeout(400); const rows = await page.locator('.rows .stage').allInnerTexts();
    check('the summary lists the missed ones first', rows.length === 3 && rows.slice(0, 2).every((r) => r.includes('tomorrow')) && rows[2].includes('3 days'), rows.join(' | ')); check('and Back to Today is in view', (await y('.dock .btn'))[1] <= 640); await page.screenshot({ path: shots + 'moment-summary.png' });
    const slow = await ctx.newCDPSession(page); await page.home(); await slow.send('Network.enable'); await slow.send('Network.emulateNetworkConditions', { offline: false, latency: 1200, downloadThroughput: 1e5, uploadThroughput: 5e4 });
    await page.click('nav a[href="/subjects"]'); await page.waitForTimeout(400); check('slow data: the tapped item lights up at once', new URL(page.url()).pathname === '/' && await page.evaluate(() => { const bg = (h) => getComputedStyle(document.querySelector('nav a[href="' + h + '"]:not(.brand)')).backgroundColor; return bg('/subjects') === 'rgb(227, 242, 236)' && bg('/') === 'rgba(0, 0, 0, 0)'; })); await page.screenshot({ path: shots + 'moment-loading.png' });
    await page.waitForSelector('.subj'); const card = await page.locator('.subj', { hasText: 'Structural' }).innerText(); check('a subject ring counts topics started', /1\/7/.test(card) && /1 of 7 topics started, 33% right so far/.test(card), card.replace(/\n/g, ' ')); await page.screenshot({ path: shots + 'moment-subjects.png' });
    check('no page errors', page.errors.length === 0, page.errors.join('; '));
  },
  async 'small phone: buttons in view'() {
    const small = { width: 360, height: 640 };
    const fresh = await reviewer('first', {}, { viewport: small }); await fresh.home(); await fresh.waitForTimeout(500);
    const start = await fresh.locator('.townfoot button:has-text("Start practice")').boundingBox(), bar = await fresh.locator('nav.nav').boundingBox();
    check('a first visit on a small phone shows Start practice', !!start && start.y + start.height <= bar.y, start && `ends at ${Math.round(start.y + start.height)}, bar at ${Math.round(bar.y)}`); check('and only once', await fresh.locator('button:has-text("Start practice")').count() === 1); await fresh.screenshot({ path: shots + 'moment-first-360.png' });
    const many = await reviewer('many', { 'structural/analysis': 9 }, { viewport: small }); await many.goto(BASE + '/notebook'); await many.waitForTimeout(600); const redo = await many.locator('.dock .btn').boundingBox(), foot = await many.locator('nav.nav').boundingBox();
    check('the notebook keeps its start button in view above the bar', redo.y + redo.height <= foot.y && redo.y > 0, Math.round(redo.y)); await many.screenshot({ path: shots + 'moment-notebook.png' });
  },
  async 'a set walks the town'() {
    const page = await reviewer('walk', { 'structural/timber': 1, 'hydraulics/dams-hydrology': 2, 'structural/analysis': 1, 'hydraulics/hydrodynamics': 1 }); await page.home();
    await page.waitForFunction(() => document.querySelector('.says q')?.textContent); const host = await page.innerText('.says .sub');
    await page.click('text=Start repeats'); await page.waitForURL('**/attempt/**'); const places = [], first = await page.innerText('.says .sub');
    for (let i = 0; i < 5; i++) { places.push(await page.innerText('.place b')); if (i === 4) break; await answer(page, true); await page.click('.next'); await page.waitForSelector('.townans', { state: 'detached' }); }
    check('one structure at a time, most due first', places.join() === 'Gravity dam,Gravity dam,Gravity dam,Steel bridge,Seaside inn', places.join()); check('the set starts with the resident from Today', host === first, host);
  },
  async 'the reply is on top, and the pad closes'() {
    const page = await reviewer('top', { 'structural/analysis': 6 }); await page.home(); await page.click('text=Start repeats'); await page.waitForURL('**/attempt/**');
    const onTop = () => page.evaluate(() => { const r = document.querySelector('.reply').getBoundingClientRect(); return r.top >= 0 && r.left >= 0 && r.right <= innerWidth && r.bottom < innerHeight / 2 && [[.05, .5], [.5, .1], [.5, .5], [.95, .9]].every(([x, y]) => document.elementFromPoint(r.left + r.width * x, r.top + r.height * y).closest('.reply')); });
    const ready = () => page.waitForSelector('.opts button:not(:disabled)'), next = async () => { await page.click('.next'); await page.waitForSelector('.after', { state: 'detached' }); await ready(); };
    const closes = [['the close button', () => page.click('.reply .ib')], ['Escape', () => page.keyboard.press('Escape')], ['a scroll', async () => { await page.mouse.move(150, 600); await page.mouse.wheel(0, 60); }]];
    for (const [i, [w, h]] of [[360, 740], [820, 1180], [1440, 900]].entries()) {
      await page.setViewportSize({ width: w, height: h }); await ready(); await answer(page, i !== 1); await page.waitForTimeout(1300);
      check(`${w}px: the reply is over everything`, await onTop()); check('and the resident shows once', !await page.locator('.says').isVisible()); await page.screenshot({ path: shots + `top-${w}.png` });
      const [name, close] = closes[i]; await close(); await page.waitForTimeout(200); check('and the resident asks beside the problem again', await page.locator('.says').isVisible()); check(`${name} closes it, and the result stays in the page`, await page.locator('.reply').count() === 0 && await page.isVisible('.after .fb'));
      if (i === 0) check('the focus is kept', await page.evaluate(() => document.activeElement.matches('.after'))); await next();
    }
    for (const [w, h] of [[1440, 900], [820, 1180]]) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300); check(`${w}px: the pad starts open`, await page.isVisible('.padc') && !await page.isVisible('.fab'));
      const c = await page.locator('.padc canvas').boundingBox(); await page.mouse.move(c.x + 40, c.y + 60); await page.mouse.down(); await page.mouse.move(c.x + 200, c.y + 60, { steps: 4 }); await page.mouse.up();
      await page.click('.padclose'); await page.waitForTimeout(200); const m = await page.evaluate(() => { const q = document.querySelector('.q').getBoundingClientRect(), s = document.querySelector('.solve').getBoundingClientRect(); return Math.abs((q.left + q.right) / 2 - (s.left + s.right) / 2); });
      check(`${w}px: closed, the problem is centered`, !await page.isVisible('.padc') && await page.isVisible('.fab') && m < 8, Math.round(m)); await page.screenshot({ path: shots + `shut-${w}.png` });
      await page.click('.fab'); await page.waitForTimeout(300); const ink = await page.locator('.padc canvas').evaluate((cv) => cv.getContext('2d').getImageData(Math.round(120 * devicePixelRatio), Math.round(60 * devicePixelRatio), 1, 1).data[3]); check(`${w}px: opened again, the working is still there`, ink > 100, ink);
      await page.click('.padclose'); await answer(page, true); await page.waitForTimeout(1300); const over = await page.evaluate(() => { const f = document.querySelector('.fab').getBoundingClientRect(), n = document.querySelector('.next').getBoundingClientRect(); return f.left < n.right && f.right > n.left && f.top < n.bottom && f.bottom > n.top; }); check(`${w}px: the pad button is beside Next problem, not on it`, !over); await page.screenshot({ path: shots + `shut-${w}-answered.png` });
      await next(); check(`${w}px: the pad stays closed on the next problem`, !await page.isVisible('.padc')); if (w === 1440) { await page.reload(); await ready(); await page.waitForTimeout(400); check('and after a reload', !await page.isVisible('.padc')); await page.click('.fab'); }
    }
    check('no page errors', page.errors.length === 0, page.errors.join('; '));
  },
  async 'dark mode'() {
    const page = await reviewer('dark', DUE, { colorScheme: 'dark' }, () => { new MutationObserver((_, o) => { if (document.body) { window.themeAtBody = document.documentElement.dataset.theme; o.disconnect(); } }).observe(document, { childList: true, subtree: true }); });
    const theme = () => page.evaluate(() => document.documentElement.dataset.theme), bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor), saved = () => page.evaluate(() => localStorage.getItem('theme'));
    const axe = async (name) => { await page.waitForTimeout(600); await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' }); const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['color-contrast'] })).violations.flatMap((x) => x.nodes.map((n) => n.target + ' ' + n.any[0]?.data?.contrastRatio))); check('dark, readable text: ' + name, v.length === 0, v.slice(0, 4).join('; ')); await page.screenshot({ path: shots + `dark-${name}.png` }); };
    await page.home(); check('follows a dark device, before the page is drawn', await page.evaluate(() => window.themeAtBody) === 'dark' && await bg() === 'rgb(15, 22, 20)' && await saved() === null, await bg());
    check('the browser bar matches', await page.getAttribute('meta[name=theme-color]', 'content') === '#17342b'); await axe('today');
    for (const u of ['subjects', 'notebook', 'library', 'write', 'write/problem', 'lesson/structural/analysis', 'setup']) { await page.goto(BASE + '/' + u); await axe(u.replaceAll('/', '-')); }
    await page.home(); await page.click('text=Start repeats'); await page.waitForURL('**/attempt/**'); await page.waitForSelector('.opts button:not(:disabled)'); await axe('problem');
    await page.click('.fab'); await page.waitForTimeout(450); const pad = await page.locator('.padc canvas').boundingBox(); await page.mouse.move(pad.x + 60, pad.y + 60); await page.mouse.down(); await page.mouse.move(pad.x + 200, pad.y + 60, { steps: 5 }); await page.mouse.up();
    const pen = () => page.locator('.padc canvas').evaluate((cv) => { const d = devicePixelRatio; return cv.getContext('2d').getImageData(Math.round(130 * d), Math.round(60 * d), 1, 1).data[0]; });
    const night = await pen(); await axe('pad'); await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(200); const day = await pen(); check('the working stays visible when the theme changes', night > 200 && day < 60 && await theme() === 'light', `${night} then ${day}`);
    await page.emulateMedia({ colorScheme: 'dark' }); await page.click('.padclose'); await page.waitForTimeout(400); await answer(page, false); await axe('miss'); await page.click('.next'); await page.waitForSelector('.townans', { state: 'detached' }); await answer(page, true); await axe('right');
    await page.home(); await page.click('button:has-text("Light mode")'); check('the button turns it light', await theme() === 'light' && await saved() === 'light');
    await page.reload(); await page.waitForSelector('.town canvas'); check('and the choice stays after a reload', await page.evaluate(() => window.themeAtBody) === 'light' && await page.isVisible('button:has-text("Dark mode")'));
    await page.click('button:has-text("Dark mode")'); check('back to the device setting forgets the choice', await theme() === 'dark' && await saved() === null);
    await page.setViewportSize({ width: 1280, height: 800 }); await page.waitForTimeout(300); check('on a laptop it is in the sidebar, once', await page.locator('button:has-text("Light mode"):visible').count() === 1); await axe('laptop');
    await page.context().clearCookies(); await page.goto(BASE + '/login'); await axe('login-laptop'); await page.setViewportSize({ width: 390, height: 844 }); await axe('login');
    check('no page errors', page.errors.length === 0, page.errors.join('; '));
  },
  async 'full screen'() {
    const page = await reviewer('full', DUE, { hasTouch: true }); await page.home();
    const box = () => page.locator('.townpic').boundingBox(), covers = async () => { const b = await box(), v = page.viewportSize(); return b.x === 0 && b.y === 0 && b.width === v.width && b.height === v.height; }, sharp = () => page.locator('.townpic canvas').evaluate((c) => c.width === c.clientWidth * Math.min(devicePixelRatio, 2) && c.height === c.clientHeight * Math.min(devicePixelRatio, 2));
    const card = await box(), wide = async () => { const all = await page.locator('.towntags button').evaluateAll((b) => b.map((x) => x.getBoundingClientRect().y)); return Math.max(...all) - Math.min(...all); }, small = await wide();
    for (const w of [320, 390]) { await page.setViewportSize({ width: w, height: 740 }); await page.waitForTimeout(200); const fits = await page.locator('.townctl').evaluate((e) => e.scrollWidth <= e.clientWidth && [...e.querySelectorAll('button')].every((b) => b.offsetHeight === 44)); check(`${w}px: the row of controls fits`, fits); }
    await page.click('[aria-label="Full screen"]'); await page.waitForTimeout(1500); check('the town covers the whole screen, drawn sharp', await covers() && await sharp()); check('and is bigger, not just more sea', await wide() > small * 1.5, `${Math.round(small)} to ${Math.round(await wide())}`);
    check('nothing sits on top of it', await page.evaluate(() => [[.5, .5], [.5, .97], [.05, .97]].every(([x, y]) => document.elementFromPoint(innerWidth * x, innerHeight * y).closest('.townpic')))); await page.screenshot({ path: shots + 'full-390.png' });
    const pins = await page.locator('.towntags button').evaluateAll((b) => b.every((x) => { const r = x.getBoundingClientRect(); return r.x >= 0 && r.y >= 40 && r.right <= innerWidth && r.bottom <= innerHeight; })); check('every structure can be reached', pins);
    let inside = true; for (let i = 0; i < 16; i++) { await page.keyboard.press('Tab'); inside &&= await page.evaluate(() => !!document.activeElement.closest('.townpic')); } for (let i = 0; i < 16; i++) { await page.keyboard.press('Shift+Tab'); inside &&= await page.evaluate(() => !!document.activeElement.closest('.townpic')); } check('Tab stays inside', inside);
    await page.addScriptTag({ path: 'node_modules/axe-core/axe.min.js' }); const axe = await page.evaluate(async () => (await window.axe.run('.townpic', { resultTypes: ['violations'] })).violations.map((v) => v.id)); check('axe finds nothing', axe.length === 0, axe.join());
    await page.click('.towntags button[aria-label^="School"]', { force: true }); await page.waitForSelector('.towninfo .t'); await page.waitForTimeout(300); await page.screenshot({ path: shots + 'full-info.png' }); await page.keyboard.press('Escape'); check('Escape closes the panel first', await page.locator('.towninfo .t').count() === 0 && await covers());
    await page.keyboard.press('Escape'); await page.waitForTimeout(900); const back = await box(); check('then leaves full screen', back.width === card.width && Math.abs(back.height - 333) < 2 && await sharp(), Math.round(back.height)); check('and the button keeps the focus or the town does', await page.evaluate(() => !!document.activeElement.closest('.townpic')));
    for (const [w, h] of [[740, 360], [820, 1180], [1440, 900]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300); await page.click('[aria-label="Full screen"]'); await page.waitForTimeout(1300); check(`${w}x${h}: covers the screen`, await covers() && await sharp()); await page.screenshot({ path: shots + `full-${w}.png` }); if (w === 1440) { const at = await place(page, 'School'); await page.mouse.move(700, 500); await page.mouse.wheel(0, -200); await page.waitForTimeout(700); check('the wheel zooms', await place(page, 'School') !== at); } await page.click('text=Exit'); await page.waitForTimeout(300); }
    await page.click('[aria-label="Full screen"]'); await page.click('.towntags button[aria-label^="Gravity dam"]'); await page.waitForURL('**/attempt/**'); check('a structure with repeats starts them from full screen', true);
    check('no page errors', page.errors.length === 0, page.errors.join('; '));
  },
  async 'zoom buttons'() {
    const page = await reviewer('zoom', DUE); await page.home(); await page.waitForTimeout(400);
    const gap = async () => { const at = async (n) => (await place(page, n)).match(/-?[\d.]+/g).map(Number); const [a, b] = [await at('School'), await at('Retaining wall')]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const near = await gap(); await page.click('button[aria-label="Zoom in"]'); await page.waitForTimeout(900); const far = await gap();
    await page.screenshot({ path: shots + 'town-zoom.png' });
    await page.click('button[aria-label="Zoom out"]'); await page.waitForTimeout(900); const back = await gap();
    check('zoom in and out buttons work', far > near * 1.2 && Math.abs(back - near) < 3, [near, far, back].map(Math.round).join(', '));
    const box = await page.locator('button[aria-label="Zoom in"]').boundingBox(); check('zoom buttons are 44px', box.width >= 44 && box.height >= 44);
  },
  async keyboard() {
    const page = await reviewer('keys', DUE); await page.home();
    await page.focus('.townpic'); const before = await place(page, 'Highway curve');
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700);
    check('arrow keys turn the town', await place(page, 'Highway curve') !== before);
    const names = [];
    for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); names.push(await page.evaluate(() => document.activeElement.getAttribute('aria-label'))); }
    check('Tab reaches all nine structures', new Set(names).size === 9 && names.every((n) => /due$/.test(n)));
    await page.focus('.towntags button[aria-label^="School"]'); await page.keyboard.press('Enter');
    check('Enter on a sound structure shows its name, accuracy and practice', /School.*Not started yet.*Practice /.test(await page.textContent('.towninfo')), await page.textContent('.towninfo'));
    await page.screenshot({ path: shots + 'town-info.png' });
    await page.keyboard.press('Escape'); check('Escape closes it', await page.locator('.towninfo:not(:empty)').count() === 0);
    await page.keyboard.press('Enter'); await page.click('.towninfo .btn'); await page.waitForURL('**/attempt/**'); await page.waitForSelector('.opts');
    check('practice starts from the structure', await page.locator('.opts button').count() > 0);
    await page.home(); await page.focus('.towntags button[aria-label^="Steel bridge"]'); await page.keyboard.press('Enter'); await page.waitForURL('**/attempt/**');
    check('Enter on a due structure starts its repeats', true);
  },
  async touch() {
    const page = await reviewer('touch', DUE, { hasTouch: true, isMobile: true, viewport: { width: 360, height: 640 } }); await page.home();
    const cdp = await page.context().newCDPSession(page), b = await page.locator('.townpic').boundingBox();
    const x = b.x + 150, y = b.y + b.height - 30, top = () => page.evaluate(() => document.querySelector('.scroll').scrollTop);
    const drag = async (from, to) => { // each is a list of fingers
      const at = (t) => from.map((p, i) => ({ x: p[0] + (to[i][0] - p[0]) * t, y: p[1] + (to[i][1] - p[1]) * t, id: i }));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
      for (let i = 1; i <= 10; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / 10) }); await page.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(700);
    };
    const start = await place(page, 'Highway curve');
    await drag([[x, y]], [[x + 90, y]]);
    const turned = await place(page, 'Highway curve');
    check('a sideways drag turns the town and does not scroll', turned !== start && await top() === 0);
    const spread = () => page.locator('.towntags button').evaluateAll((all) => { const r = all.map((e) => e.getBoundingClientRect().x); return Math.max(...r) - Math.min(...r); });
    const narrow = await place(page, 'Crossing');
    await drag([[x - 20, y - 60], [x + 20, y - 60]], [[x - 70, y - 60], [x + 70, y - 60]]);
    check('a pinch zooms the town', await place(page, 'Crossing') !== narrow, `tags now span ${Math.round(await spread())}px`);
    await page.screenshot({ path: shots + 'town-pinch.png' });
    await drag([[x, y]], [[x, y - 160]]);
    check('a vertical swipe over the town scrolls the page', await top() > 60, `${Math.round(await top())}px`);
    check('no structure was opened by a drag', page.url() === BASE + '/');
  },
  async 'reduced motion'() {
    const page = await reviewer('still', DUE, { reducedMotion: 'reduce' }); await page.home(); await page.waitForTimeout(500);
    check('reduced motion: nothing is drawn while idle', await page.frames30(1200) === 0);
    const before = await place(page, 'Gravity dam'); await page.click('text=2D plan'); await page.waitForTimeout(200);
    check('reduced motion: a change redraws at once, then stops', await place(page, 'Gravity dam') !== before && await page.frames30(600) === 0);
  },
  async 'no WebGL'() {
    const page = await reviewer('plain', DUE, {}, () => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (type, ...a) { return type === 'webgl2' ? null : get.call(this, type, ...a); }; });
    await page.goto(BASE + '/'); await page.waitForTimeout(1200);
    check('no WebGL 2: the plain card stays', await page.isVisible('.hero') && await page.locator('.town').count() === 0);
    await page.click('text=Start repeats'); await page.waitForURL('**/attempt/**'); await answer(page, true);
    check('no WebGL 2: repeats still start, and the outcome is told in words', /More of its lights are on|Every light is on/.test(await page.textContent('.townans')) && await page.locator('.townans .townpic').count() === 0);
  },
  async 'context lost and drawing limits'() {
    const page = await reviewer('limits', DUE); await page.home(); await page.waitForTimeout(1500);
    const idle = await page.frames30(2000);
    check('idle drawing is 30 frames a second or less', idle > 5 && idle <= 62, `${idle / 2} a second`);
    await page.setViewportSize({ width: 390, height: 500 });
    await page.evaluate(() => { const s = document.querySelector('.scroll'); s.scrollTop = s.scrollHeight; }); await page.waitForTimeout(300);
    const out = await page.locator('.townpic').evaluate((e) => e.getBoundingClientRect().bottom <= document.querySelector('.scroll').getBoundingClientRect().top);
    check('off screen: drawing stops', out && await page.frames30(800) === 0, out ? '' : 'the town was still on screen');
    await page.evaluate(() => { document.querySelector('.scroll').scrollTop = 0; }); await page.waitForTimeout(300);
    check('back on screen: drawing resumes', await page.frames30(500) > 0);
    // Headless Chrome never hides a tab, so report it hidden the way the browser would.
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(200);
    check('hidden tab: drawing stops', await page.frames30(800) === 0);
    await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(200);
    await page.evaluate(() => window.townGl.getExtension('WEBGL_lose_context').loseContext()); await page.waitForSelector('.hero');
    check('context lost: the plain card comes back', await page.locator('.town').count() === 0 && await page.isVisible('text=Start repeats'));
    await page.home(); await page.click('nav a:has-text("Notebook")'); await page.waitForURL('**/notebook**'); await page.waitForTimeout(300);
    check('leaving Today: drawing stops and the context is freed', await page.frames30(600) === 0 && await page.evaluate(() => window.townGl.isContextLost()));
    check('no page errors', page.errors.length === 0, page.errors.join('; '));
  },
  async 'hide and show'() {
    const page = await reviewer('hide', DUE); await page.home();
    await page.click('text=Hide the town'); await page.waitForSelector('text=Show the town');
    check('Hide the town brings back the plain card', await page.isVisible('.hero') && await page.locator('.town').count() === 0);
    const html = await (await page.context().request.get(BASE + '/')).text();
    check('the server already sends the plain card, so nothing flickers', html.includes('Show the town') && !/class="townwait"/.test(html));
    await page.screenshot({ path: shots + 'town-hidden.png' });
    await page.click('text=Show the town'); await page.waitForSelector('.town canvas'); check('Show the town brings it back', true);
    const fresh = await reviewer('fresh'); await fresh.home();
    check('a new reviewer sees every structure sound', (await fresh.labels()).every((l) => l.endsWith('nothing due')) && await fresh.isVisible('.townfoot >> text=No repeats due today'));
    check('and still one filled green control', await fresh.locator('.btn.pri:visible').count() === 1);
  },
};
// Five at a time: each part draws WebGL in software, and more than that can starve the server.
const queue = Object.entries(PARTS).filter(([name]) => !process.argv[2] || name.includes(process.argv[2])); // node tests/e2e/town.mjs keyboard
await Promise.all(Array.from({ length: 5 }, async () => {
  for (let next; (next = queue.shift());) await next[1]().catch((e) => check(next[0], false, String(e.message).split('\n')[0]));
}));
console.log(results.join('\n'));
await browser.close();
if (results.some((r) => r.startsWith('FAIL'))) process.exitCode = 1;
