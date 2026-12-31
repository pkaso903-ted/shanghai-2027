// E2E: cd tests && npm i && npx playwright install chromium && node e2e.mjs
// 실데이터 문서를 건드리지 않도록 항상 ?trip=test-<랜덤16자> 문서만 사용한다.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { session } from './session.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'tests/fixtures');
const PORT = 8800 + Math.floor(Math.random() * 100);
const BASE = `http://localhost:${PORT}/`;
const rand16 = () => Array.from({ length: 16 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
const testTrip = () => `test-${rand16()}`;
const results = [];
async function step(name, fn) {
  const t = Date.now();
  try { await fn(); results.push(['PASS', name, Date.now() - t]); console.log('PASS', name); }
  catch (e) { results.push(['FAIL', name, Date.now() - t, e.message]); console.log('FAIL', name, '\n  ', e.message.split('\n').slice(0, 14).join(' | ')); }
}

const server = spawn('python3', ['-c', `from http.server import *
ThreadingHTTPServer.request_queue_size = 128  # 기본 5라 여러 브라우저가 한꺼번에 열면 연결이 밀린다
ThreadingHTTPServer(('', ${PORT}), SimpleHTTPRequestHandler).serve_forever()`], { cwd: ROOT, stdio: 'ignore' });
// 서버가 실제로 응답할 때까지 대기
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch();
const storageState = await session(browser, BASE).catch(async e => { console.log(e.message); await browser.close(); server.kill(); process.exit(1); });

async function open(ctx, trip, hash = 'home', who = 'm1') {
  const p = await ctx.newPage();
  p.errors = [];
  p.on('pageerror', e => p.errors.push(e.message));
  await p.goto(`${BASE}?trip=${trip}#${hash}`);
  // 로컬 서버가 첫 요청을 늦게 주는 경우가 있어 한 번만 새로고침 재시도
  if (!(await p.locator('[data-act=pickMe]').first().waitFor({ timeout: 10000 }).then(() => true, () => false))) await p.reload();
  await p.click(`[data-act=pickMe][data-m=${who}]`);
  await p.waitForFunction(() => document.querySelector('#conn')?.textContent.includes('연결됨'), null, { timeout: 15000 }).catch(async e => { throw new Error('연결 안 됨: ' + await p.locator('#conn').innerText() + ' / ' + p.errors.join(';')); });
  return p;
}
const go = async (p, hash) => { await p.evaluate(h => (location.hash = h), hash); await p.waitForTimeout(200); };
const main = p => p.locator('#main').innerText();

// 보이는 글자 크기(배지·동그라미 13px, 그 밖 14px 이상)와 가로 넘침
const audit = (p, w) => p.evaluate(w => {
  const bad = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const t = walk.currentNode, el = t.parentElement;
    if (!t.data.trim() || el.closest('script, style, option, #conn.ok') || !el.getClientRects().length) continue;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    if (fs < (el.closest('.badge, .av') ? 13 : 14)) bad.push(`${fs}px "${t.data.trim().slice(0, 20)}"`);
  }
  for (const e of document.querySelectorAll('.leg-t, .leg-h, .leg-m, .leg-a')) if (e.scrollWidth > e.clientWidth + 1 || e.offsetHeight > 45) { bad.push('항공 줄 넘침 ' + e.innerText); break; }
  const sw = document.documentElement.scrollWidth;
  if (sw > w) bad.push(`가로 ${sw}px`);
  // body가 넘침을 가리지 않는지: 스스로 가로로 미는 상자 밖에서 화면을 벗어난 요소
  for (const e of document.querySelectorAll('#main *, #bar *, #top *, .sheet *')) {
    const r = e.getBoundingClientRect();
    if (r.width && (r.right > w + 1 || r.left < -1) && !e.closest('.chips, .rail, .slides, .tscroll, .map')) { bad.push(`넘침 ${e.tagName}.${e.className}`); break; }
  }
  // 누를 것은 48px 이상 (글 속 링크·지도 제외)
  for (const e of document.querySelectorAll('button, .btn, select, .menu-row, .tabbar a')) {
    const r = e.getBoundingClientRect();
    if (r.height && r.height < 47.5 && !e.closest('.map')) { bad.push(`높이 ${r.height} ${e.className} ${e.textContent.trim().slice(0, 12)}`); break; }
  }
  return bad;
}, w);
const json = n => JSON.parse(readFileSync(path.join(ROOT, `data/${n}.json`), 'utf8'));
const places = json('places'), flights = json('flights'), hotels = json('hotels').hotels, okHotels = hotels.filter(h => h.available3 !== false);
const shell = { viewport: { width: 375, height: 800 }, storageState };
const back = async p => { await p.click('[data-act=goBack]'); await p.waitForTimeout(400); };
const hash = p => p.evaluate(() => location.hash);
const seen = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 5000 });
const fixtures = (ctx, dir, names) => ctx.route('**/data/*.json*', route => {
  const name = new URL(route.request().url()).pathname.split('/').pop();
  return names.includes(name) ? route.fulfill({ body: readFileSync(path.join(FIX, dir, name)), contentType: 'application/json' }) : route.continue();
});

const solo = [
  ...[375, 320, 390, 430].map(w => [`(1) 실데이터 전 화면 ${w}px: 내용·글자 크기·가로 넘침·48px`, async () => {
    const ctx = await browser.newContext({ ...shell, viewport: { width: w, height: 800 } }), p = await open(ctx, testTrip());
    const n = sel => p.locator(sel).count();
    for (const [h, check] of Object.entries({
      home: async t => t.includes('1인 예상 경비') && /D[-+]\S/.test(t) && t.includes('3/20(토) ~ 3/23(화)') && await n('.step') === 4 && await n('.menus .menu-row') === 5 && (await p.locator('.menus .menu-row').last().innerText()).includes('홈 화면에 추가하는 법'),
      install: t => t.includes('아이폰 (사파리)') && t.includes('안드로이드 (크롬)'),
      date: t => t.includes('여행 날짜 확정') && t.includes('3/20(토)'),
      flight: async t => await n('.combo') === flights.combos.length && t.includes('416,000원'),
      'flight/c1': t => t.includes('1,248,000원') && t.includes('위탁수하물') && t.includes('장점') && t.includes('같은 요금'),
      'flights-all': async () => await n('.flt') === flights.options.B.out.length,
      hotel: async t => await n('.hcard') === okHotels.length && t.includes(`${okHotels.length}곳`) && t.includes('3인 객실 없는 곳 7곳'),
      [`hotel/${okHotels[0].id}`]: t => t.includes('한눈에') && t.includes('11/27 대비') && t.includes('직선거리'),
      'hotel-compare': async () => await n('.htable tbody tr') === okHotels.length,
      'hotel-areas': t => t.includes('장점') && t.includes('이 지역에 투표'),
      places: async t => await n('.pcard') === places.length && t.includes('지역별로 보기') && await n('.acard') === 12,
      'place-add': t => t.includes('이름 (필수)'),
      'area/bund': async () => await n('.pcard') > 0,
      [`place/${places[0].id}`]: t => t.includes('한눈에') && t.includes('가는 법'),
      'place/s14': async () => await n('.sched tr') >= 5,
      plan: t => t.includes('1일차') && t.includes('3/23 화'),
      money: t => t.includes('1인 합계'), check: t => t.includes('전체 진행률'), log: t => t.includes('되돌리기'), credits: t => t.includes('CC BY-SA'),
    })) {
      await go(p, h);
      assert.ok(await check(await main(p)), `${h} 화면 내용`);
      assert.deepEqual(await audit(p, w), [], h);
    }
    // 카드 글줄: 숙소·장소 4줄 이하(숙소 이름만 2줄까지)
    for (const [h, sel] of [['hotel', '.hcard .pic-b'], ['places', '.pcard .pic-b']]) {
      await go(p, h);
      const over = await p.locator(sel).evaluateAll(els => els.filter(e => e.children.length > 4 || [...e.children].slice(1).some(c => !c.matches('.pc-f') && c.offsetHeight > 40)).map(e => e.innerText));
      assert.deepEqual(over, [], h + ' 카드 줄 수');
    }
    assert.deepEqual(p.errors, []); await ctx.close();
  }]),

  ['(1b) 빈 데이터 / 깨진 JSON → "자료 준비 중"', async () => {
    const ctx = await browser.newContext(shell);
    await fixtures(ctx, 'empty', ['dateCompare', 'hotels', 'places', 'checklist', 'photo_credits', 'areas', 'details'].map(x => x + '.json'));
    await ctx.route('**/data/flights.json*', r => r.fulfill({ body: readFileSync(path.join(FIX, 'broken.json')), contentType: 'application/json' }));
    const p = await open(ctx, testTrip());
    for (const h of ['date', 'flight', 'flights-all', 'hotel', 'hotel-areas', 'hotel-compare', 'places', 'check', 'credits']) { await go(p, h); assert.ok((await main(p)).includes('자료 준비 중'), h); }
    for (const h of ['home', 'plan', 'money', 'flight/c1', 'hotel/x', 'place/x', 'area/x', 'nope', 'constructor']) { await go(p, h); assert.ok(!/오류|undefined|NaN/.test(await main(p)), h); }
    assert.deepEqual(p.errors, []); await ctx.close();
  }],

  ['(1c) 예시 areas/details + 깨진 항목, 사진 실패, 비교 3곳', async () => {
    const ctx = await browser.newContext(shell);
    await fixtures(ctx, 'sample', ['areas.json', 'details.json']);
    await ctx.route(/tripcdn\.com/, r => r.abort());
    const p = await open(ctx, testTrip()), ok = async h => assert.deepEqual(await audit(p, 375), [], h);
    await go(p, 'places'); assert.ok((await main(p)).includes('테스트 시내')); await ok('places');
    await go(p, 'area/t_city'); assert.equal(await p.locator('.pcard').count(), 2, '없는 place_id는 빠짐'); assert.equal(await p.locator('.sched tr').count(), 3); await ok('area');
    await go(p, 'area/t_trip'); assert.ok((await main(p)).includes('연결된 장소가 없습니다'));
    await go(p, 'place/f01');
    assert.equal(await p.locator('.sched tr').count(), 3, '하루 일정 시간표'); assert.ok(await p.locator('mark.wm').count() >= 3); assert.ok(await p.locator('.pdetail a[href^="#place/"]').count() >= 1); assert.equal(await p.locator('.pdetail a[href^="javascript"]').count(), 0); await ok('f01');
    for (const id of ['s01', 's02', 'm04']) { await go(p, 'place/' + id); assert.ok((await main(p)).includes('가는 법'), id); await ok(id); }
    await go(p, 'place/없는id'); assert.ok((await main(p)).includes('없는 장소'));
    await go(p, 'hotel'); await seen(p, () => !document.querySelector('.hcard').querySelector('img')); // 화면 밖 사진은 지연 로드라 첫 카드만 assert.ok(await p.locator('.hcard .ph-n').first().isVisible(), '실패하면 회색 바탕에 이름');
    for (const [i, h] of okHotels.slice(0, 4).entries()) {
      await go(p, 'hotel/' + h.id); await seen(p, () => !document.querySelector('.slider img'));
      await p.click('[data-sheet=hmore]'); await p.click('[data-act=hotelCmp]');
      if (i === 3) assert.ok((await p.locator('#toast').innerText()).includes('최대 3곳'));
    }
    await go(p, 'hotel-compare'); assert.equal(await p.locator('.hcmp thead td').count(), 3); assert.ok(await p.locator('.hcmp td.win').count() >= 2); await ok('compare');
    assert.deepEqual(p.errors, []); await ctx.close();
  }],

  ['(1d) 옛 자료 형식(새 필드 없음) 320px', async () => {
    const ctx = await browser.newContext({ ...shell, viewport: { width: 320, height: 800 } });
    await fixtures(ctx, 'old', ['dateCompare.json', 'flights.json', 'hotels.json']);
    const p = await open(ctx, testTrip());
    for (const [h, text] of [['home', 'D'], ['date', '3/19(금)'], ['flight', '전체 항공편에서'], ['flights-all', '시험항공'], ['hotel', '옛날 호텔'], ['hotel/h1', '한눈에'], ['hotel/h2', 'No Fields'], ['hotel-compare', '옛날 호텔'], ['hotel-areas', '와이탄'], ['plan', '3/19 금'], ['money', '1인 합계']]) {
      await go(p, h); const t = await main(p);
      assert.ok(t.includes(text) && !/오류|undefined|NaN|null/.test(t), h); assert.deepEqual(await audit(p, 320), [], h);
    }
    assert.deepEqual(p.errors, []); await ctx.close();
  }],

  ['(1e) 라우팅: 상세 진입·뒤로·스크롤 복원·필터 유지·직접 링크·연타·옛 주소', async () => {
    const ctx = await browser.newContext(shell), p = await open(ctx, testTrip(), 'home');
    await p.click('#nav a[href="#hotel"]'); await p.click('[data-act=hotelChk][data-f=cancel]');
    const card = p.locator('.hcard').nth(6); await card.scrollIntoViewIfNeeded(); const y = await p.evaluate(() => scrollY); assert.ok(y > 500);
    await card.locator('.stretch').click(); await p.waitForTimeout(200);
    assert.match(await hash(p), /^#hotel\//); assert.equal(await p.evaluate(() => scrollY), 0, '상세는 맨 위부터'); assert.ok(!(await p.locator('#nav').isVisible()) && await p.locator('#bar').isVisible());
    await back(p); assert.equal(await hash(p), '#hotel'); assert.ok(Math.abs(await p.evaluate(() => scrollY) - y) < 5, '스크롤 복원'); assert.ok(await p.locator('.chip.on[data-f=cancel]').count(), '필터 유지');
    // 지역 → 장소 → 뒤로 → 지역
    await go(p, 'places'); await p.locator('.acard').first().click(); await p.waitForTimeout(200); await p.locator('.pcard .stretch').first().click(); await p.waitForTimeout(200);
    await p.evaluate(() => { for (let i = 0; i < 5; i++) document.querySelector('[data-act=goBack]')?.click(); }); await p.waitForTimeout(400);
    assert.match(await hash(p), /^#area\//, '연타해도 한 단계만');
    await back(p); assert.equal(await hash(p), '#places');
    // 브라우저 뒤로 가기 연타
    for (const h of ['hotel', `hotel/${okHotels[0].id}`, 'flight', 'flight/c1']) await go(p, h);
    await p.evaluate(() => { history.back(); history.back(); history.back(); }); await p.waitForTimeout(500);
    const now = await hash(p); assert.ok((await p.locator('#top h1').innerText()) === (now.startsWith('#hotel/') ? '숙소 상세' : now === '#hotel' ? '숙소' : now === '#flight' ? '항공권' : '항공 조합'), '주소와 화면 일치 ' + now);
    // 직접 링크: 뒤로 = 목록, 새로고침 뒤에도 앱 안에 머묾
    for (const [h, list] of [[`hotel/${okHotels[1].id}`, '#hotel'], ['flight/c2', '#flight'], ['place/s01', '#places'], ['area/bund', '#places'], ['money', '#home']]) {
      const q = await ctx.newPage(); await q.goto(`${BASE}?trip=${testTrip()}#${h}`); await q.click('[data-act=pickMe][data-m=m1]');
      await back(q); assert.equal(await hash(q), list, h); assert.ok(await q.locator('#nav a.on').count()); await q.close();
    }
    for (const [h, title] of [['place', '여행지'], ['areas', '여행지'], ['compare', '표로 비교'], ['', '2027 상하이']]) { await go(p, h); assert.equal(await p.locator('#top h1').innerText(), title); }
    assert.deepEqual(p.errors, []); await ctx.close();
  }],

  ['(1f) 숙소 칩·정렬·표, 확정이 틀어진 숙소 해제', async () => {
    const ctx = await browser.newContext(shell), p = await open(ctx, testTrip(), 'hotel');
    const cards = () => p.locator('.hcard').count(), chk = f => p.click(`[data-act=hotelChk][data-f=${f}]`);
    for (const [f, test] of Object.entries({ pick: h => h.pick, value: h => h.good_for?.includes('가성비'), near: h => h.area === 'bund' || (h.access?.bund?.how === '도보' && h.access.bund.m <= 15), own: h => h.own_bed,
      bf: h => h.breakfast?.includes('포함') && !h.breakfast.includes('불포함'), cancel: h => h.free_cancel?.includes('무료 취소') })) {
      await chk(f); const n = okHotels.filter(test).length; assert.ok(n > 0); assert.equal(await cards(), n, f); assert.ok((await main(p)).includes(`${n}곳`)); await chk(f);
    }
    const pickOpt = async (sheet, v) => { await p.click(`[data-sheet=${sheet}]`); await p.click(`.opt[data-v="${v}"]`); };
    await pickOpt('harea', 'hongqiao'); assert.ok((await main(p)).includes('조건에 맞는 숙소가 없습니다')); await pickOpt('harea', 'all');
    await pickOpt('hsort', 'price');
    assert.ok((await p.locator('.hcard').first().innerText()).includes(Math.min(...okHotels.map(h => h.per_person_krw)).toLocaleString('ko-KR') + '원'));
    await go(p, 'hotel-compare'); const row = p.locator('.htable tbody tr').nth(6), id = await row.getAttribute('data-id'); await row.locator('td').nth(1).click(); await p.waitForTimeout(200); assert.equal(await hash(p), '#hotel/' + id);
    // 확정 → 목록 맨 위
    await p.click('[data-sheet=hmore]'); p.once('dialog', d => d.accept()); await p.click('.sheet [data-act=decideHotel]');
    await go(p, 'hotel'); await seen(p, id => document.querySelector('.hcard').dataset.hotel === id && document.querySelector('.hcard .badge').textContent === '확정', id);
    for (const bad of [hotels.find(h => h.available3 === false).id, 'zzz']) {
      await p.evaluate(id => window.__app.store.write([{ path: ['decided', 'hotel'], value: id }], null), bad);
      await go(p, 'home'); await p.locator('.step', { hasText: '다시 정하기' }).waitFor({ timeout: 5000 });
      await go(p, 'hotel'); p.once('dialog', d => d.accept()); await p.locator('.box.warn [data-act=decideHotel]').click();
      await seen(p, () => !window.__app.S.doc.decided?.hotel);
    }
    assert.deepEqual(p.errors, []); await ctx.close();
  }],

  ['(1m) 바깥 링크: 존재·href·새 탭, 눌러도 상세로 안 넘어감', async () => {
    const ctx = await browser.newContext(shell), p = await open(ctx, testTrip(), 'hotel'), noRoom = hotels.filter(h => h.available3 === false);
    await ctx.route(/trip\.com|google\.com|skyscanner\.co\.kr|flight\.naver\.com/, r => r.fulfill({ body: 'ok', contentType: 'text/html' })); // 실제 사이트는 열지 않는다
    const same = async (sel, want) => {
      const got = await p.locator(sel).evaluateAll(els => els.map(e => ({ t: e.textContent.trim(), u: e.getAttribute('href'), ok: e.target === '_blank' && e.relList.contains('noopener') && e.offsetHeight >= 48 })));
      const key = a => a.map(x => JSON.stringify(x)).sort();
      assert.ok(want.length); assert.deepEqual(key(got), key(want.map(([t, u]) => ({ t, u, ok: true }))), sel);
    };
    // 새 탭만 열리고 우리 화면은 그대로. 좌표로 눌러 카드 전체 링크에 가리지 않는지도 본다
    const tap = async (loc, url) => {
      const at = await hash(p); await loc.scrollIntoViewIfNeeded(); const b = await loc.boundingBox();
      const [q] = await Promise.all([ctx.waitForEvent('page', { timeout: 5000 }), p.mouse.click(b.x + b.width / 2, b.y + b.height / 2)]);
      await q.waitForURL(url); await q.close(); await p.waitForTimeout(200); assert.equal(await hash(p), at, '상세로 안 넘어감');
    };
    await same('.hcard > a.btn', okHotels.map(h => ['트립닷컴에서 보기', h.url]));
    const card = p.locator('.hcard').nth(2), id = await card.getAttribute('data-hotel'), h = hotels.find(x => x.id === id);
    await tap(card.locator('a.btn'), h.url);
    await card.locator('.pic-b p').last().click({ force: true }); await p.waitForTimeout(200); assert.equal(await hash(p), '#hotel/' + id, '카드 본문은 상세로');
    await same('#bar a.btn', [['트립닷컴에서 자세히 보기', h.url]]); await same('#main a[href*="google.com/maps"]', [['구글 지도에서 보기', h.map_url]]);
    assert.ok((await main(p)).includes('트립닷컴 3/20~23 · 성인 3명 · 객실 1개 조건으로 열립니다. 가격은 바뀔 수 있어요.'));
    await go(p, 'hotel'); await p.locator('[data-fold="h:none"] summary').click(); await same('.nr a.btn', noRoom.map(h => ['트립닷컴', h.url]));
    await tap(p.locator('.nr a.btn').first(), noRoom[0].url); assert.deepEqual(await audit(p, 375), []);
    await p.setViewportSize({ width: 320, height: 800 }); assert.deepEqual(await audit(p, 320), []); await p.setViewportSize(shell.viewport);
    await go(p, 'flight'); await same('.combo > a.btn', flights.combos.map(c => [c.links[0].t, c.links[0].u]));
    await tap(p.locator('.combo > a.btn').first(), u => u.href === new URL(flights.combos[0].links[0].u).href);
    await p.locator('.combo .combo-p').first().click({ force: true }); await p.waitForTimeout(200); assert.match(await hash(p), /^#flight\//, '카드 본문은 상세로');
    for (const c of flights.combos) { await go(p, 'flight/' + c.id); await same('#main a[target=_blank]', c.links.map(l => [l.t, l.u])); assert.ok((await main(p)).includes(flights.linkNote));
      assert.ok(await p.locator('#main a[href*="google.com/travel"]').count(), c.id + ' 구글 링크');
      for (const w of [320, 375]) { await p.setViewportSize({ width: w, height: 800 }); assert.deepEqual(await audit(p, w), [], `${c.id} ${w}px`); } }
    assert.deepEqual(p.errors, []); await ctx.close();
  }],

  ['(1n) 항공 구간 칸: 색 구분·라벨·항공사·대비, 칸을 눌러도 상세로', async () => {
    const ctx = await browser.newContext(shell), p = await open(ctx, testTrip(), 'flight');
    const read = sel => p.locator(sel).evaluateAll(els => {
      const rgb = c => c.match(/[\d.]+/g).slice(0, 3).map(Number), lum = c => rgb(c).map(v => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
      const bg = e => { for (; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c !== 'rgba(0, 0, 0, 0)') return c; } };
      return els.map(e => ({ t: e.innerText, bg: getComputedStyle(e).backgroundColor, bar: getComputedStyle(e).borderLeft, label: getComputedStyle(e.querySelector('.leg-t')).color,
        low: [...e.querySelectorAll('*')].filter(x => [...x.childNodes].some(n => n.nodeType === 3 && n.data.trim())).map(x => [x.textContent, ratio(getComputedStyle(x).color, bg(x))]).filter(x => x[1] < 4.5) }));
    });
    const check = (got, c) => {
      const fs = ['out', 'in'].map((d, i) => flights.options.B[d].find(f => f.id === [c.outId, c.inId][i]));
      assert.equal(got.length, 2);
      got.forEach((g, i) => { for (const x of [['가는 편 3/20 토', '오는 편 3/23 화'][i], fs[i].dep, fs[i].arr, fs[i].airline]) assert.ok(g.t.includes(x), `${c.id} ${x}`); assert.match(g.t, /\d시간/); assert.deepEqual(g.low, [], '대비 4.5:1'); assert.equal(g.bar, `4px solid ${g.label}`); });
      assert.notEqual(got[0].bg, got[1].bg); assert.notEqual(got[0].label, got[1].label);
    };
    const all = await read('.combo .leg');
    for (const [i, c] of flights.combos.entries()) check(all.slice(i * 2, i * 2 + 2), c);
    for (const part of ['.leg.out .leg-l', '.leg.in .leg-a']) {
      await go(p, 'flight'); const b = await p.locator('.combo ' + part).first().boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await p.waitForTimeout(200); assert.match(await hash(p), /^#flight\//, part);
    }
    for (const c of flights.combos) { await go(p, 'flight/' + c.id); check(await read('.card.leg'), c); }
    assert.equal(await p.locator('.pay').evaluate(e => getComputedStyle(e).backgroundColor), 'rgb(255, 255, 255)');
    assert.deepEqual(p.errors, []); await ctx.close();
  }],

  ['(1g) 직접 고른 항공 조합(왕복 요금·altOutIds) → 투표 → 확정 → 경비·일정 반영, 정산', async () => {
    const ctx = await browser.newContext(shell), p = await open(ctx, testTrip(), 'flights-all');
    await p.click('[data-id=B-out-ICN-0905]'); assert.ok((await p.locator('.seg .on').innerText()).includes('오는 편'), '반대쪽 탭으로');
    await p.click('[data-id=B-in-PVG-1120]'); assert.ok((await p.locator('#bar').innerText()).includes('416,000원'));
    await p.click('#bar [data-act=voteFlight]'); await go(p, 'flight'); await p.locator('h3', { hasText: '직접 고른 조합' }).waitFor({ timeout: 5000 });
    await p.locator('.combo').last().locator('.stretch').click(); await p.waitForTimeout(200); assert.ok((await main(p)).includes('1,248,000원') && (await p.locator('#bar').innerText()).includes('투표 취소'));
    await go(p, 'flight/c3'); await p.click('#bar [data-act=voteFlight]'); await seen(p, () => document.querySelector('#bar').innerText.includes('투표 취소'));
    await go(p, 'money'); await p.locator('td', { hasText: '355,700원' }).waitFor({ timeout: 5000 }); assert.ok((await main(p)).includes('최다 득표 조합'));
    await go(p, 'flight/c1'); p.once('dialog', d => d.accept()); await p.click('#bar [data-act=decideFlight]'); await p.locator('#bar .danger').waitFor({ timeout: 5000 });
    await go(p, 'flight'); assert.ok((await p.locator('.combo').first().innerText()).includes('확정'));
    await go(p, 'plan'); assert.ok((await p.locator('.tl').innerText()).includes('도착 푸둥공항')); await p.click('.day[data-d=d4]'); assert.ok(/11:20\s+출발 푸둥공항/.test(await p.locator('.tl').innerText()));
    await go(p, 'money'); await p.fill('[data-draft="ex:title"]', '저녁'); await p.fill('[data-draft="ex:amt"]', '90000'); await p.click('[data-submit=addExpense] [type=submit]');
    await seen(p, () => [...document.querySelectorAll('.card')].at(-1).innerText.includes('30,000원')); assert.deepEqual(await audit(p, 375), []);
    assert.deepEqual(p.errors, []); await ctx.close();
  }],

  ['(1h) 여행지 검색·분류·직접 추가·의견·체크, 일정 선택창(시간·메모·순서·이동)', async () => {
    const ctx = await browser.newContext(shell), p = await open(ctx, testTrip(), 'places');
    await p.click('[data-act=placeFind]'); await p.locator('#pq').pressSequentially('와이탄'); assert.ok(await p.locator('.pcard').count() < places.length && await p.locator('#pq').evaluate(e => e === document.activeElement));
    await p.click('[data-act=placeFind]'); assert.equal(await p.locator('.pcard').count(), places.length, '검색 닫으면 전체');
    await p.click('[data-act=placeCat][data-k=shopping]'); assert.equal(await p.locator('.pcard').count(), places.filter(x => x.cat === 'shopping' || x.tags?.includes('shopping')).length);
    await p.click('a[href="#place-add"]'); await p.fill('[data-draft="np:name"]', '<b>우리 가게</b>'); await p.click('[type=submit]');
    await p.locator('h2', { hasText: '우리 가게' }).waitFor({ timeout: 5000 }); await p.fill('.comments input', '좋다'); await p.click('.comments [type=submit]'); await p.locator('.comment', { hasText: '좋다' }).waitFor({ timeout: 5000 });
    for (const d of ['d1', 'd1']) { await p.click('#bar [data-sheet=addPlan]'); await p.click(`[data-act=addPlanDo][data-d=${d}]`); await p.waitForTimeout(700); }
    await back(p); assert.equal(await hash(p), '#places', '추가 폼으로 돌아가지 않음');
    await go(p, 'plan'); await seen(p, () => document.querySelectorAll('.blk').length === 2);
    const k = await p.locator('.blk').nth(1).getAttribute('data-k');
    await p.locator('.blk .tl-b').nth(1).click(); assert.deepEqual(await audit(p, 375), [], '선택창'); await p.fill('.sheet [type=time]', '18:30'); await p.fill('.sheet [data-draft^="pm:"]', '예약함'); await p.click('.sheet [type=submit]');
    await seen(p, k => { const t = document.querySelector(`.blk[data-k="${k}"]`).innerText; return t.includes('18:30') && t.includes('예약함'); }, k);
    await p.click(`.blk[data-k="${k}"] .tl-b`); await p.click('[data-act=planMove][data-dir="-1"]'); await seen(p, k => document.querySelector('.blk').dataset.k === k, k);
    await p.click('[data-act=planTo][data-d=d3]'); await seen(p, () => document.querySelectorAll('.blk').length === 1); await p.click('.day[data-d=d3]'); assert.equal(await p.locator('.blk').getAttribute('data-k'), k);
    await go(p, 'check'); await p.locator('[data-act=toggleCheck]').first().click(); await go(p, 'home'); await seen(p, () => /체크리스트\s*2%/.test(document.querySelector('.menus').innerText));
    assert.deepEqual(p.errors, []); await ctx.close();
  }],

  ['(1i) 검증 지적 회귀: 연결 실패 시 입력 보존, 찜 후 카드 자리, 중복 추가, 이동 시 메모, 포커스, 긴 이름', async () => {
    const off = await browser.newContext({ viewport: shell.viewport }); // 저장된 로그인 없이
    await off.route(/identitytoolkit/, r => r.abort());
    const q = await off.newPage(); await q.goto(`${BASE}?trip=${testTrip()}#money`); await q.click('[data-act=pickMe][data-m=m1]'); await seen(q, () => document.querySelector('#conn').textContent.includes('연결 실패'));
    await q.fill('[data-draft="ex:title"]', '저녁'); await q.fill('[data-draft="ex:amt"]', '1000'); await q.click('[data-submit=addExpense] [type=submit]');
    assert.ok((await q.locator('#toast').innerText()).includes('저장할 수 없습니다')); assert.equal(await q.inputValue('[data-draft="ex:title"]'), '저녁');
    await go(q, 'place/s01'); await q.click('#bar [data-sheet=addPlan]'); await q.click('[data-act=addPlanDo][data-d=d1]'); assert.ok(!(await q.locator('#toast').innerText()).includes('넣었습니다'));
    assert.deepEqual(q.errors ?? [], []); await off.close();

    const ctx = await browser.newContext(shell), p = await open(ctx, testTrip(), 'places');
    const h = p.locator('.pcard .hrt').nth(20), id = await h.getAttribute('data-id'); await h.click(); await seen(p, id => document.querySelector(`.hrt[data-id="${id}"] b`), id);
    assert.equal(await p.locator('.pcard .hrt').nth(20).getAttribute('data-id'), id, '찜해도 자리 유지'); assert.ok((await h.getAttribute('aria-label')).length > 5);
    await go(p, 'plan'); await p.click('[data-sheet=liked]'); await p.evaluate(() => { const b = document.querySelector('[data-act=planAddLiked]'); b.click(); b.click(); }); await seen(p, () => document.querySelectorAll('.blk').length === 1); await p.waitForTimeout(1000); assert.equal(await p.locator('.blk').count(), 1, '두 번 눌러도 하나');
    await p.click('[data-act=closeModal]'); await p.locator('.blk .tl-b').focus(); await p.keyboard.press('Enter'); assert.ok((await p.locator('.sheet').getAttribute('aria-label')).length > 1);
    await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => document.activeElement.className), 'tl-b', '닫으면 연 버튼으로 포커스');
    await p.click('.blk .tl-b'); await p.fill('.sheet [data-draft^="pm:"]', '저장 안 누름'); await p.click('[data-act=planTo][data-d=d2]'); await p.click('.day[data-d=d2]'); await seen(p, () => document.querySelector('.blk')?.innerText.includes('저장 안 누름'));
    await p.click('#who'); await p.fill('[data-draft="rn:m1"]', '가나다라마바사아자차카타'); await p.click('[data-submit=rename][data-m=m1] [type=submit]'); await p.click('[data-act=closeModal]'); await seen(p, () => document.querySelector('#who').textContent.includes('카타'));
    assert.deepEqual(await audit(p, 375), []); assert.equal(await p.locator('#who').evaluate(e => getComputedStyle(e).display), 'block');
    // 새로고침해도 보던 위치
    await go(p, 'hotel'); await p.evaluate(() => scrollTo(0, 2000)); await p.reload(); await p.locator('.hcard').first().waitFor(); await seen(p, () => Math.abs(scrollY - 2000) < 5);
    assert.deepEqual(p.errors, []); await ctx.close();
  }],

  ['(1j) 창이 열린 채 뒤로 가기 = 창만 닫힘, 버튼으로 닫으면 방문 기록이 남지 않음', async () => {
    const ctx = await browser.newContext(shell), p = await open(ctx, testTrip(), 'home');
    const bk = async () => { await p.evaluate(() => history.back()); await p.waitForTimeout(300); }, shut = () => p.locator('#modal').isHidden();
    await go(p, 'hotel'); await p.evaluate(() => scrollTo(0, 900)); await p.click('[data-sheet=hsort]'); await bk();
    assert.ok(await shut()); assert.equal(await hash(p), '#hotel'); assert.equal(await p.evaluate(() => scrollY), 900, '스크롤 그대로');
    await p.evaluate(() => history.forward()); await p.waitForTimeout(400); assert.ok(await shut() && !(await p.evaluate(() => history.state.m)), '앞으로 가도 빈 자리에 머물지 않음');
    // 여러 번 버튼·선택·바깥 누르기·Esc로 닫은 뒤, 뒤로 한 번이면 이전 화면
    await p.click('[data-sheet=hsort]'); await p.click('.sheet [data-act=closeModal]'); await p.waitForTimeout(150);
    await p.click('[data-sheet=hsort]'); await p.click('.opt[data-v=price]'); await p.waitForTimeout(150);
    await p.click('[data-sheet=harea]'); await p.mouse.click(180, 20); await p.waitForTimeout(150);
    await p.click('#who'); await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    assert.ok(await shut()); await bk(); assert.equal(await hash(p), '#home', '남은 기록 없음');
    // 사진 전체 보기
    await go(p, 'hotel'); await go(p, 'hotel/' + okHotels[0].id); await p.locator('.slide').first().click(); assert.ok(await p.locator('.sheet.gallery').isVisible());
    await bk(); assert.ok(await shut()); assert.match(await hash(p), /^#hotel\//); await back(p); assert.equal(await hash(p), '#hotel');
    // 닫자마자 다시 열기, 창 안 링크로 이동, 열린 채 새로고침
    await p.evaluate(() => { const o = () => document.querySelector('[data-sheet=hsort]').click(); o(); document.querySelector('.sheet [data-act=closeModal]').click(); o(); }); await p.waitForTimeout(300);
    assert.ok(!(await shut()), '다시 연 창 유지'); await bk(); assert.ok(await shut()); assert.equal(await hash(p), '#hotel');
    await go(p, 'hotel/' + okHotels[0].id); await p.click('[data-sheet=hmore]'); await p.click('.sheet a[href="#hotel-compare"]'); await p.waitForTimeout(200); assert.equal(await hash(p), '#hotel-compare'); assert.ok(await shut());
    await back(p); assert.match(await hash(p), /^#hotel\//); assert.ok(!(await p.evaluate(() => history.state.m))); await back(p); assert.equal(await hash(p), '#hotel');
    await p.click('[data-sheet=hsort]'); await p.reload(); await p.locator('.hcard').first().waitFor(); await p.waitForTimeout(300); assert.ok(await shut()); await bk(); assert.equal(await hash(p), '#home');
    assert.deepEqual(p.errors, []); await ctx.close();
  }],

  ['(1k) 일정 수정 창: 바뀐 내용이 있을 때만 닫기 확인', async () => {
    const ctx = await browser.newContext(shell), p = await open(ctx, testTrip(), 'place/s01'), asked = [];
    let answer = false; p.on('dialog', d => { asked.push(d.message()); return answer ? d.accept() : d.dismiss(); });
    await p.click('#bar [data-sheet=addPlan]'); await p.click('[data-act=addPlanDo][data-d=d1]'); await go(p, 'plan'); await p.locator('.blk').waitFor({ timeout: 5000 });
    const openBlk = () => p.click('.blk .tl-b'), memo = p.locator('.sheet [data-draft^="pm:"]'), close = () => p.click('.sheet [data-act=closeModal]'), isOpen = () => p.locator('.sheet').isVisible();
    await openBlk(); await close(); assert.equal(asked.length, 0, '안 바꿨으면 안 물음'); await p.waitForTimeout(150);
    await openBlk(); await memo.fill('메모'); await close(); assert.deepEqual(asked, ['저장하지 않고 닫을까요?']); assert.ok(await isOpen()); assert.equal(await memo.inputValue(), '메모', '취소하면 그대로');
    await p.evaluate(() => history.back()); await p.waitForTimeout(300); assert.equal(asked.length, 2, '뒤로 가기도 확인'); assert.ok(await isOpen()); assert.equal(await memo.inputValue(), '메모'); assert.equal(await hash(p), '#plan');
    await p.click('.sheet a'); assert.equal(asked.length, 3, '장소 상세 링크도 확인'); assert.ok(await isOpen());
    await memo.fill(''); await close(); assert.equal(asked.length, 3, '원래대로 돌리면 안 물음'); await p.waitForTimeout(150);
    await openBlk(); await memo.fill('버림'); answer = true; await p.evaluate(() => history.back()); await p.waitForTimeout(300); assert.ok(!(await isOpen())); assert.equal(await hash(p), '#plan');
    await openBlk(); assert.equal(await memo.inputValue(), '', '버린 내용은 안 남음'); await memo.fill('저장'); const n = asked.length; await p.click('.sheet [type=submit]'); await seen(p, () => document.querySelector('.blk').innerText.includes('저장')); assert.equal(asked.length, n, '저장은 안 물음');
    assert.deepEqual(p.errors, []); await ctx.close();
  }],

  ['(1l) 홈 화면 앱: manifest·아이콘, 안전 영역, 링크 복사, 안내 줄 숨김', async () => {
    const m = await (await fetch(BASE + 'manifest.webmanifest')).json(), html = await (await fetch(BASE)).text();
    assert.deepEqual([m.name, m.short_name, m.start_url, m.scope, m.display], ['2027 상하이 3박4일', '상하이 여행', './', './', 'standalone']);
    const size = async src => { const b = Buffer.from(await (await fetch(BASE + src)).arrayBuffer()); assert.equal(b.toString('latin1', 1, 4), 'PNG', src); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };
    for (const i of m.icons) assert.equal(await size(i.src), i.sizes, i.src);
    assert.deepEqual(m.icons.map(i => i.sizes + (i.purpose || '')), ['192x192', '512x512', '192x192maskable', '512x512maskable']);
    assert.equal(await size(html.match(/rel="apple-touch-icon"[^>]*href="([^"]+)/)[1]), '180x180');
    for (const x of ['web-app-capable', 'web-app-status-bar-style', 'web-app-title']) assert.ok(html.includes('apple-mobile-' + x), x);
    for (const mode of ['ios', 'android']) {
      const ctx = await browser.newContext({ ...shell, permissions: ['clipboard-read', 'clipboard-write'] });
      await ctx.addInitScript(mode => {
        if (mode === 'ios') Object.defineProperty(navigator, 'standalone', { value: true });
        else { const mm = window.matchMedia.bind(window); window.matchMedia = q => (q.includes('display-mode: standalone') ? { matches: true } : mm(q)); }
      }, mode);
      const trip = testTrip(), p = await open(ctx, trip);
      assert.equal(await p.locator('.menus .menu-row').count(), 4); assert.ok(!(await main(p)).includes('홈 화면에 추가'), mode);
      await (await ctx.newCDPSession(p)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34 } });
      await p.waitForFunction(() => document.querySelector('#top').offsetHeight === 103);
      assert.ok(await p.evaluate(() => document.querySelector('#top h1').getBoundingClientRect().top >= 47), '제목이 상태 표시줄 아래');
      await go(p, 'plan'); await p.click('[data-act=share]'); await seen(p, () => document.querySelector('#toast').textContent.includes('복사'));
      assert.equal(await p.evaluate(() => navigator.clipboard.readText()), `${BASE}?trip=${trip}`);
      await p.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('막힘')); }); await p.click('[data-act=share]');
      assert.equal(await p.locator('#shareInput').inputValue(), `${BASE}?trip=${trip}`, '복사가 막히면 주소를 보여 줌');
      assert.deepEqual(p.errors, []); await ctx.close();
    }
  }],
];

async function sync() {
  const trip = testTrip(), A = await browser.newContext(shell), B = await browser.newContext(shell);
  const pa = await open(A, trip, 'flight', 'm1'), pb = await open(B, trip, 'flight', 'm2');
  const blks = d => `.tl[data-drop=${d}] .blk`;
  const onDay = async (p, d) => { await go(p, 'plan'); await p.click(`.day[data-d=${d}]`); };
  const count = async (p, d, n) => { await onDay(p, d); await seen(p, ([s, n]) => document.querySelectorAll(s).length === n, [blks(d), n]); };
  const addSheet = async (p, id) => { await go(p, 'place/' + id); await p.click('#bar [data-sheet=addPlan]'); };
  const put = (p, d) => p.click(`[data-act=addPlanDo][data-d=${d}]`);
  const id = i => places[i].id;

  await step('(2a) 투표 동기화 5초 이내', async () => {
    await go(pa, 'flight/c2'); await pa.click('#bar [data-act=voteFlight]');
    await seen(pb, () => document.querySelectorAll('.combo')[1].querySelector('.avs')?.getAttribute('aria-label') === '민희');
  });
  await step('(2b) 동시 투표 - 서로 덮어쓰지 않음', async () => {
    for (const p of [pa, pb]) await go(p, 'flight/c1');
    await Promise.all([pa, pb].map(p => p.click('#bar [data-act=voteFlight]')));
    for (const p of [pa, pb]) await seen(p, () => document.querySelector('#main').innerText.includes('민희, 친구1'));
  });
  await step('(2c) 찜 동기화 + 상대 화면의 스크롤 유지', async () => {
    for (const p of [pa, pb]) await go(p, 'hotel');
    await pb.evaluate(() => scrollTo(0, 900));
    await pa.locator('.hcard [data-act=voteHotel]').first().click();
    await seen(pb, () => document.querySelector('.hcard .hrt b')?.textContent === '1');
    assert.equal(await pb.evaluate(() => scrollY), 900);
  });
  await step('(2d) 서로 다른 날 동시 추가', async () => {
    await addSheet(pa, id(0)); await addSheet(pb, id(1));
    await Promise.all([put(pa, 'd1'), put(pb, 'd2')]);
    for (const p of [pa, pb]) { await count(p, 'd1', 1); await count(p, 'd2', 1); }
  });
  await step('(2e) 이름 변경이 상대 화면에 반영', async () => {
    await go(pa, 'check'); await pb.click('#who');
    await pb.fill('[data-draft="rn:m2"]', '테스트이름'); await pb.click('[data-submit=rename][data-m=m2] button[type=submit]');
    await seen(pa, () => document.querySelector('#main').innerText.includes('테스트이름'));
    await pb.click('[data-act=closeModal]');
  });
  await step('(2f) 삭제 + 변경 기록에서 되돌리기, 열어 둔 선택창은 안내로 바뀜', async () => {
    await count(pa, 'd1', 1); await count(pb, 'd1', 1);
    await pb.click(blks('d1') + ' .tl-b'); await pa.click(blks('d1') + ' .tl-b');
    pa.once('dialog', d => d.accept()); await pa.click('[data-act=planDel]');
    await seen(pb, () => document.querySelector('.sheet')?.innerText.includes('다른 사람이')); await pb.click('[data-act=closeModal]');
    await go(pa, 'log'); await pa.locator('.log-item', { hasText: '삭제' }).first().waitFor({ timeout: 5000 });
    pa.once('dialog', d => d.accept()); await pa.locator('[data-act=revert]').first().click();
    await count(pb, 'd1', 1);
  });
  await step('(2g) 같은 날 동시 추가 - 둘 다 남음', async () => {
    await addSheet(pa, id(2)); await addSheet(pb, id(3));
    await Promise.all([put(pa, 'd3'), put(pb, 'd3')]);
    for (const p of [pa, pb]) await count(p, 'd3', 2);
  });
  await step('(2h) 다른 날로 이동 + 상대가 그 날에 추가 - 소실 없음', async () => {
    await pa.locator(blks('d3') + ' .tl-b').first().click(); await addSheet(pb, id(5));
    await Promise.all([pa.click('[data-act=planTo][data-d=d4]'), put(pb, 'd4')]);
    for (const p of [pa, pb]) { await count(p, 'd4', 2); await count(p, 'd3', 1); }
  });
  await step('(2i) 오프라인 추가 후 재연결 - 상대 추가와 둘 다 남음', async () => {
    await addSheet(pa, id(6)); await addSheet(pb, id(7));
    await A.setOffline(true); await pa.waitForFunction(() => document.querySelector('#conn').textContent.includes('오프라인'), null, { timeout: 15000 });
    await put(pa, 'd1'); await put(pb, 'd1'); await pb.waitForTimeout(1500);
    await A.setOffline(false);
    for (const p of [pa, pb]) { await onDay(p, 'd1'); await p.waitForFunction(s => document.querySelectorAll(s).length === 3, blks('d1'), { timeout: 20000 }); }
  });
  await step('(2j) 두 화면 스크립트 오류 없음', async () => { for (const p of [pa, pb]) assert.deepEqual(p.errors, []); });
  await A.close(); await B.close();
}

// node e2e.mjs [이름 일부]: 서로 독립된 시나리오는 3개씩 동시에
try {
  const want = process.argv[2], jobs = solo.filter(([n]) => !want || n.includes(want)).map(([n, fn]) => () => step(n, fn));
  if (!want || want.startsWith('(2')) jobs.unshift(() => step('(2) 두 브라우저 준비·진행', sync));
  await Promise.all([0, 1, 2].map(async () => { for (let j; (j = jobs.shift());) await j(); }));
} finally {
  await browser.close();
  server.kill();
}
console.log('\n결과:', results.filter(r => r[0] === 'PASS').length, '/', results.length, 'PASS');
process.exit(results.every(r => r[0] === 'PASS') ? 0 : 1);
