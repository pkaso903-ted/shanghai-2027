import { list as arrOf, flightTally, comboPrice, findCombo, md, weekday, outOk, inOk, stayMinutes, flyMinutes, fmtDur, won, num, comboFlights, planDateKey, jo } from './calc.js';
import { S, esc, empty, names, memberName, commentsBox, btn, badge, info, link, chip, avatars, hashParts, ic } from './ui.js';
import { commit, render } from './app.js';
import { decide } from './date.js';

export const AIRPORT = { ICN: '인천', PVG: '푸둥', GMP: '김포', SHA: '훙차오' };
const ap = c => AIRPORT[c] || c || '';
export const comboLabel = s => {
  const c = comboFlights(S.data.flights, s);
  if (!c) return '알 수 없는 조합';
  return [c.out, c.back].map(f => `${f.dep || ''} ${f.airline || ''}`.trim()).join(' / ');
};
const clabel = Object.assign(comboLabel, { title: '항공 조합' });

const U = () => (S.ui.flight ||= { dir: 'out', lcc: false, time: false, airport: '', sort: 'dep', out: null, in: null });
const options = () => { const o = S.data.flights?.options; return Object.keys(o && typeof o === 'object' ? o : {}).filter(k => arrOf(o[k]?.out).length || arrOf(o[k]?.in).length); };
const optNow = () => { const opts = options(), want = planDateKey(S.data.dateCompare, S.data.flights); return opts.includes(want) ? want : opts[0]; };
const recKey = c => `${optNow()}|${c.outId}|${c.inId}`;
const recOf = key => arrOf(S.data.flights?.combos).find(c => recKey(c) === key);
const comboHref = key => '#flight/' + encodeURIComponent(recOf(key)?.id || key);
// 괄호 안 설명은 상세 화면의 시각·장단점과 겹치므로 제목에서 뺀다
const title = key => { const r = recOf(key); return r?.title ? String(r.title).replace(/\s*\(.*\)\s*$/, '') : comboLabel(key); };

const links = (r, cls) => arrOf(r?.links).map(x => link(x.u, x.t, cls, ic('out'))).filter(Boolean);

const plus = f => (f.nextDay ? '<sup>+1일</sup>' : '');
// 구간 칸 내용(목록 카드·상세 공용): 라벨 칩 / 시각 / 공항·항공사. 색은 감싸는 .leg.out·.leg.in
const legBody = (label, f, tag = 'span') => { const m = flyMinutes(f); return `<${tag} class="leg-t">${label}${md(f.date) ? ` ${md(f.date)} ${weekday(f.date)}` : ''}</${tag}>
    <p class="leg-h"><b>${esc(f.dep)}</b><span class="leg-m"><span class="leg-l">${ic('plane', 20)}${ic('next')}</span>${m ? fmtDur(m) : ''}</span><b>${esc(f.arr)}${plus(f)}</b></p>
    <p class="leg-a">${esc([`${ap(f.from)} → ${ap(f.to)}`, f.airline].filter(Boolean).join(' · '))}</p>`; };
const voteBtn = key => { const on = S.doc?.votes?.flight?.[S.me] === key; return btn(on ? '투표 취소' : '이 조합에 투표', 'voteFlight', { key }, 'grow ' + (on ? 'on' : 'primary')); };
const decideBtn = key => (S.doc?.decided?.flight === key ? btn('확정 해제', 'decideFlight', { key: '' }, 'danger') : btn('확정', 'decideFlight', { key }));

function comboCard(key, t) {
  const { out, back } = comboFlights(S.data.flights, key), r = recOf(key), fixed = S.doc?.decided?.flight === key;
  const badges = [fixed && badge('확정', 'ok'), r?.pick && badge('추천', 'pri'), (r ? r.meets : outOk(out) && inOk(back)) && badge('시간 조건 충족', 'ok')].filter(Boolean).slice(0, 2);
  return `<article class="card combo ${fixed ? 'hl' : ''}">
    <div class="combo-h"><a class="ct stretch" href="${comboHref(key)}">${esc(title(key))}</a>${badges.join('')}</div>
    <div class="leg out">${legBody('가는 편', out)}</div>
    <div class="leg in">${legBody('오는 편', back)}</div>
    <p class="combo-p"><span>1인 <b class="price">${won(comboPrice(S.data.flights, out, back))}</b></span>${avatars(t[key])}</p>
    ${links(r, 'btn')[0] || ''}
  </article>`;
}

export function view() {
  const F = S.data.flights;
  if (!options().length) return empty();
  const dec = S.doc?.decided?.flight, t = flightTally(S.doc, F), known = dec && comboFlights(F, dec);
  const recs = arrOf(F.combos).map(recKey).filter(k => comboFlights(F, k));
  const own = Object.keys(t).filter(k => !recs.includes(k) && k !== dec).sort((a, b) => t[b].length - t[a].length);
  return `<p class="note top-note">1인 왕복 기준${md(F.checkedAt) ? ` · ${md(F.checkedAt)} 조회` : ''}</p>
  ${dec && !known ? `<div class="box warn"><b>확정한 조합이 지금 자료에 없어요</b><p>해제하고 다시 골라 주세요.</p>${btn('확정 해제', 'decideFlight', { key: '' }, 'danger')}</div>` : ''}
  ${known ? comboCard(dec, t) : ''}
  ${recs.filter(k => k !== dec).map(k => comboCard(k, t)).join('')}
  ${own.length ? `<h3>직접 고른 조합</h3>${own.map(k => comboCard(k, t)).join('')}` : ''}
  <a class="btn wide" href="#flights-all">전체 항공편에서 직접 고르기</a>`;
}

const leg = (label, f, dir) => {
  const diff = num(f.prevPrice) != null && num(f.price) != null ? f.price - f.prevPrice : 0, prev = md(arrOf(S.data.flights.history).at(-1)?.checkedAt);
  return `<section class="card leg ${dir}">${legBody(label, f, 'h3')}
    ${info([['공동운항', f.codeshare], ['수하물', f.bag], ['메모', f.note],
      ['편도 가격', `${won(f.price)}${diff ? ` <span class="${diff > 0 ? 'up' : 'down'}">${prev ? prev + ' 대비 ' : ''}${diff > 0 ? '▲' : '▼'} ${won(Math.abs(diff))}</span>` : ''}`, { html: true }]])}</section>`;
};
const points = (h, arr, cls) => (Array.isArray(arr) && arr.length ? `<section class="card"><h3>${h}</h3><ul class="pts ${cls}">${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : '');

const curKey = () => { const { param } = hashParts(), r = arrOf(S.data.flights?.combos).find(c => c.id === param), key = r ? recKey(r) : param; return comboFlights(S.data.flights, key) ? key : null; };
export const detail = {
  view() {
    const key = curKey(), F = S.data.flights;
    if (!key) return empty('없는 조합입니다');
    const { out, back } = comboFlights(F, key), r = recOf(key), rate = findCombo(F, out, back), p = comboPrice(F, out, back), ms = flightTally(S.doc, F)[key], stay = stayMinutes(out, back), go = links(r, 'btn');
    return `<h2>${esc(title(key))}</h2>
    <p class="badges">${S.doc?.decided?.flight === key ? badge('확정', 'ok') : ''}${r?.pick ? badge('추천', 'pri') : ''}${(r ? r.meets : outOk(out) && inOk(back)) ? badge('시간 조건 충족', 'ok') : badge('시간 조건 안 맞음', 'warn')}</p>
    <section class="card pay"><p>1인 <b class="price">${won(p)}</b>${num(rate?.price) != null && rate.type ? ` <small>${esc(rate.type)} 요금</small>` : ''}</p>
      <p>3인 합계 <b>${won(p == null ? null : p * 3)}</b></p><p>현지 체류 <b>${stay > 0 ? esc(fmtDur(stay)) : '시간 확인 필요'}</b></p>
      ${rate?.alt ? `<p class="muted">${esc(rate.alt)}</p>` : ''}</section>
    ${leg('가는 편', out, 'out')}${leg('오는 편', back, 'in')}
    ${go.length ? `<section class="card"><h3>예약 사이트</h3><div class="opts">${go.join('')}</div>${F.linkNote ? `<p class="muted">${esc(F.linkNote)}</p>` : ''}</section>` : ''}
    ${points('장점', r?.pros, 'good')}${points('단점', r?.cons, 'warn')}
    <section class="card"><h3>투표한 사람</h3><p class="row">${ms ? `${avatars(ms)} ${esc(names(ms))}` : '<span class="muted">아직 없어요</span>'}</p></section>
    <section class="card"><h3>항공 의견 <small>모든 조합 공통</small></h3>${commentsBox('sec:flight')}</section>
    <p class="note">시간 조건: 가는 편 12:00 이전 출발, 오는 편 한국 13:00~16:00 도착${F.source ? ` · 출처: ${esc(F.source)}` : ''}</p>`;
  },
  bar() { const key = curKey(); return key ? voteBtn(key) + decideBtn(key) : ''; },
};

function row(f, dir, on) {
  const ok = dir === 'out' ? outOk(f) : inOk(f);
  return `<button type="button" class="card flt ${on ? 'on' : ''}" data-act="pickFlight" data-dir="${dir}" data-id="${esc(f.id)}" aria-pressed="${on}">
    <span class="flt-r"><b>${esc(f.dep)} → ${esc(f.arr)}${plus(f)}</b><span>${esc(f.airline)}</span></span>
    <span class="flt-r"><span>${esc(ap(f.from))}→${esc(ap(f.to))} ${ok ? badge('시간 맞음', 'ok') : ''}${f.lcc ? badge('저가', 'pri') : ''}</span><b class="price">${won(f.price)}</b></span>
  </button>`;
}
const picked = dir => arrOf(S.data.flights?.options?.[optNow()]?.[dir]).find(f => f.id === U()[dir]);
const pickedKey = () => { const o = picked('out'), i = picked('in'); return o && i ? `${optNow()}|${o.id}|${i.id}` : null; };
export const all = {
  view() {
    if (!options().length) return empty();
    const u = U(), F = S.data.flights, o = F.options[optNow()], dir = u.dir;
    const fs = arrOf(o[dir]).filter(f => (!u.lcc || f.lcc) && (!u.time || (dir === 'out' ? outOk(f) : inOk(f))) && (!u.airport || [f.from, f.to].includes(u.airport)))
      .sort((a, b) => (u.sort === 'price' ? (num(a.price) ?? 1e12) - (num(b.price) ?? 1e12) : 0) || String(a.dep).localeCompare(String(b.dep)));
    const tab = (d, l) => `<button type="button" class="${dir === d ? 'on' : ''}" data-act="flightSet" data-f="dir" data-v="${d}" aria-pressed="${dir === d}">${l}${picked(d) ? ` ${esc(picked(d).dep)}` : ''}</button>`;
    return `<div class="stick"><div class="seg">${tab('out', '가는 편')}${tab('in', '오는 편')}</div>
      <div class="chips" data-keep="flc">${chip(u.sort === 'price' ? '가격순' : '출발시간순', 'flightSet', { f: 'sort', v: u.sort === 'price' ? 'dep' : 'price' }, false)}
        ${chip('저가항공', 'flightToggle', { f: 'lcc' }, u.lcc)}${chip('시간 조건', 'flightToggle', { f: 'time' }, u.time)}
        ${chip('인천', 'flightSet', { f: 'airport', v: u.airport === 'ICN' ? '' : 'ICN' }, u.airport === 'ICN')}${chip('김포', 'flightSet', { f: 'airport', v: u.airport === 'GMP' ? '' : 'GMP' }, u.airport === 'GMP')}</div></div>
    <p class="cnt">${fs.length}편</p>
    ${fs.map(f => row(f, dir, u[dir] === f.id)).join('') || empty('조건에 맞는 편이 없습니다')}
    <p class="note">편도 1인 가격. 왕복으로 묶으면 더 쌀 수 있어요.${arrOf(F.history).map(h => ` · ${esc(h.checkedAt)} ${esc(h.note)}`).join('')}</p>`;
  },
  bar() {
    if (!options().length) return '';
    const key = pickedKey();
    if (!key) return `<p class="bar-t">${picked('out') ? '오는 편도' : picked('in') ? '가는 편도' : '가는 편과 오는 편을'} 하나 골라 주세요</p>`;
    const { out, back } = comboFlights(S.data.flights, key), on = S.doc?.votes?.flight?.[S.me] === key;
    return `<a class="bar-t" href="${comboHref(key)}">선택한 조합 상세<br><b>1인 ${won(comboPrice(S.data.flights, out, back))}</b></a>${btn(on ? '투표 취소' : '투표', 'voteFlight', { key }, on ? 'on' : 'primary')}`;
  },
};

export const actions = {
  flightSet: el => { U()[el.dataset.f] = el.dataset.v; render(true); if (el.dataset.f === 'dir') scrollTo(0, 0); },
  flightToggle: el => { const u = U(); u[el.dataset.f] = !u[el.dataset.f]; render(true); },
  pickFlight: el => {
    const u = U(), { dir, id } = el.dataset, other = dir === 'out' ? 'in' : 'out';
    u[dir] = u[dir] === id ? null : id;
    // 한쪽을 고르면 아직 안 고른 반대쪽 탭으로
    const jump = u[dir] && !picked(other);
    if (jump) u.dir = other;
    render(true);
    if (jump) scrollTo(0, 0);
  },
  voteFlight: el => {
    const key = el.dataset.key, before = S.doc?.votes?.flight?.[S.me] ?? null, after = before === key ? undefined : key;
    commit([{ path: ['votes', 'flight', S.me], value: after }], { action: 'vote', target: `votes.flight.${S.me}`, before, after: after ?? null, text: after ? `${jo(memberName(S.me), '가')} 항공 조합 투표: ${comboLabel(key)}` : `${jo(memberName(S.me), '가')} 항공 투표 취소` });
  },
  decideFlight: el => decide('flight', el.dataset.key || null, clabel),
};
