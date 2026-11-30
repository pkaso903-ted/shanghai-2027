import { list as arrOf, tally, tallyMulti, won, num, planDateKey, jo, safeUrl } from './calc.js';
import { S, esc, empty, link, names, memberName, commentsBox, btn, badge, initial, toast, info, legend, fold, ic, slider, backBtn } from './ui.js';
import { commit, render } from './app.js';
import { decide, dateLabel } from './date.js';
import { showMap } from './map.js';

const H = () => S.data.hotels || {};
export const areaName = k => arrOf(H().areas).find(a => a.key === k)?.name || k;
export const hotelName = id => arrOf(H().hotels).find(h => h.id === id)?.name_ko || id;
const alabel = Object.assign(areaName, { title: '숙소 지역' });
const hlabel = Object.assign(hotelName, { title: '숙소' });
const U = () => (S.ui.hotel ||= { area: 'all', sort: 'base', map: false, own: false });
const ownBed = h => /각자/.test(h.beds || '');
const li = arr => (Array.isArray(arr) && arr.length ? `<ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '');

const CMP_KEY = 'sh27-hotel-compare';
const cmpIds = () => { try { const v = JSON.parse(localStorage.getItem(CMP_KEY) || '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; } };
const saveCmp = v => { try { localStorage.setItem(CMP_KEY, JSON.stringify(v)); } catch {} S.ui.cmp = v; };
const cmpList = () => { const hs = arrOf(H().hotels); return (S.ui.cmp || cmpIds()).filter(id => hs.some(h => h.id === id)).slice(0, 3); };
const score = h => { const n = parseFloat(h.rating); return Number.isFinite(n) ? n : null; };
const tot = (h, k) => num(h[`price${k}_krw`]), nightOf = (h, k) => num(h[`night${k}_krw`]);
const noPrice = k => `<span class="muted">${esc(k)} 일정 가격 없음(매진/미노출)</span>`;
const hBadges = h => [h.area && badge(areaName(h.area), 'pri'), h.beds && `<span class="badge ${ownBed(h) ? 'ok' : 'warn'}">${ic('bed')}${esc(h.beds)}</span>`,
  score(h) != null && `<span class="badge">${ic('star')}${esc(score(h))}</span>`, num(h.stars) != null && badge(h.stars + '성')].filter(Boolean).join(' ');

function hotelCard(h, ctx) {
  const { opt, dec, th, myH, cmp } = ctx, inCmp = cmp.includes(h.id), ncm = Object.keys(S.doc?.comments?.['hotel:' + h.id] || {}).length;
  const priceRow = k => (tot(h, k) == null ? noPrice(k) : `<b class="amt">${won(tot(h, k))}</b>${k === opt ? ` ${badge(dec.date ? '확정 날짜' : '유력 날짜', 'ok')}` : ''}`);
  return `<div class="card hcard ${dec.hotel === h.id ? 'hl' : ''}">
    ${slider(h.id, h.photos, 'hGallery')}
    <div class="card-h"><div class="row between"><h3 class="ct">${esc(h.name_ko || h.name_en || h.id)}</h3>${dec.hotel === h.id ? badge('확정', 'ok') : ''}</div>
      ${h.name_en || h.name_zh ? `<small>${esc([h.name_en, h.name_zh].filter(Boolean).join(' · '))}</small>` : ''}
      <p class="badges">${hBadges(h)}</p></div>
    ${info([
      ['객실', h.room_short || h.room], ['평점', h.rating],
      [`${dateLabel('A')} 3박`, priceRow('A'), { html: true, cls: 'n' }], [`${dateLabel('B')} 3박`, priceRow('B'), { html: true, cls: 'n' }],
      [`1인당 (3박 합계)`, tot(h, opt) != null ? `${won(tot(h, opt) / 3)} <small>(${esc(dateLabel(opt))})</small>` : '', { html: true, cls: 'n' }],
      ['1박 (방 1개)', nightOf(h, opt) != null ? `${won(nightOf(h, opt))} <small>(${esc(dateLabel(opt))})</small>` : '', { html: true, cls: 'n' }],
      ['지하철', h.metro], ['주소', h.address], ['메모', h.note],
    ])}
    ${h.price_source || h.photo_credit ? `<small class="muted">${esc([h.price_source, h.photo_credit].filter(Boolean).join(' · '))}</small>` : ''}
    <div class="card-f row">
      ${btn(`${myH.includes(h.id) ? '찜함' : '찜'} ${th[h.id]?.length || 0}${th[h.id]?.length ? ' · ' + th[h.id].map(initial).join(' ') : ''}`, 'voteHotel', { id: h.id }, 'small heart ' + (myH.includes(h.id) ? 'on' : ''))}
      ${btn(inCmp ? '비교 빼기' : '비교 담기', 'hotelCmp', { id: h.id }, 'small ' + (inCmp ? 'on' : ''))}
      ${link(h.url, '예약 링크', 'btn small')}
      ${dec.hotel === h.id ? btn('확정 해제', 'decideHotel', { id: '' }, 'danger small') : btn('확정', 'decideHotel', { id: h.id }, 'small')}
    </div>
    ${h.room && h.room_short && h.room !== h.room_short ? fold('객실 상세', `<p>${esc(h.room)}</p>`, false, 'room:' + h.id) : ''}
    ${fold(`의견 ${ncm}`, commentsBox('hotel:' + h.id), false, 'cm:hotel:' + h.id)}
  </div>`;
}

export function view() {
  const areas = arrOf(H().areas), hotels = arrOf(H().hotels);
  if (!areas.length && !hotels.length) return `<h2>숙소</h2>${empty()}`;
  const u = U(), dec = S.doc?.decided || {}, opt = planDateKey(S.doc);
  const ta = tally(S.doc?.votes?.hotelArea), th = tallyMulti(S.doc?.votes?.hotel);
  const myArea = S.doc?.votes?.hotelArea?.[S.me], myH = S.doc?.votes?.hotel?.[S.me] || [], cmp = cmpList();
  const areaCards = areas.map(a => `<div class="card ${dec.hotelArea === a.key ? 'hl' : ''}">
    <div class="card-h row between"><h3 class="ct">${esc(a.name)}</h3>${dec.hotelArea === a.key ? badge('확정', 'ok') : ''}</div>
    ${a.pros?.length || a.cons?.length ? `<div class="pc-grid">${a.pros?.length ? `<div class="box good"><b>장점</b>${li(a.pros)}</div>` : ''}${a.cons?.length ? `<div class="box warn"><b>단점</b>${li(a.cons)}</div>` : ''}</div>` : ''}
    ${info([['지하철', a.metro], ['푸둥공항', a.to_pvg], ['훙차오역', a.to_hongqiao], ['가격대', a.price_level], ['추천', a.best_for]])}
    <div class="card-f row">${btn(myArea === a.key ? '내 투표 (취소)' : '이 지역 투표', 'voteArea', { k: a.key }, 'small ' + (myArea === a.key ? 'on' : ''))}
      <span>${ta[a.key]?.length || 0}표${ta[a.key] ? ` (${esc(names(ta[a.key]))})` : ''}</span>
      ${dec.hotelArea === a.key ? btn('확정 해제', 'decideArea', { k: '' }, 'danger small') : btn('확정', 'decideArea', { k: a.key }, 'small')}</div>
  </div>`).join('');

  let list = hotels.filter(h => (u.area === 'all' || h.area === u.area) && (!u.own || ownBed(h)));
  if (u.sort === 'votes') list = [...list].sort((a, b) => (th[b.id]?.length || 0) - (th[a.id]?.length || 0));
  if (u.sort === 'price') list = [...list].sort((a, b) => (tot(a, opt) ?? 1e12) - (tot(b, opt) ?? 1e12));
  const hasLL = hotels.some(h => num(h.lat) != null && num(h.lng) != null);
  const ctx = { opt, dec, th, myH, cmp };

  return `<h2>숙소</h2>
  ${H().generated || H().checkedAt ? `<p class="muted">조회일 ${esc(H().checkedAt || H().generated)}${H().note ? ' · ' + esc(H().note) : ''}</p>` : ''}
  ${legend()}
  ${areas.length ? `<h3>지역 비교</h3><div class="grid two">${areaCards}</div>` : ''}
  <h3>숙소 후보 <small>${list.length}곳</small></h3>
  ${H().photoNote ? `<p class="muted">${esc(H().photoNote)}</p>` : ''}
  ${hotels.length ? `<div class="card row">
    <select data-change="hotelSel" data-f="area" aria-label="지역 필터"><option value="all">전체 지역</option>${areas.map(a => `<option value="${esc(a.key)}"${u.area === a.key ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
    <select data-change="hotelSel" data-f="sort" aria-label="정렬">${[['base', '기본순'], ['votes', '득표 많은 순'], ['price', '가격 낮은 순']].map(([v, l]) => `<option value="${v}"${u.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    <label class="chk"><input type="checkbox" data-act="hotelOwn" ${u.own ? 'checked' : ''}>각자 침대만</label>
    ${hasLL ? btn(u.map ? '지도 닫기' : '지도 보기', 'hotelMap') : ''}
  </div>
  ${u.map && hasLL ? '<div id="hotelMap" class="map"></div>' : ''}
  <div class="grid two">${list.map(h => hotelCard(h, ctx)).join('') || empty('해당 지역 숙소가 없습니다')}</div>` : empty()}
  ${cmp.length ? `<a class="fab" href="#compare">비교 (${cmp.length})</a>` : ''}`;
}

// 숙소 비교 화면 (#compare): 열 = 숙소, 첫 열 고정
export const compare = {
  view() {
    const hs = cmpList().map(id => arrOf(H().hotels).find(h => h.id === id)), opt = planDateKey(S.doc);
    const head = `${backBtn('hotel', '숙소 목록')}<h2>숙소 비교</h2>`;
    if (!hs.length) return `${head}${empty('숙소 카드에서 "비교 담기"를 눌러 최대 3곳까지 담아 주세요')}`;
    const th = tallyMulti(S.doc?.votes?.hotel), area = h => arrOf(H().areas).find(a => a.key === h.area) || {};
    // best: 'min' | 'max' → 최저/최고 칸 초록
    const row = (label, val, best, fmt = v => esc(v ?? '-')) => {
      const vs = hs.map(val), nums = vs.filter(v => typeof v === 'number');
      const target = best && nums.length > 1 ? (best === 'min' ? Math.min(...nums) : Math.max(...nums)) : null;
      return `<tr><th>${esc(label)}</th>${vs.map(v => `<td class="${best ? 'n' : ''} ${target != null && v === target ? 'win' : ''}">${v == null || v === '' ? '<span class="muted">-</span>' : fmt(v)}</td>`).join('')}</tr>`;
    };
    const ph = h => arrOf(h.photos).map(x => safeUrl(x.u)).find(Boolean);
    return `${head}
    <p class="muted">초록 칸 = 가격 최저 / 평점 최고. 1인당·1박은 ${esc(dateLabel(opt))} 기준. 비교 목록은 이 기기에만 저장됩니다.</p>
    <div class="tscroll cmpwrap" data-keep="cmp"><table class="hcmp" style="--cols:${hs.length}"><thead>
      <tr><th></th>${hs.map(h => `<td>${ph(h) ? `<img src="${esc(ph(h))}" alt="" loading="lazy" onerror="this.remove()">` : ''}<b>${esc(h.name_ko || h.id)}</b><br>${btn('빼기', 'hotelCmp', { id: h.id }, 'small')}</td>`).join('')}</tr>
    </thead><tbody>
      ${row('지역', h => areaName(h.area))}
      ${row('평점', score, 'max', v => `<b>${esc(v)}</b>`)}
      ${row('침대', h => h.beds, null, v => esc(v))}
      ${row('객실', h => h.room_short || h.room)}
      ${row(`${dateLabel('A')} 3박`, h => tot(h, 'A'), 'min', won)}
      ${row(`${dateLabel('B')} 3박`, h => tot(h, 'B'), 'min', won)}
      ${row('1인당 (3박 합계)', h => (tot(h, opt) != null ? Math.round(tot(h, opt) / 3) : null), 'min', v => `<b>${won(v)}</b>`)}
      ${row('1박 (방 1개)', h => nightOf(h, opt), 'min', won)}
      ${row('지하철', h => h.metro)}
      ${row('푸둥공항까지', h => area(h).to_pvg)}
      ${row('훙차오역까지', h => area(h).to_hongqiao)}
      ${row('찜한 사람', h => names(th[h.id]))}
    </tbody></table></div>
    <div class="row">${hs.map(h => link(h.url, `${h.name_ko || h.id} 예약`, 'btn small')).join('')}</div>`;
  },
};

export const modal = {
  gallery: m => {
    const h = arrOf(H().hotels).find(x => x.id === m.id);
    return `<div class="row between"><b>${esc(h?.name_ko || '')}</b>${btn('닫기', 'closeModal', {}, 'primary')}</div>
      ${slider('g-' + m.id, h?.photos)}<p class="gal-empty">사진을 불러오지 못했습니다. 예약 링크에서 확인해 주세요.</p>`;
  },
};

export function after() {
  const u = U();
  if (!u.map) return;
  const pts = arrOf(H().hotels).filter(h => (u.area === 'all' || h.area === u.area) && (!u.own || ownBed(h)) && num(h.lat) != null && num(h.lng) != null)
    .map(h => ({ lat: h.lat, lng: h.lng, label: h.name_ko || h.id }));
  showMap('hotelMap', pts, false);
}

export const actions = {
  hotelSel: el => { U()[el.dataset.f] = el.value; render(true); },
  hotelOwn: () => { U().own = !U().own; render(true); },
  hotelMap: () => { U().map = !U().map; render(true); },
  hotelCmp: el => {
    const id = el.dataset.id, cur = cmpList();
    if (cur.includes(id)) saveCmp(cur.filter(x => x !== id));
    else if (cur.length >= 3) return toast('비교는 최대 3곳까지입니다. 하나를 빼고 담아 주세요');
    else saveCmp([...cur, id]);
    render(true);
  },
  hGallery: el => {
    S.ui.modal = { type: 'gallery', id: el.dataset.id };
    render(true);
    const box = document.querySelector('#modal .slides');
    if (box) box.scrollLeft = (+el.dataset.i || 0) * box.clientWidth;
  },
  voteArea: el => {
    const k = el.dataset.k, before = S.doc?.votes?.hotelArea?.[S.me] ?? null, after = before === k ? undefined : k;
    commit([{ path: ['votes', 'hotelArea', S.me], value: after }], { action: 'vote', target: `votes.hotelArea.${S.me}`, before, after: after ?? null, text: after ? `${jo(memberName(S.me), '가')} 숙소 지역 ${areaName(k)} 투표` : `${jo(memberName(S.me), '가')} 숙소 지역 투표 취소` });
  },
  voteHotel: el => {
    const id = el.dataset.id, before = S.doc?.votes?.hotel?.[S.me] || [], has = before.includes(id);
    const after = has ? before.filter(x => x !== id) : [...before, id];
    commit([{ path: ['votes', 'hotel', S.me], value: after }], { action: 'vote', target: `votes.hotel.${S.me}`, before, after, text: `${jo(memberName(S.me), '가')} 숙소 ${hotelName(id)} ${has ? '찜 취소' : '찜'}` });
  },
  decideArea: el => decide('hotelArea', el.dataset.k || null, alabel),
  decideHotel: el => decide('hotel', el.dataset.id || null, hlabel),
};
