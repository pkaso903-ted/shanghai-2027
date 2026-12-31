// E2E: cd tests && npm i && npx playwright install chromium && node e2e.mjs
// 실데이터 문서를 건드리지 않도록 항상 ?trip=test-<랜덤16자> 문서만 사용한다.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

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
  catch (e) { results.push(['FAIL', name, Date.now() - t, e.message]); console.log('FAIL', name, '\n  ', e.message.split('\n')[0]); }
}

const server = spawn('python3', ['-m', 'http.server', String(PORT)], { cwd: ROOT, stdio: 'ignore' });
// 서버가 실제로 응답할 때까지 대기
for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE)).ok) break; } catch {} await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch();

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

try {
  const trip = testTrip();
  console.log('trip =', trip);

  await step('(1) 실데이터 로드·렌더 (375px, 가로 스크롤 없음)', async () => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
    const p = await open(ctx, trip);
    const places = JSON.parse(readFileSync(path.join(ROOT, 'data/places.json'), 'utf8'));
    const flights = JSON.parse(readFileSync(path.join(ROOT, 'data/flights.json'), 'utf8'));
    const hotels = JSON.parse(readFileSync(path.join(ROOT, 'data/hotels.json'), 'utf8'));
    for (const [h, check] of Object.entries({
      home: t => t.includes('1인 예상 경비') && /D[-+]\S/.test(t) && t.includes('3/20(토)~3/23(화)'),
      date: async t => t.includes('여행 날짜 확정') && t.includes('3/20(토)') && !(await p.locator('[data-act=voteDate], [data-act=decideDate]').count()),
      flight: async t => (await p.locator('.combo').count()) === flights.combos.length && t.includes('416,000원') && (await p.locator('.flt').count()) > 0 && !(await p.locator('.flt').first().isVisible()),
      hotel: async () => (await p.locator('[data-act=voteHotel]').count()) === hotels.hotels.filter(h => h.available3 !== false).length,
      place: t => t.includes(`전체 ${places.length}`),
      areas: t => t.includes('시내') && t.includes('근교'),
      'area/bund': async () => (await p.locator('.pcard').count()) > 0,
      [`place/${places[0].id}`]: t => t.includes('한눈에') && t.includes('가는 법'),
      'place/s14': async () => (await p.locator('.sched tr').count()) >= 5,
      plan: t => t.includes('1일차 3/20(토)') && t.includes('4일차 3/23(화)') && !t.includes('미확정'),
      money: t => t.includes('1인 합계'),
      check: t => t.includes('전체 진행률'),
      log: t => t.includes('변경 기록'),
      credits: t => t.includes('CC BY-SA'),
    })) {
      await go(p, h);
      const ok = await check(await main(p));
      assert.ok(ok, `${h} 화면 내용 확인 실패`);
      const sw = await p.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(sw <= 375, `${h} 가로 스크롤 ${sw}px`);
    }
    assert.ok(flights.options.B.out.length > 0);
    assert.deepEqual(p.errors, []);
    await ctx.close();
  });

  await step('(1b) 빈 데이터 / 깨진 JSON → "자료 준비 중"', async () => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
    await ctx.route('**/data/*.json*', route => {
      const name = new URL(route.request().url()).pathname.split('/').pop();
      if (name === 'version.json') return route.fulfill({ body: '{"v":"t"}', contentType: 'application/json' });
      if (name === 'flights.json') return route.fulfill({ body: readFileSync(path.join(FIX, 'broken.json')), contentType: 'application/json' });
      return route.fulfill({ body: readFileSync(path.join(FIX, 'empty', name)), contentType: 'application/json' });
    });
    const p = await open(ctx, testTrip());
    for (const h of ['date', 'flight', 'hotel', 'place', 'areas', 'check', 'credits']) {
      await go(p, h);
      assert.ok((await main(p)).includes('자료 준비 중'), `${h}에 "자료 준비 중" 없음`);
    }
    for (const h of ['home', 'plan', 'money']) { await go(p, h); assert.ok(!(await main(p)).includes('오류'), h); }
    assert.deepEqual(p.errors, []);
    await ctx.close();
  });

  await step('(1c) 예시 areas/details + 깨진 항목, 숙소 사진 실패, 비교 3곳 (375px)', async () => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
    await ctx.route('**/data/*.json*', route => {
      const name = new URL(route.request().url()).pathname.split('/').pop();
      if (name === 'areas.json' || name === 'details.json') return route.fulfill({ body: readFileSync(path.join(FIX, 'sample', name)), contentType: 'application/json' });
      return route.continue();
    });
    await ctx.route(/tripcdn\.com/, r => r.abort());
    const p = await open(ctx, testTrip());
    const sw = async h => assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 375, `${h} 가로 넘침`);
    await go(p, 'areas'); assert.ok((await main(p)).includes('테스트 시내')); await sw('areas');
    await go(p, 'area/t_city'); await p.waitForTimeout(300);
    assert.equal(await p.locator('.pcard').count(), 2, '없는 place_id는 빠져야 함'); assert.equal(await p.locator('.sched tr').count(), 3); await sw('area');
    await go(p, 'area/t_trip'); assert.ok((await main(p)).includes('연결된 장소가 없습니다')); await sw('area2');
    await go(p, 'place/f01'); await p.waitForTimeout(300);
    assert.equal(await p.locator('.sched tr').count(), 3, '하루 일정 시간표');
    assert.ok(await p.locator('mark.wm').count() >= 3, '주의 문구 강조');
    assert.ok(await p.locator('.pdetail a[href^="#place/"]').count() >= 1, '같이 묶기 링크');
    assert.equal(await p.locator('.pdetail a[href^="javascript"]').count(), 0);
    await sw('place/f01');
    for (const id of ['s01', 's02', 'm04']) { await go(p, 'place/' + id); assert.ok((await main(p)).includes('가는 법'), id); await sw(id); }
    await go(p, 'place/없는id'); assert.ok((await main(p)).includes('없는 장소'));
    await go(p, 'hotel');
    await p.locator('.hs').first().click();
    await p.waitForFunction(() => !document.querySelector('.slider, .hs-l img'), null, { timeout: 8000 }).catch(async () => {
      // 지연 로드: 화면 밖 썸네일은 아직 요청 전이라 첫 카드만 본다
      assert.equal(await p.locator('.hcard').first().locator('.slider, .hs-l img').count(), 0, '사진 실패 시 숨김');
    });
    for (let i = 1; i < 4; i++) await p.locator('.hs').nth(i).click();
    for (let i = 0; i < 4; i++) await p.locator('[data-act=hotelCmp]').nth(i).click();
    assert.equal(await p.locator('.fab').innerText(), '비교 (3)', '최대 3곳');
    await go(p, 'compare'); await p.waitForTimeout(300);
    assert.equal(await p.locator('.hcmp thead td').count(), 3); assert.ok(await p.locator('.hcmp td.win').count() >= 2); await sw('compare');
    assert.deepEqual(p.errors, []);
    await ctx.close();
  });

  await step('(1d) 옛 자료 형식(새 필드 없음)에서도 표시 (320px)', async () => {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 800 } });
    await ctx.route('**/data/*.json*', route => {
      const name = new URL(route.request().url()).pathname.split('/').pop();
      if (['dateCompare.json', 'flights.json', 'hotels.json'].includes(name)) return route.fulfill({ body: readFileSync(path.join(FIX, 'old', name)), contentType: 'application/json' });
      return route.continue();
    });
    const p = await open(ctx, testTrip());
    for (const [h, text] of [['home', 'D'], ['date', '3/19(금)'], ['flight', '전체 항공편 보기'], ['hotel', '옛날 호텔'], ['plan', '1일차 3/19(금)'], ['money', '1인 합계']]) {
      await go(p, h);
      const t = await main(p);
      assert.ok(t.includes(text) && !/오류|undefined|NaN|null/.test(t), h);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth) <= 320, `${h} 가로 넘침`);
    }
    await go(p, 'hotel');
    for (const i of [0, 1]) await p.locator('.hs').nth(i).click();
    assert.ok(!/undefined|NaN|null/.test(await main(p)));
    assert.deepEqual(p.errors, []);
    await ctx.close();
  });

  await step('(1e) 숙소 필터·비교표·3인 객실 없는 곳, 조합 투표 → 경비 반영', async () => {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 800 } });
    const p = await open(ctx, testTrip(), 'hotel');
    const all = JSON.parse(readFileSync(path.join(ROOT, 'data/hotels.json'), 'utf8')).hotels, ok = all.filter(h => h.available3);
    const cards = () => p.locator('.hcard').count(), chk = f => p.click(`[data-act=hotelChk][data-f=${f}]`);
    await chk('own'); assert.equal(await cards(), ok.filter(h => h.own_bed).length); await chk('own');
    await chk('cancel'); assert.equal(await cards(), ok.filter(h => h.free_cancel?.includes('무료 취소')).length); await chk('cancel');
    await chk('bf'); assert.equal(await cards(), ok.filter(h => h.breakfast?.includes('포함') && !h.breakfast.includes('불포함')).length); await chk('bf');
    await p.selectOption('[data-f=area]', 'hongqiao'); assert.equal(await cards(), 0); assert.ok((await main(p)).includes('조건에 맞는 숙소가 없습니다'));
    await p.selectOption('[data-f=area]', 'all');
    await p.locator('.hcard').first().waitFor();
    assert.ok((await main(p)).includes('11/27 대비'));
    // 접힌 카드 190px 이내: 그대로일 때와 셋 다 찜했을 때
    for (const voted of [false, true]) {
      const over = await p.evaluate(voted => {
        const { S } = window.__app, ids = S.data.hotels.hotels.map(h => h.id);
        if (voted) S.doc = { ...S.doc, votes: { hotel: { m1: ids, m2: ids, m3: ids } } };
        for (let i = 0; i < 2; i++) document.querySelector('[data-act=hotelChk]').click();
        return [...document.querySelectorAll('.hcard')].map(c => [c.dataset.hotel, c.offsetHeight]).filter(x => x[1] > 190);
      }, voted);
      assert.deepEqual(over, [], `카드 높이 초과 (찜 ${voted})`);
    }
    await p.reload(); await p.locator('.hcard').first().waitFor();
    await p.waitForFunction(() => document.querySelector('#conn').textContent.includes('연결됨'), null, { timeout: 15000 });
    const low = Math.min(...ok.map(h => h.per_person_krw));
    await p.selectOption('[data-f=sort]', 'price');
    assert.ok((await p.locator('.hcard').first().innerText()).includes(low.toLocaleString('ko-KR') + '원'));
    await p.locator('summary', { hasText: '비교표' }).click();
    assert.equal(await p.locator('.htable tbody tr').count(), ok.length);
    const row = p.locator('.htable tbody tr').nth(6), id = await row.getAttribute('data-id');
    await row.click();
    const box = await p.locator(`.hcard[data-hotel=${id}]`).boundingBox();
    assert.ok(box.y >= 0 && box.y < 400 && await p.locator(`.hcard[data-hotel=${id}] .hx`).isVisible(), '행 → 카드 이동·펼침');
    assert.equal(await p.evaluate(() => document.activeElement.className), 'hname', '포커스 유지');
    // 확정 후 3인 객실이 없어진 곳·자료에서 사라진 곳: 홈·숙소에 알리고 해제할 수 있어야 함
    for (const bad of [all.find(h => h.available3 === false).id, 'zzz']) {
      await p.evaluate(id => window.__app.store.write([{ path: ['decided', 'hotel'], value: id }], null), bad);
      await go(p, 'home'); await p.locator('.stat', { hasText: '다시 정하기' }).waitFor({ timeout: 5000 });
      await go(p, 'hotel'); p.once('dialog', d => d.accept());
      await p.locator('.box.warn [data-act=decideHotel]').click();
      await p.waitForFunction(() => !window.__app.S.doc.decided?.hotel, null, { timeout: 5000 });
    }
    await go(p, 'flight');
    // 같은 요금인 다른 가는 편(altOutIds)을 직접 골라도 왕복 요금
    await p.locator('summary', { hasText: '전체 항공편 보기' }).click();
    await p.click('[data-id=B-out-ICN-0905]'); await p.click('[data-id=B-in-PVG-1120]');
    assert.ok((await p.locator('.sticky-combo').innerText()).includes('416,000원'));
    await p.locator('.combo', { hasText: '355,700원' }).locator('[data-act=voteFlight]').click();
    await go(p, 'money'); await p.locator('td', { hasText: '355,700원' }).waitFor({ timeout: 5000 });
    assert.ok((await main(p)).includes('최다 득표 조합'));
    assert.deepEqual(p.errors, []);
    await ctx.close();
  });

  const A = await browser.newContext(), B = await browser.newContext();
  const pa = await open(A, trip, 'flight', 'm1'), pb = await open(B, trip, 'flight', 'm2');
  const seen = (p, fn, arg) => p.waitForFunction(fn, arg, { timeout: 5000 });

  await step('(2a) 투표 동기화 5초 이내', async () => {
    await pa.locator('.combo').nth(1).locator('[data-act=voteFlight]').click();
    await seen(pb, () => document.querySelectorAll('.combo')[1].innerText.includes('1표 (민희)'));
  });
  await step('(2b) 동시 투표 - 서로 덮어쓰지 않음', async () => {
    await Promise.all([pa, pb].map(p => p.locator('.combo').first().locator('[data-act=voteFlight]').click()));
    for (const p of [pa, pb]) await seen(p, () => document.querySelector('.combo').innerText.includes('2표'));
  });
  await step('(2c) 찜 동기화 5초 이내', async () => {
    await go(pa, 'place'); await go(pb, 'place');
    const id = await pa.locator('[data-act=like]').first().getAttribute('data-id');
    await pa.click(`[data-act=like][data-id="${id}"]`);
    await seen(pb, id => document.querySelector(`[data-act=like][data-id="${id}"]`)?.parentElement.innerText.includes('찜 1'), id);
  });
  await step('(2d) 일정 추가 동기화 + 서로 다른 날 동시 추가', async () => {
    const ids = await pa.locator('[data-act=addPlanPick]').evaluateAll(els => els.slice(0, 2).map(e => e.dataset.id));
    await pa.click(`[data-act=addPlanPick][data-id="${ids[0]}"]`); await pb.click(`[data-act=addPlanPick][data-id="${ids[1]}"]`);
    await Promise.all([pa.click('[data-act=addPlanDo][data-d=d1]'), pb.click('[data-act=addPlanDo][data-d=d2]')]);
    await go(pa, 'plan'); await go(pb, 'plan');
    for (const p of [pa, pb]) await seen(p, () => document.querySelectorAll('.blk[data-d=d1]').length === 1 && document.querySelectorAll('.blk[data-d=d2]').length === 1);
  });
  await step('(2e) 이름 변경이 상대 화면에 반영', async () => {
    await pb.click('#who');
    await pb.fill('[data-draft="rn:m2"]', '테스트이름');
    await pb.click('[data-submit=rename][data-m=m2] button[type=submit]');
    await seen(pa, () => document.querySelector('#main').innerText.includes('테스트이름'));
    await pb.click('[data-act=closeModal]');
  });
  await step('(2f) 변경 기록 + 일정 되돌리기', async () => {
    pa.once('dialog', d => d.accept());
    await pa.click('.blk[data-d=d1] [data-act=planDel]');
    await seen(pb, () => document.querySelectorAll('.blk[data-d=d1]').length === 0);
    await go(pa, 'log');
    pa.once('dialog', d => d.accept());
    await pa.locator('[data-act=revert]').first().click();
    await go(pa, 'plan');
    await seen(pb, () => document.querySelectorAll('.blk[data-d=d1]').length === 1);
  });
  await step('(2g) 같은 날 동시 추가 - 둘 다 남음 (검증 에이전트 지적 1)', async () => {
    await go(pa, 'place'); await go(pb, 'place');
    const ids = await pa.locator('[data-act=addPlanPick]').evaluateAll(els => els.slice(2, 4).map(e => e.dataset.id));
    await pa.click(`[data-act=addPlanPick][data-id="${ids[0]}"]`); await pb.click(`[data-act=addPlanPick][data-id="${ids[1]}"]`);
    await Promise.all([pa.click('[data-act=addPlanDo][data-d=d3]'), pb.click('[data-act=addPlanDo][data-d=d3]')]);
    await go(pa, 'plan'); await go(pb, 'plan');
    for (const p of [pa, pb]) await seen(p, () => document.querySelectorAll('.blk[data-d=d3]').length === 2);
  });
  await step('(2h) 다른 날로 이동 + 상대가 그 날에 추가 - 이동 블록 소실 없음 (지적 2)', async () => {
    const k = await pa.locator('.blk[data-d=d3]').first().getAttribute('data-k');
    await go(pb, 'place');
    const id = await pb.locator('[data-act=addPlanPick]').nth(5).getAttribute('data-id');
    await pb.click(`[data-act=addPlanPick][data-id="${id}"]`);
    await Promise.all([pa.selectOption(`.blk[data-k="${k}"] select`, 'd4'), pb.click('[data-act=addPlanDo][data-d=d4]')]);
    await go(pb, 'plan');
    for (const p of [pa, pb]) await seen(p, k => document.querySelectorAll('.blk[data-d=d4]').length === 2 && document.querySelectorAll('.blk[data-d=d3]').length === 1 && document.querySelectorAll(`.blk[data-k="${k}"]`).length === 1, k);
  });
  await step('(2i) 오프라인 추가 후 재연결 - 상대 온라인 추가와 둘 다 남음 (지적 3)', async () => {
    await go(pa, 'place'); await go(pb, 'place');
    const ids = await pa.locator('[data-act=addPlanPick]').evaluateAll(els => els.slice(6, 8).map(e => e.dataset.id));
    await A.setOffline(true);
    await pa.waitForFunction(() => document.querySelector('#conn').textContent.includes('오프라인'), null, { timeout: 15000 });
    await pa.click(`[data-act=addPlanPick][data-id="${ids[0]}"]`); await pa.click('[data-act=addPlanDo][data-d=d1]');
    await pb.click(`[data-act=addPlanPick][data-id="${ids[1]}"]`); await pb.click('[data-act=addPlanDo][data-d=d1]');
    await pb.waitForTimeout(1500);
    await A.setOffline(false);
    await go(pa, 'plan'); await go(pb, 'plan');
    for (const p of [pa, pb]) await p.waitForFunction(ids => ids.every(id => [...document.querySelectorAll('.blk[data-d=d1]')].some(b => b.innerText.includes(window.__app.S.data.places.find(x => x.id === id).name_ko))), ids, { timeout: 20000 });
  });
  for (const p of [pa, pb]) assert.deepEqual(p.errors, [], 'pageerror');
  await A.close(); await B.close();
} finally {
  await browser.close();
  server.kill();
}
console.log('\n결과:', results.filter(r => r[0] === 'PASS').length, '/', results.length, 'PASS');
process.exit(results.every(r => r[0] === 'PASS') ? 0 : 1);
