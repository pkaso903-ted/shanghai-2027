// 375px 화면 캡처 → tests/shots/ (gitignore). 실문서 대신 ?trip=test-<랜덤> 문서만 쓴다: node shots.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { session } from './session.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'shots'), PORT = 8950, BASE = `http://localhost:${PORT}/`;
mkdirSync(OUT, { recursive: true });
const server = spawn('python3', ['-c', `from http.server import *
ThreadingHTTPServer.request_queue_size = 128  # 기본 5라 여러 브라우저가 한꺼번에 열면 연결이 밀린다
ThreadingHTTPServer(('', ${PORT}), SimpleHTTPRequestHandler).serve_forever()`], { cwd: path.join(HERE, '..'), stdio: 'ignore' });
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, storageState: await session(browser, BASE) });
  ctx.on('weberror', e => { console.log('pageerror', e.error().message); process.exitCode = 1; });
  const url = `${BASE}?trip=test-${Array.from({ length: 16 }, () => 'abcdefghij0123456789'[Math.floor(Math.random() * 20)]).join('')}`;
  const p = await ctx.newPage();
  await p.goto(url);
  await p.click('[data-act=pickMe][data-m=m1]');
  await p.waitForFunction(() => document.querySelector('#conn').textContent.includes('연결됨'), null, { timeout: 20000 });
  // 화면이 비어 보이지 않게 테스트 문서에 투표·찜·일정을 넣는다
  const hotel = await p.evaluate(async () => {
    const { store, S } = window.__app, hs = S.data.hotels.hotels.filter(h => h.pick), c = S.data.flights.combos[0], key = `B|${c.outId}|${c.inId}`;
    await store.write([
      { path: ['votes', 'flight'], value: { m1: key, m2: key } },
      { path: ['votes', 'hotel'], value: { m1: [hs[0].id, hs[3].id], m2: [hs[0].id] } },
      { path: ['likes'], value: { s01: { m1: true, m2: true, m3: true }, f01: { m1: true }, s04: { m2: true } } },
      { path: ['decided', 'flight'], value: key },
      { path: ['plan', 'd1'], value: [{ k: 'a', pid: 'f01', time: '12:00', memo: '줄 길면 옆집', by: 'm1' }, { k: 'b', pid: 's01', time: '18:30', memo: '', by: 'm2' }, { k: 'c', pid: 's04', time: '', memo: '', by: 'm2' }] },
    ], { by: 'm1', byName: '민희', action: 'vote', target: 'votes.flight.m1', before: null, after: key, text: '민희가 항공 조합 투표' });
    return hs[0].id;
  });
  const jobs = [['01-home', 'home'], ['02-flight', 'flight'], ['03-flight-detail', 'flight/c1'], ['04-hotel', 'hotel'], ['05-hotel-detail', 'hotel/' + hotel], ['06-places', 'places'], ['07-place-detail', 'place/s01'], ['08-plan', 'plan'],
    ['09-flights-all', 'flights-all'], ['10-hotel-compare', 'hotel-compare'], ['11-hotel-areas', 'hotel-areas'], ['12-area', 'area/bund'], ['13-money', 'money'], ['14-check', 'check'], ['15-log', 'log'], ['16-date', 'date'], ['17-place-add', 'place-add'], ['20-install', 'install'],
    ['18-plan-sheet', 'plan', '.blk .tl-b'], ['19-hotel-sort', 'hotel', '[data-sheet=hsort]']];
  await Promise.all([0, 1, 2, 3].map(async () => {
    const page = await ctx.newPage();
    await page.goto(url);
    await page.waitForFunction(() => window.__app?.S.doc.decided?.flight && window.__app.S.dataReady, null, { timeout: 20000 });
    for (let j; (j = jobs.shift());) {
      const [name, hash, tap] = j;
      await page.evaluate(h => (location.hash = h), hash);
      if (tap) await page.locator(tap).first().click();
      // Firestore 연결이 늘 열려 있어 networkidle은 못 쓴다: 화면 안 사진이 다 뜨면 찍는다
      await page.waitForFunction(() => [...document.images].every(i => { const r = i.getBoundingClientRect(); return r.top > innerHeight || r.bottom < 0 || r.left >= innerWidth || (i.complete && i.naturalWidth); }), null, { timeout: 6000 }).catch(() => console.log('사진 일부 미표시:', name));
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, name + '.png') });
    }
  }));
} finally { await browser.close(); server.kill(); }
console.log('저장:', OUT);
