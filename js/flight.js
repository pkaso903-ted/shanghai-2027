import { list as arrOf, flightTally, comboPrice, findCombo, md, weekday, outOk, inOk, stayMinutes, fmtDur, won, num, comboFlights, parseCombo, planDateKey, jo } from './calc.js';
import { S, esc, empty, names, memberName, commentsBox, btn, badge, fold, legend, info } from './ui.js';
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

const U = () => (S.ui.flight ||= { lcc: false, time: false, airport: 'all', sort: 'dep', out: {}, in: {} });

function row(f, dir, selected) {
  const diff = num(f.prevPrice) != null && num(f.price) != null ? f.price - f.prevPrice : 0;
  const ok = dir === 'out' ? outOk(f) && badge('오전 출발', 'ok') : inOk(f) && badge('도착 시간 OK', 'ok');
  return `<button type="button" class="flt ${selected ? 'sel' : ''}" data-act="pickFlight" data-dir="${dir}" data-id="${esc(f.id)}" aria-pressed="${selected}">
    <span class="t">${esc(f.dep)} → ${esc(f.arr)}${f.nextDay ? '<small>+1</small>' : ''}</span>
    <span class="m">${esc(f.airline)}<br><small>${esc(ap(f.from))} → ${esc(ap(f.to))}${f.codeshare ? ` · 공동운항 ${esc(f.codeshare)}` : ''}</small></span>
    <span class="p">${won(f.price)}${diff ? `<br><small class="${diff > 0 ? 'up' : 'down'}">${diff > 0 ? '▲' : '▼'} ${won(Math.abs(diff))}</small>` : ''}</span>
    ${f.lcc || ok ? `<span class="b">${f.lcc ? badge('저가', 'pri') : ''} ${ok || ''}</span>` : ''}
    ${f.bag || f.note ? `<small class="x">${esc([f.bag, f.note].filter(Boolean).join(' · '))}</small>` : ''}
  </button>`;
}

const stayText = (out, back) => { const m = stayMinutes(out, back); return m != null && m > 0 ? esc(fmtDur(m)) : badge('시간 확인 필요', 'bad'); };
const three = p => won(p == null ? null : p * 3);
const voteBtn = (key, my) => btn(my === key ? '내 투표 취소' : '이 조합에 투표', 'voteFlight', { key }, my === key ? 'on' : 'primary');
const decideBtn = (key, dec) => (dec === key ? btn('확정 해제', 'decideFlight', { key: '' }, 'danger') : btn('확정', 'decideFlight', { key }));
const leg = f => `<b>${esc(md(f.date))}${md(f.date) ? `(${weekday(f.date)})` : ''} ${esc(f.dep)}</b> ${esc(ap(f.from))} → <b>${f.nextDay ? '다음 날 ' : ''}${esc(f.arr)}</b> ${esc(ap(f.to))} · ${esc(f.airline)}`;
const points = (arr, cls) => (Array.isArray(arr) && arr.length ? `<ul class="pts ${cls}">${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '');

function comboCard(c, { key, out, back }, { t, my, dec }) {
  const p = comboPrice(S.data.flights, out, back), ms = t[key];
  return `<div class="card combo ${dec === key ? 'hl' : ''}">
    <div class="card-h"><h3 class="ct">${esc(c.title || comboLabel(key))}</h3>
      <p class="badges">${dec === key ? badge('확정', 'ok') : ''}${c.pick ? badge('추천', 'pri') : ''}${c.meets ? badge('시간 조건 충족', 'ok') : ''}${c.type ? badge(c.type) : ''}</p></div>
    ${info([['가는 편', leg(out), { html: true }], ['오는 편', leg(back), { html: true }], ['현지 체류', stayText(out, back), { html: true }]])}
    <p><span class="big">${won(p)}</span> <small>1인</small> · 3인 ${three(p)}</p>
    ${c.alt ? `<p class="muted">${esc(c.alt)}</p>` : ''}
    ${points(c.pros, 'good')}${points(c.cons, 'warn')}
    <div class="card-f row">${voteBtn(key, my)}${decideBtn(key, dec)}<span>${ms?.length || 0}표${ms ? ` (${esc(names(ms))})` : ''}</span></div>
  </div>`;
}

export function view() {
  const F = S.data.flights, u = U();
  const opts = Object.keys(F?.options && typeof F.options === 'object' ? F.options : {}).filter(k => arrOf(F.options[k]?.out).length || arrOf(F.options[k]?.in).length);
  if (!opts.length) return `<h2>항공권</h2>${empty()}`;
  const dec = S.doc?.decided?.flight, want = planDateKey(S.data.dateCompare, F);
  u.opt = opts.includes(want) ? want : opts[0];
  const o = F.options[u.opt];
  const filt = (lst, dir) => arrOf(lst)
    .filter(f => !u.lcc || f.lcc)
    .filter(f => !u.time || (dir === 'out' ? outOk(f) : inOk(f)))
    .filter(f => u.airport === 'all' || (u.airport === 'pvg' ? [f.from, f.to].includes('PVG') : [f.from, f.to].includes('SHA')))
    .sort((a, b) => (u.sort === 'price' ? (num(a.price) ?? 1e12) - (num(b.price) ?? 1e12) : String(a.dep).localeCompare(String(b.dep))));
  const outs = filt(o.out, 'out'), ins = filt(o.in, 'in');
  const selOut = arrOf(o.out).find(f => f.id === u.out[u.opt]), selIn = arrOf(o.in).find(f => f.id === u.in[u.opt]);
  const t = flightTally(S.doc, F), my = S.doc?.votes?.flight?.[S.me];
  const list = (arr, dir) => (arr.length ? arr.map(f => row(f, dir, (dir === 'out' ? selOut : selIn)?.id === f.id)).join('') : empty('조건에 맞는 편이 없습니다'));

  let combo = '';
  if (selOut && selIn) {
    const key = `${u.opt}|${selOut.id}|${selIn.id}`, per = comboPrice(F, selOut, selIn), rec = findCombo(F, selOut, selIn);
    const ok = outOk(selOut) && inOk(selIn);
    combo = `<div class="card hl sticky-combo"><h3>선택한 조합</h3>
      <p>1인 <b>${won(per)}</b> · 3인 <b>${three(per)}</b> · 현지 체류 ${stayText(selOut, selIn)}</p>
      <p>${ok ? badge('시간 조건 충족', 'ok') : badge('시간 조건 미충족', 'warn')}${num(rec?.price) != null && rec.type ? badge(`${rec.type} 요금`, 'pri') : ''}</p>
      <div class="row">${voteBtn(key, my)}${decideBtn(key, dec)}</div></div>`;
  } else combo = `<p class="muted">가는 편과 오는 편을 하나씩 누르면 조합 합계가 나옵니다.</p>`;

  const votes = Object.entries(t).sort((a, b) => b[1].length - a[1].length);
  const recs = arrOf(F.combos).map(c => { const key = `${u.opt}|${c.outId}|${c.inId}`, f = comboFlights(F, key); return f && comboCard(c, { key, ...f }, { t, my, dec }); }).filter(Boolean);
  const prev = md(arrOf(F.history).at(-1)?.checkedAt);
  const all = `
  <div class="card">
    <div class="row">
      <label class="chk"><input type="checkbox" data-act="flightFilter" data-f="lcc" ${u.lcc ? 'checked' : ''}>저가항공만</label>
      <label class="chk"><input type="checkbox" data-act="flightFilter" data-f="time" ${u.time ? 'checked' : ''}>시간 조건 맞는 편만</label>
    </div>
    <small class="muted">시간 조건: 가는 편 12:00 이전 출발, 오는 편 한국 13:00~16:00 도착</small>
    <div class="row">
      <select data-change="flightSel" data-f="airport" aria-label="공항">${[['all', '공항 전체'], ['pvg', '인천-푸둥'], ['sha', '김포-훙차오']].map(([v, l]) => `<option value="${v}"${u.airport === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
      <select data-change="flightSel" data-f="sort" aria-label="정렬">${[['dep', '출발시간순'], ['price', '가격순']].map(([v, l]) => `<option value="${v}"${u.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    </div>
  </div>
  <div class="grid two">
    <div>${fold(`가는 편 <small>${outs.length}편${selOut ? ` · 선택 ${esc(selOut.dep)}` : ''}</small>`, list(outs, 'out'), true, 'fl:out')}</div>
    <div>${fold(`오는 편 <small>${ins.length}편${selIn ? ` · 선택 ${esc(selIn.dep)}` : ''}</small>`, list(ins, 'in'), true, 'fl:in')}</div>
  </div>
  ${combo}
  ${legend()}
  ${arrOf(F.history).length ? `<ul>${arrOf(F.history).map(h => `<li><small>${esc(h.checkedAt)} ${esc(h.note)}</small></li>`).join('')}</ul>` : ''}
  ${F.source ? `<small class="muted">출처: ${esc(F.source)}</small>` : ''}`;
  return `<h2>항공권</h2>
  <p class="muted">가격 조회일 ${esc(F.checkedAt || '-')} · 1인 기준${prev ? ` · ${prev} 대비 변동은 각 편에 표시` : ''}</p>
  ${recs.length ? `<h3>추천 조합</h3><div class="grid two">${recs.join('')}</div>` : ''}
  <div class="card"><h3>조합 투표 현황</h3>
    ${dec ? `<div class="row between"><span>${badge('확정', 'ok')}${comboFlights(F, dec) ? esc(comboLabel(dec)) : '지금 자료에 없는 조합입니다. 해제 후 다시 골라 주세요'}</span>${btn('확정 해제', 'decideFlight', { key: '' }, 'danger small')}</div>` : ''}
    ${votes.map(([k, ms]) => `<div class="row between"><span>${esc(comboLabel(k))} · <b>${ms.length}표</b> (${esc(names(ms))})</span>${btn('보기', 'showCombo', { key: k }, 'small')}</div>`).join('') || '<p class="muted">아직 투표가 없습니다.</p>'}
    ${commentsBox('sec:flight')}
  </div>
  ${fold(`<span>전체 항공편 보기 <small>(가는 편 ${arrOf(o.out).length} · 오는 편 ${arrOf(o.in).length})</small></span>`, all, false, 'fl:all')}`;
}

export const actions = {
  flightFilter: el => { const u = U(); u[el.dataset.f] = !u[el.dataset.f]; render(true); },
  flightSel: el => { U()[el.dataset.f] = el.value; render(true); },
  pickFlight: el => {
    const u = U(), m = u[el.dataset.dir];
    m[u.opt] = m[u.opt] === el.dataset.id ? null : el.dataset.id;
    render(true);
  },
  showCombo: el => {
    const { opt, outId, inId } = parseCombo(el.dataset.key), u = U();
    Object.assign(u, { lcc: false, time: false, airport: 'all' });
    u.out[opt] = outId; u.in[opt] = inId;
    (S.ui.folds ||= {})['fl:all'] = true;
    render(true);
    document.querySelector('.sticky-combo')?.scrollIntoView({ block: 'center' });
  },
  voteFlight: el => {
    const key = el.dataset.key, before = S.doc?.votes?.flight?.[S.me] ?? null, after = before === key ? undefined : key;
    commit([{ path: ['votes', 'flight', S.me], value: after }], { action: 'vote', target: `votes.flight.${S.me}`, before, after: after ?? null, text: after ? `${jo(memberName(S.me), '가')} 항공 조합 투표: ${comboLabel(key)}` : `${jo(memberName(S.me), '가')} 항공 투표 취소` });
  },
  decideFlight: el => decide('flight', el.dataset.key || null, clabel),
};
