import { list as arrOf, tally, tallyMulti, won, num, planDateKey, hotelOk, hotelTotal, hotelPer, md, jo, safeUrl } from './calc.js';
import { S, esc, empty, link, names, memberName, commentsBox, btn, badge, toast, info, fold, ic, slider, imgOk, backBtn } from './ui.js';
import { commit, render } from './app.js';
import { decide } from './date.js';
import { showMap } from './map.js';

const H = () => S.data.hotels || {};
export const areaName = k => arrOf(H().areas).find(a => a.key === k)?.name || k;
export const hotelName = id => arrOf(H().hotels).find(h => h.id === id)?.name_ko || id;
const alabel = Object.assign(areaName, { title: '숙소 지역' });
const hlabel = Object.assign(hotelName, { title: '숙소' });
const U = () => (S.ui.hotel ||= { area: 'all', sort: 'pick', map: false, own: false, cancel: false, bf: false, open: {} });
const optKey = () => planDateKey(S.data.dateCompare, S.data.flights);
const okHotels = () => arrOf(H().hotels).filter(hotelOk);
const ownBed = h => (typeof h.own_bed === 'boolean' ? h.own_bed : /각자/.test(h.beds || ''));
const freeCancel = h => String(h.free_cancel ?? '').includes('무료 취소');
const withBreakfast = h => { const b = String(h.breakfast ?? ''); return b.includes('포함') && !b.includes('불포함'); };
const li = arr => (Array.isArray(arr) && arr.length ? `<ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '');

const CMP_KEY = 'sh27-hotel-compare';
const cmpIds = () => { try { const v = JSON.parse(localStorage.getItem(CMP_KEY) || '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; } };
const saveCmp = v => { try { localStorage.setItem(CMP_KEY, JSON.stringify(v)); } catch {} S.ui.cmp = v; };
const cmpList = () => { const hs = okHotels(); return (S.ui.cmp || cmpIds()).filter(id => hs.some(h => h.id === id)).slice(0, 3); };
const score = h => { const n = parseFloat(h.rating); return Number.isFinite(n) ? n : null; };
const rate = h => (score(h) != null ? score(h).toFixed(1) : null);
const photo = h => arrOf(h.photos).map(x => safeUrl(x.u)).find(Boolean);
const SPOTS = [['bund', '와이탄'], ['nanjingE', '난징동루'], ['yuyuan', '예원'], ['xintiandi', '신톈디'], ['jingan', '징안사'], ['lujiazui', '루자쭈이'], ['hongqiao_station', '훙차오역'], ['pvg', '푸둥공항']];
const minTo = (h, k) => num(h.access?.[k]?.m);
const none = '<span class="muted">-</span>';

// 필터·정렬을 거친 목록 (카드·비교표·지도 공용). 값이 없는 숙소는 뒤로
function shown(th) {
  const u = U(), opt = optKey(), per = h => hotelPer(h, opt) ?? 1e12;
  const first = { pick: h => (h.pick ? 0 : 1), price: () => 0, rating: h => -(score(h) ?? -1), votes: h => -(th[h.id]?.length || 0) }[u.sort];
  return okHotels()
    .filter(h => (u.area === 'all' || h.area === u.area) && (!u.own || ownBed(h)) && (!u.cancel || freeCancel(h)) && (!u.bf || withBreakfast(h)))
    .sort((a, b) => first(a) - first(b) || per(a) - per(b));
}

function prevDiff(h, opt) {
  const p = num(h[`price${opt}_prev_krw`]), now = hotelTotal(h, opt);
  if (p == null || now == null || p === now) return '';
  return `<small>${md(H().prevCheckedAt) || '지난 조회'} 대비 <span class="${now > p ? 'up' : 'down'}">${now > p ? '▲' : '▼'}${won(Math.abs(now - p))}</span></small>`;
}

function hotelDetail(h, { opt, dec, cmp }) {
  const inCmp = cmp.includes(h.id), ncm = Object.keys(S.doc?.comments?.['hotel:' + h.id] || {}).length;
  const spots = SPOTS.filter(([k]) => minTo(h, k) != null);
  return `<div class="hx">
    ${slider(h.id, h.photos, 'hGallery')}
    ${h.name_en || h.name_zh ? `<small>${esc([h.name_en, h.name_zh].filter(Boolean).join(' · '))}</small>` : ''}
    ${info([
      ['객실', [h.room_short && esc(h.room_short), h.room && h.room !== h.room_short && (h.room_short ? `<small>${esc(h.room)}</small>` : esc(h.room))].filter(Boolean).join('<br>'), { html: true }],
      ['등급', num(h.stars) != null ? h.stars + '성' : ''], ['평점', h.rating],
      ['1박(방 1개)', num(h[`night${opt}_krw`]) != null ? won(h[`night${opt}_krw`]) : ''],
      ['조식', h.breakfast], ['무료취소', h.free_cancel], ['지하철', h.metro], ['주소', h.address], ['메모', h.note],
    ])}
    ${spots.length ? `<h4>이동 시간</h4><table class="acc"><thead><tr><th>장소</th><th>방법</th><th>분</th></tr></thead><tbody>${spots.map(([k, l]) => `<tr><td>${l}</td><td>${esc(h.access[k].how)}</td><td>${minTo(h, k)}분</td></tr>`).join('')}</tbody></table><small class="muted">직선거리로 계산한 대략치</small>` : ''}
    ${h.price_source || h.photo_credit ? `<p><small>${esc([h.price_source, h.photo_credit].filter(Boolean).join(' · '))}</small></p>` : ''}
    <div class="card-f row">
      ${link(h.url, '예약 링크', 'btn small')}
      ${btn(inCmp ? '비교 빼기' : '비교 담기', 'hotelCmp', { id: h.id }, 'small ' + (inCmp ? 'on' : ''))}
      ${dec.hotel === h.id ? btn('확정 해제', 'decideHotel', { id: '' }, 'danger small') : btn('확정', 'decideHotel', { id: h.id }, 'small')}
    </div>
    ${fold(`의견 ${ncm}`, commentsBox('hotel:' + h.id), false, 'cm:hotel:' + h.id)}
  </div>`;
}

function hotelCard(h, ctx) {
  const { opt, dec, th, myH } = ctx, open = !!U().open[h.id], per = hotelPer(h, opt), total = hotelTotal(h, opt), src = photo(h), ms = th[h.id];
  return `<div class="card hcard ${open ? 'open' : ''} ${dec.hotel === h.id ? 'hl' : ''}" data-hotel="${esc(h.id)}">
    <div class="hs" data-act="hotelOpen" data-id="${esc(h.id)}">
      <div class="hs-l">${src && imgOk(src) ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="window.__slideErr(this)">` : ''}
        ${btn(`${myH.includes(h.id) ? '찜함' : '찜'} ${ms?.length || 0}`, 'voteHotel', { id: h.id }, 'small heart ' + (myH.includes(h.id) ? 'on' : ''))}</div>
      <div class="hs-r">
        <button type="button" class="hname" aria-expanded="${open}">${dec.hotel === h.id ? badge('확정', 'ok') : ''}${esc(h.name_ko || h.name_en || h.id)}</button>
        <div>${per != null ? `<b class="hprice">${won(per)}</b> <small>1인</small>` : '<span class="muted">가격 없음</span>'}${score(h) != null ? ` <span class="hrate">${ic('star')}${rate(h)}</span>` : ''}</div>
        ${total != null ? `<small>3박 총 ${won(total)}</small>` : ''} ${prevDiff(h, opt)}
        ${h.beds ? `<small class="hbeds ${ownBed(h) ? 'own' : ''}">${ic('bed')}${esc(h.beds)}</small>` : ''}
      </div>
      <div class="hs-b">
        ${h.pick ? `<span class="badge ok hpick">추천 · ${esc(h.pick)}</span>` : ''}
        <div class="hchips">${h.area ? badge(areaName(h.area), 'pri') : ''}${(Array.isArray(h.good_for) ? h.good_for : []).map(x => badge(x)).join('')}</div>
        ${h.access_note || ms ? `<div class="hline"><small>${esc(h.access_note)}</small>${ms ? `<small class="hwho">찜: ${esc(names(ms))}</small>` : ''}</div>` : ''}
      </div>
    </div>
    ${open ? hotelDetail(h, ctx) : ''}
  </div>`;
}

function hotelTable(list, opt) {
  const near = (h, k) => (minTo(h, k) != null ? `${h.access[k].how === '도보' ? '도보 ' : ''}${minTo(h, k)}` : none);
  const price = v => (v != null ? won(v) : none), text = v => (v ? esc(v) : none);
  return `<div class="tscroll" data-keep="htable"><table class="htable"><thead><tr>${['이름', '지역', '1인', '3박 총액', '평점', '침대', '와이탄(분)', '난징동루(분)', '무료취소'].map(x => `<th>${x}</th>`).join('')}</tr></thead>
    <tbody>${list.map(h => `<tr data-act="hotelGo" data-id="${esc(h.id)}"><td><button type="button">${esc(h.name_ko || h.name_en || h.id)}</button></td><td>${esc(h.area ? areaName(h.area) : '')}</td>
      <td class="n">${price(hotelPer(h, opt))}</td><td class="n">${price(hotelTotal(h, opt))}</td><td class="n">${rate(h) ?? none}</td><td>${text(h.beds)}</td>
      <td class="n">${near(h, 'bund')}</td><td class="n">${near(h, 'nanjingE')}</td><td>${text(h.free_cancel)}</td></tr>`).join('')}</tbody></table></div>`;
}

export function view() {
  const areas = arrOf(H().areas), hotels = arrOf(H().hotels);
  if (!areas.length && !hotels.length) return `<h2>숙소</h2>${empty()}`;
  const u = U(), dec = S.doc?.decided || {}, opt = optKey();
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

  const ok = okHotels(), noRoom = hotels.filter(h => !hotelOk(h)), list = shown(th);
  const hasLL = ok.some(h => num(h.lat) != null && num(h.lng) != null);
  const ctx = { opt, dec, th, myH, cmp };
  // 확정된 숙소는 필터와 상관없이 맨 위
  const pinned = ok.find(h => h.id === dec.hotel), gone = hotels.length && dec.hotel && !pinned ? noRoom.find(h => h.id === dec.hotel) || { id: dec.hotel, availability: '지금 숙소 자료에 없는 곳입니다' } : null;
  const chk = (f, l) => `<label class="chk"><input type="checkbox" data-act="hotelChk" data-f="${f}" ${u[f] ? 'checked' : ''}>${l}</label>`;

  return `<h2>숙소</h2>
  ${H().generated || H().checkedAt ? `<p class="muted">조회일 ${esc(H().checkedAt || H().generated)}${H().note ? ' · ' + esc(H().note) : ''}</p>` : ''}
  ${H().picks_note ? `<p class="muted">${esc(H().picks_note)}</p>` : ''}
  ${gone ? `<div class="box warn"><b>확정된 숙소를 다시 정해 주세요: ${esc(gone.name_ko || gone.id)}</b><p>${esc(gone.availability || '3인 객실 없음')}</p>${btn('확정 해제', 'decideHotel', { id: '' }, 'danger small')}</div>` : ''}
  ${ok.length ? `<div class="card row">
    <select data-change="hotelSel" data-f="area" aria-label="지역 필터"><option value="all">전체 지역</option>${areas.map(a => `<option value="${esc(a.key)}"${u.area === a.key ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select>
    <select data-change="hotelSel" data-f="sort" aria-label="정렬">${[['pick', '추천순'], ['price', '1인 가격 낮은 순'], ['rating', '평점 높은 순'], ['votes', '득표 많은 순']].map(([v, l]) => `<option value="${v}"${u.sort === v ? ' selected' : ''}>${l}</option>`).join('')}</select>
    ${chk('own', '각자 침대만')}${chk('cancel', '무료취소만')}${chk('bf', '조식 포함만')}
    ${hasLL ? btn(u.map ? '지도 닫기' : '지도 보기', 'hotelMap') : ''}
  </div>
  ${u.map && hasLL ? '<div id="hotelMap" class="map"></div>' : ''}
  <h3>숙소 후보 <small>${list.length}곳</small></h3>
  ${list.length ? fold(`비교표 <small>${list.length}곳 · 줄을 누르면 해당 숙소로</small>`, hotelTable(list, opt), matchMedia('(min-width: 640px)').matches, 'h:table') : ''}
  <div class="grid two hgrid">${pinned ? hotelCard(pinned, ctx) : ''}${list.filter(h => h !== pinned).map(h => hotelCard(h, ctx)).join('')}</div>
  ${list.length ? '' : empty('조건에 맞는 숙소가 없습니다')}` : empty()}
  ${areas.length ? fold(`지역별 특징 보기 (${areas.length}곳)`, `<div class="grid two">${areaCards}</div>`, false, 'h:areas') : ''}
  ${noRoom.length ? fold(`3인 객실 없는 곳 ${noRoom.length}곳`, noRoom.map(h => `<div class="log-item"><div class="t"><b>${esc(h.name_ko || h.name_en || h.id)}</b><br><small>${esc(h.availability || '3인 객실 없음')}</small></div>${link(h.url, '예약 링크', 'btn small')}</div>`).join(''), false, 'h:none') : ''}
  ${H().photoNote ? `<p class="muted">${esc(H().photoNote)}</p>` : ''}
  ${cmp.length ? `<a class="fab" href="#compare">비교 (${cmp.length})</a>` : ''}`;
}

// 숙소 비교 화면 (#compare): 열 = 숙소, 첫 열 고정
export const compare = {
  view() {
    const hs = cmpList().map(id => arrOf(H().hotels).find(h => h.id === id)), opt = optKey();
    const head = `${backBtn('hotel', '숙소 목록')}<h2>숙소 비교</h2>`;
    if (!hs.length) return `${head}${empty('숙소 카드에서 "비교 담기"를 눌러 최대 3곳까지 담아 주세요')}`;
    const th = tallyMulti(S.doc?.votes?.hotel), area = h => arrOf(H().areas).find(a => a.key === h.area) || {};
    // best: 'min' | 'max' → 최저/최고 칸 초록
    const row = (label, val, best, fmt = v => esc(v ?? '-')) => {
      const vs = hs.map(val), nums = vs.filter(v => typeof v === 'number');
      const target = best && nums.length > 1 ? (best === 'min' ? Math.min(...nums) : Math.max(...nums)) : null;
      return `<tr><th>${esc(label)}</th>${vs.map(v => `<td class="${best ? 'n' : ''} ${target != null && v === target ? 'win' : ''}">${v == null || v === '' ? '<span class="muted">-</span>' : fmt(v)}</td>`).join('')}</tr>`;
    };
    return `${head}
    <p class="muted">초록 칸 = 가격 최저 / 평점 최고. 비교 목록은 이 기기에만 저장됩니다.</p>
    <div class="tscroll cmpwrap" data-keep="cmp"><table class="hcmp" style="--cols:${hs.length}"><thead>
      <tr><th></th>${hs.map(h => `<td>${photo(h) ? `<img src="${esc(photo(h))}" alt="" loading="lazy" onerror="this.remove()">` : ''}<b>${esc(h.name_ko || h.id)}</b><br>${btn('빼기', 'hotelCmp', { id: h.id }, 'small')}</td>`).join('')}</tr>
    </thead><tbody>
      ${row('지역', h => areaName(h.area))}
      ${row('평점', score, 'max', v => `<b>${v.toFixed(1)}</b>`)}
      ${row('침대', h => h.beds, null, v => esc(v))}
      ${row('객실', h => h.room_short || h.room)}
      ${row('3박 총액', h => hotelTotal(h, opt), 'min', won)}
      ${row('1인당 (3박 합계)', h => hotelPer(h, opt), 'min', v => `<b>${won(v)}</b>`)}
      ${row('1박 (방 1개)', h => num(h[`night${opt}_krw`]), 'min', won)}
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
  const pts = shown(tallyMulti(S.doc?.votes?.hotel)).filter(h => num(h.lat) != null && num(h.lng) != null)
    .map(h => ({ lat: h.lat, lng: h.lng, label: h.name_ko || h.id }));
  showMap('hotelMap', pts, false);
}

// 다시 그리면 사라지는 키보드 포커스를 해당 카드 이름으로 돌려놓는다
function focusCard(id) {
  const card = [...document.querySelectorAll('.hcard')].find(c => c.dataset.hotel === id);
  card?.querySelector('.hname').focus({ preventScroll: true });
  return card;
}

export const actions = {
  hotelSel: el => { U()[el.dataset.f] = el.value; render(true); },
  hotelChk: el => { const u = U(); u[el.dataset.f] = !u[el.dataset.f]; render(true); },
  hotelOpen: el => { const { id } = el.dataset, o = U().open; o[id] = !o[id]; render(true); focusCard(id); },
  hotelGo: el => {
    const { id } = el.dataset;
    U().open[id] = true;
    render(true);
    focusCard(id)?.scrollIntoView();
  },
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
