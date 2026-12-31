import { DAYS, addDays, weekday, closedOn, routeKm, comboFlights, num, MEMBER_IDS, jo } from './calc.js';
import { S, esc, memberName, btn, badge, dv, toast, ic, sheetBtn, clearDrafts } from './ui.js';
import { commitPlan, canWrite, render } from './app.js';
import { allPlaces, placeById, catName, pname as nameOf } from './place.js';
import { AIRPORT } from './flight.js';
import { showMap } from './map.js';
import { tripDates } from './date.js';

const AP_LONG = { PVG: '푸둥공항', SHA: '훙차오공항', ICN: '인천공항', GMP: '김포공항' };
export function dayDate(d) {
  const { start } = tripDates();
  return start ? addDays(start, DAYS.indexOf(d)) : null;
}
export function dayLabel(d) {
  const iso = dayDate(d), n = DAYS.indexOf(d) + 1;
  return iso ? `${n}일차 ${+iso.slice(5, 7)}/${+iso.slice(8, 10)}(${weekday(iso)})` : `${n}일차`;
}
const day = d => (Array.isArray(S.doc?.plan?.[d]) ? S.doc.plan[d] : []);
const key = () => Math.random().toString(36).slice(2, 10);
const pname = pid => { const p = placeById(pid); return p ? nameOf(p) : '삭제된 장소'; };

// 일정 연산은 직렬화 가능한 op로 보내고, 서버 최신 plan에 다시 적용된다 (calc.applyPlanOp)
const short = d => dayLabel(d).split(' ')[0];
export function addToDay(pid, d) {
  if (!DAYS.includes(d) || !placeById(pid)) return;
  return commitPlan({ type: 'add', d, item: { k: key(), pid, time: '', memo: '', by: S.me } }, `${jo(memberName(S.me), '가')} ${short(d)}에 ${pname(pid)} 추가`, `${dayLabel(d)}에 넣었습니다`);
}
const blk = k => DAYS.flatMap(d => day(d).map(b => ({ ...b, d }))).find(b => b.k === k);

const U = () => (S.ui.plan ||= { d: 'd1', map: false });
const adding = new Set(); // 서버 응답을 기다리는 찜 (두 번 눌러 겹쳐 들어가는 것 방지)
const ptsOf = d => day(d).map(b => placeById(b.pid)).filter(p => p && num(p.lat) != null && num(p.lng) != null);
const unplaced = () => { const placed = new Set(DAYS.flatMap(d => day(d).map(b => b.pid))); return allPlaces().filter(p => MEMBER_IDS.some(m => S.doc?.likes?.[p.id]?.[m]) && !placed.has(p.id) && !adding.has(p.id)); };

export function view() {
  const combo = comboFlights(S.data.flights, S.doc?.decided?.flight), u = U(), d = u.d, i = DAYS.indexOf(d), iso = dayDate(d), blocks = day(d);
  const km = routeKm(blocks.map(b => placeById(b.pid)).filter(Boolean));
  const fix = (time, text) => `<li class="fix"><div class="tl-b"><span class="tm">${esc(time)}</span><span class="tl-t"><b>${esc(text)}</b></span></div></li>`;
  const chips = DAYS.map((x, j) => { const o = dayDate(x); return `<button type="button" class="day ${x === d ? 'on' : ''}" data-act="planDaySel" data-d="${x}" data-drop="${x}" aria-pressed="${x === d}"><b>${j + 1}일차</b><span>${o ? `${+o.slice(5, 7)}/${+o.slice(8, 10)} ${weekday(o)}` : ''}</span></button>`; }).join('');
  const rows = blocks.map(b => {
    const p = placeById(b.pid), closed = p && closedOn(p.closed, iso);
    return `<li class="blk" draggable="true" data-d="${d}" data-k="${esc(b.k)}"><button type="button" class="tl-b" data-act="openSheet" data-sheet="blk" data-k="${esc(b.k)}">
      <span class="tm ${b.time ? '' : 'no'}">${esc(b.time || '미정')}</span>
      <span class="tl-t"><b>${esc(pname(b.pid))}</b><span class="tl-s">${p ? esc(catName(p.cat)) : ''}${closed ? ` ${badge('휴무 주의', 'bad')}` : ''}</span>${b.memo ? `<span class="tl-s one">${esc(b.memo)}</span>` : ''}</span>${ic('next', 20)}</button></li>`;
  }).join('');
  const hasLL = ptsOf(d).length > 0;
  return `<div class="stick"><div class="days">${chips}</div></div>
  <p class="cnt">${blocks.length}곳${km > 0 ? ` · 직선 이동 ${km.toFixed(1)}km` : ''}</p>
  <ol class="tl" data-drop="${d}">
    ${i === 0 && combo ? fix(combo.out.arr, `도착 ${AP_LONG[combo.out.to] || combo.out.to}${combo.out.nextDay ? ' (다음 날)' : ''}`) : ''}
    ${rows || '<li class="none">아직 넣은 장소가 없어요</li>'}
    ${i === 3 && combo ? fix(combo.back.dep, `출발 ${AP_LONG[combo.back.from] || combo.back.from}`) : ''}
  </ol>
  ${sheetBtn(`찜한 곳에서 추가 (${unplaced().length})`, 'liked', {}, 'primary wide')}
  ${hasLL ? btn(u.map ? '지도 닫기' : '지도 보기', 'planMap', {}, 'wide') : ''}
  ${u.map && hasLL ? `<div id="map-${d}" class="map"></div>` : ''}`;
}

export function after() {
  const { map, d } = U();
  if (map && ptsOf(d).length) showMap('map-' + d, ptsOf(d).map(p => ({ lat: p.lat, lng: p.lng, label: nameOf(p) })), true);
}

export const modal = {
  blk: m => {
    const b = blk(m.k), close = btn('닫기', 'closeModal', {}, 'wide');
    if (!b) return `<h2>일정</h2><p>다른 사람이 이 장소를 일정에서 뺐어요.</p>${close}`;
    const arr = day(b.d), i = arr.findIndex(x => x.k === b.k), p = placeById(b.pid), closed = p && closedOn(p.closed, dayDate(b.d)), k = b.k;
    return `<h2>${esc(pname(b.pid))}</h2><p class="muted">${esc(dayLabel(b.d))} · ${i + 1}번째 · ${esc(memberName(b.by))} 추가</p>
      ${closed ? `<div class="box warn"><b>휴무 주의</b><p>${esc(p.closed)}</p></div>` : ''}
      <form class="form" data-submit="planSave" data-k="${esc(k)}">
        <label>시간<input type="time" data-draft="pt:${esc(k)}" value="${esc(dv('pt:' + k, b.time || ''))}"></label>
        <label>메모<input data-draft="pm:${esc(k)}" value="${esc(dv('pm:' + k, b.memo || ''))}" maxlength="100"></label>
        <button type="submit" class="btn primary wide">시간·메모 저장</button></form>
      <div class="two"><button type="button" class="btn" data-act="planMove" data-k="${esc(k)}" data-dir="-1"${i ? '' : ' disabled'}>위로</button><button type="button" class="btn" data-act="planMove" data-k="${esc(k)}" data-dir="1"${i < arr.length - 1 ? '' : ' disabled'}>아래로</button></div>
      <h4>다른 날로 옮기기</h4><div class="three">${DAYS.filter(x => x !== b.d).map(x => btn(short(x), 'planTo', { k, d: x })).join('')}</div>
      <div class="two">${p ? `<a class="btn" href="#place/${esc(encodeURIComponent(p.id))}">장소 상세 보기</a>` : ''}${btn('삭제', 'planDel', { k }, 'danger')}</div>${close}`;
  },
  liked: () => {
    const ps = unplaced(), { d } = U();
    return `<h2>찜한 곳에서 추가</h2><p class="muted">${esc(dayLabel(d))}에 넣습니다</p>
      ${ps.map(p => `<div class="pick-row"><span><b>${esc(nameOf(p))}</b><small>${esc([catName(p.cat), p.area].filter(Boolean).join(' · '))}</small></span>${btn('추가', 'planAddLiked', { id: p.id }, 'primary')}</div>`).join('') || `<p>아직 안 넣은 찜이 없어요.</p><a class="btn wide" href="#places">여행지에서 찜하기</a>`}
      ${btn('닫기', 'closeModal', {}, 'wide')}`;
  },
};

// 선택창에서 바뀐 시간·메모
function changed(b) {
  const k = b.k, time = S.drafts['pt:' + k], memo = S.drafts['pm:' + k]?.trim().slice(0, 100), fields = {};
  if (time != null && time !== (b.time || '')) fields.time = time;
  if (memo != null && memo !== (b.memo || '')) fields.memo = memo;
  return fields;
}
export function unsaved(m) {
  const b = m?.type === 'blk' && blk(m.k);
  return !!b && Object.keys(changed(b)).length > 0;
}
// 한 번에 저장
function saveDrafts(k) {
  const b = blk(k);
  if (!b) return toast('그 사이 다른 사람이 바꿨습니다. 다시 확인해 주세요');
  const fields = changed(b);
  clearDrafts('pt:'); clearDrafts('pm:');
  const what = [fields.time != null && '시간', fields.memo != null && '메모'].filter(Boolean).join('·');
  if (what) commitPlan({ type: 'edit', k, fields }, `${jo(memberName(S.me), '가')} ${pname(b.pid)} ${what} 변경`);
}
function moveTo(k, to, beforeK) {
  const b = blk(k);
  if (!b || !DAYS.includes(to)) return;
  commitPlan({ type: 'move', k, to, beforeK: beforeK || null }, `${jo(memberName(S.me), '가')} ${jo(pname(b.pid), '를')} ${to === b.d ? short(to) + ' 안에서' : jo(short(to), '로')} 이동`);
}

export const actions = {
  planDaySel: el => { U().d = el.dataset.d; render(true); },
  planSave: form => { if (!canWrite()) return; S.ui.modal = null; saveDrafts(form.dataset.k); render(true); },
  planMove: el => { const b = blk(el.dataset.k); if (b) commitPlan({ type: 'swap', k: b.k, dir: +el.dataset.dir }, `${jo(memberName(S.me), '가')} ${short(b.d)} 순서 변경`); },
  planTo: el => { if (!canWrite()) return; const { k, d } = el.dataset; S.ui.modal = null; saveDrafts(k); moveTo(k, d); render(true); },
  planDel: el => {
    const b = blk(el.dataset.k);
    if (!b || !confirm(`${jo(pname(b.pid), '를')} 일정에서 뺄까요?`)) return;
    S.ui.modal = null;
    commitPlan({ type: 'del', k: b.k }, `${jo(memberName(S.me), '가')} ${short(b.d)}에서 ${pname(b.pid)} 삭제`);
    render(true);
  },
  planMap: () => { const u = U(); u.map = !u.map; render(true); },
  planAddLiked: el => {
    const { id } = el.dataset, sent = !adding.has(id) && addToDay(id, U().d);
    if (!sent) return;
    adding.add(id);
    render(true);
    sent.finally(() => setTimeout(() => { adding.delete(id); render(); }, 1500)); // 구독 화면에 반영될 때까지
  },
};

// PC 드래그 (모바일은 버튼)
let drag = null;
document.addEventListener('dragstart', e => {
  const b = e.target.closest?.('.blk[draggable]');
  if (b) { drag = { d: b.dataset.d, k: b.dataset.k }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', b.dataset.k); }
});
document.addEventListener('dragover', e => { if (drag && e.target.closest?.('[data-drop]')) e.preventDefault(); });
document.addEventListener('drop', e => {
  const zone = e.target.closest?.('[data-drop]');
  if (!drag || !zone) return;
  e.preventDefault();
  const over = e.target.closest('.blk[draggable]');
  if (!(over && over.dataset.k === drag.k)) moveTo(drag.k, zone.dataset.drop, over?.dataset.k);
  drag = null;
});
document.addEventListener('dragend', () => (drag = null));
