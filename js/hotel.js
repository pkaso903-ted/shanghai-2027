import { list as arrOf, tally, tallyMulti, won, num, planDateKey, hotelOk, hotelTotal, hotelPer, md, jo, safeUrl } from './calc.js';
import { S, esc, empty, link, names, memberName, commentsBox, btn, badge, toast, info, fold, ic, slider, imgOk, hashParts, heart, avatars, photoBox, chip, sheetBtn, optSheet, rank } from './ui.js';
import { commit, render } from './app.js';
import { decide } from './date.js';
import { showMap } from './map.js';
import { mapLinks } from './place.js';

const H = () => S.data.hotels || {};
export const areaName = k => arrOf(H().areas).find(a => a.key === k)?.name || k;
export const hotelName = id => arrOf(H().hotels).find(h => h.id === id)?.name_ko || id;
const alabel = Object.assign(areaName, { title: '숙소 지역' });
const hlabel = Object.assign(hotelName, { title: '숙소' });
const U = () => (S.ui.hotel ||= { area: 'all', sort: 'pick', map: false, pick: false, value: false, near: false, own: false, bf: false, cancel: false });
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
const hname = h => h.name_ko || h.name_en || h.id;
const hhref = id => '#hotel/' + encodeURIComponent(id);
const near = h => h.area === 'bund' || (h.access?.bund?.how === '도보' && minTo(h, 'bund') <= 15);
// 켜고 끄는 칩: [이름, 화면 글자, 조건]
const FILTERS = [['pick', '추천', h => !!h.pick], ['value', '가성비', h => Array.isArray(h.good_for) && h.good_for.includes('가성비')], ['near', '와이탄·난징동루 가까움', near],
  ['own', '각자 침대', ownBed], ['bf', '조식 포함', withBreakfast], ['cancel', '무료취소', freeCancel]];
const SORTS = [['pick', '추천순'], ['price', '1인 가격 낮은 순'], ['rating', '평점 높은 순'], ['votes', '득표 많은 순']];

// 필터·정렬을 거친 목록 (카드·비교표·지도 공용). 값이 없는 숙소는 뒤로
function shown(th) {
  const u = U(), votes = rank('hotel', () => th), opt = optKey(), per = h => hotelPer(h, opt) ?? 1e12;
  const first = { pick: h => (h.pick ? 0 : 1), price: () => 0, rating: h => -(score(h) ?? -1), votes: h => -(votes[h.id]?.length || 0) }[u.sort];
  return okHotels()
    .filter(h => (u.area === 'all' || h.area === u.area) && FILTERS.every(([k, , test]) => !u[k] || test(h)))
    .sort((a, b) => first(a) - first(b) || per(a) - per(b));
}

function prevDiff(h, opt) {
  const p = num(h[`price${opt}_prev_krw`]), now = hotelTotal(h, opt);
  if (p == null || now == null || p === now) return '';
  return `<small>${md(H().prevCheckedAt) || '지난 조회'} 대비 <span class="${now > p ? 'up' : 'down'}">${now > p ? '▲' : '▼'}${won(Math.abs(now - p))}</span></small>`;
}

// 가장 가까운 관광지 (공항·기차역 제외)
function nearest(h) {
  const far = k => num(h.access[k].km) ?? minTo(h, k);
  const k = SPOTS.slice(0, 6).filter(([x]) => minTo(h, x) != null).sort((a, b) => far(a[0]) - far(b[0]))[0];
  return k ? `${k[1]} ${h.access[k[0]].how || ''} ${minTo(h, k[0])}분` : '';
}

function hotelCard(h, { opt, dec, th }) {
  const per = hotelPer(h, opt), total = hotelTotal(h, opt), fixed = dec.hotel === h.id, spot = nearest(h);
  const sub = [score(h) != null && `평점 ${rate(h)}`, h.area && areaName(h.area)].filter(Boolean).join(' · ');
  return `<article class="card pic hcard ${fixed ? 'hl' : ''}" data-hotel="${esc(h.id)}">
    ${photoBox(photo(h), hname(h), `<span class="ph-b">${fixed ? badge('확정', 'ok') : ''}${h.pick ? badge('추천', 'pri') : ''}</span>`)}
    ${heart('voteHotel', h.id, th[h.id], hname(h))}
    <div class="pic-b">
      <a class="ct stretch" href="${hhref(h.id)}">${esc(hname(h))}</a>
      ${sub ? `<p>${esc(sub)}</p>` : ''}
      ${spot ? `<p>${esc(spot)}</p>` : ''}
      <p>${per != null ? `1인 <b class="price">${won(per)}</b>${total != null ? ` <small>3박 총 ${won(total)}</small>` : ''}` : '<span class="muted">가격 없음</span>'}</p>
    </div>
    ${link(h.url, '트립닷컴에서 보기', 'btn', ic('out', 18))}
  </article>`;
}

function hotelTable(list, opt) {
  const mins = (h, k) => (minTo(h, k) != null ? `${h.access[k].how === '도보' ? '도보 ' : ''}${minTo(h, k)}` : none);
  const price = v => (v != null ? won(v) : none), text = v => (v ? esc(v) : none);
  return `<div class="tscroll" data-keep="htable"><table class="htable"><thead><tr>${['이름', '지역', '1인', '3박 총액', '평점', '침대', '와이탄(분)', '난징동루(분)', '무료취소'].map(x => `<th>${x}</th>`).join('')}</tr></thead>
    <tbody>${list.map(h => `<tr data-act="hotelGo" data-id="${esc(h.id)}"><td><a href="${hhref(h.id)}">${esc(hname(h))}</a></td><td>${esc(h.area ? areaName(h.area) : '')}</td>
      <td class="n">${price(hotelPer(h, opt))}</td><td class="n">${price(hotelTotal(h, opt))}</td><td class="n">${rate(h) ?? none}</td><td>${text(h.beds)}</td>
      <td class="n">${mins(h, 'bund')}</td><td class="n">${mins(h, 'nanjingE')}</td><td>${text(h.free_cancel)}</td></tr>`).join('')}</tbody></table></div>`;
}

export function view() {
  const areas = arrOf(H().areas), hotels = arrOf(H().hotels);
  if (!areas.length && !hotels.length) return empty();
  const u = U(), dec = S.doc?.decided || {}, th = tallyMulti(S.doc?.votes?.hotel), n = cmpList().length;
  const ok = okHotels(), noRoom = hotels.filter(h => !hotelOk(h)), list = shown(th), ctx = { opt: optKey(), dec, th };
  // 확정된 숙소는 필터와 상관없이 맨 위
  const pinned = ok.find(h => h.id === dec.hotel), gone = hotels.length && dec.hotel && !pinned ? noRoom.find(h => h.id === dec.hotel) || { id: dec.hotel, availability: '지금 숙소 자료에 없는 곳입니다' } : null;
  return `${ok.length ? `<div class="stick"><div class="chips" data-keep="hc">
      ${sheetBtn(SORTS.find(x => x[0] === u.sort)[1], 'hsort', {}, 'chip drop')}
      ${sheetBtn(u.area === 'all' ? '지역 선택' : areaName(u.area), 'harea', {}, 'chip drop ' + (u.area === 'all' ? '' : 'on'))}
      ${FILTERS.map(([k, l]) => chip(l, 'hotelChk', { f: k }, u[k])).join('')}</div></div>` : ''}
  ${gone ? `<div class="box warn"><b>확정된 숙소를 다시 정해 주세요: ${esc(gone.name_ko || gone.id)}</b><p>${esc(gone.availability || '3인 객실 없음')}</p>${btn('확정 해제', 'decideHotel', { id: '' }, 'danger')}</div>` : ''}
  <div class="two">${areas.length ? '<a class="btn" href="#hotel-areas">지역별 특징 보기</a>' : ''}${ok.length ? `<a class="btn" href="#hotel-compare">표로 비교${n ? ` (${n})` : ''}</a>` : ''}</div>
  ${ok.length ? `<p class="cnt">${list.length}곳</p>
  ${pinned ? hotelCard(pinned, ctx) : ''}${list.filter(h => h !== pinned).map(h => hotelCard(h, ctx)).join('')}
  ${list.length ? '' : empty('조건에 맞는 숙소가 없습니다')}` : empty()}
  ${noRoom.length ? fold(`3인 객실 없는 곳 ${noRoom.length}곳`, noRoom.map(h => `<div class="nr"><a class="menu-row" href="${hhref(h.id)}"><span class="one">${esc(hname(h))}</span>${ic('next', 20)}</a>${link(h.url, '트립닷컴', 'btn small', ic('out'))}</div>`).join(''), false, 'h:none') : ''}
  ${md(H().checkedAt || H().generated) ? `<p class="note">${md(H().checkedAt || H().generated)} 트립닷컴 조회 · 3명 객실 1개, 3박 기준</p>` : ''}`;
}

const cur = () => arrOf(H().hotels).find(h => String(h.id) === hashParts().param);
export const detail = {
  view() {
    const h = cur();
    if (!h) return empty('없는 숙소입니다');
    const opt = optKey(), fixed = S.doc?.decided?.hotel === h.id, ms = tallyMulti(S.doc?.votes?.hotel)[h.id], night = num(h[`night${opt}_krw`]), total = hotelTotal(h, opt);
    const spots = SPOTS.filter(([k]) => minTo(h, k) != null), map = mapLinks(h);
    const cell = (label, v) => `<div><small>${label}</small><b>${esc(v || '정보 없음')}</b></div>`;
    return `${slider(h.id, h.photos, 'hGallery')}
    <h2>${esc(hname(h))}</h2>
    ${h.name_en && h.name_en !== hname(h) ? `<p class="muted">${esc(h.name_en)}</p>` : ''}
    <p class="row">${fixed ? badge('확정', 'ok') : ''}${h.rating ? `${ic('star', 18)} 평점 ${esc(h.rating)}` : ''}${num(h.stars) != null ? ` · ${h.stars}성` : ''}</p>
    ${hotelOk(h) ? '' : `<div class="box warn"><b>3인 객실 없음</b><p>${esc(h.availability || '')}</p></div>`}
    ${hotelPer(h, opt) == null ? '' : `<section class="card pay"><p>1인 <b class="price">${won(hotelPer(h, opt))}</b></p>
      ${total != null ? `<p>3박 총액 <b>${won(total)}</b> ${prevDiff(h, opt)}</p>` : ''}${night != null ? `<p>1박 (방 1개) <b>${won(night)}</b></p>` : ''}</section>
      ${safeUrl(h.url) ? '<p class="note pay-n">트립닷컴 3/20~23 · 성인 3명 · 객실 1개 조건으로 열립니다. 가격은 바뀔 수 있어요.</p>' : ''}`}
    <section class="card"><h3>한눈에</h3><div class="tri">${cell('침대', h.beds)}${cell('조식', h.breakfast)}${cell('무료취소', h.free_cancel)}</div></section>
    ${h.pick ? `<div class="box good"><b>추천 이유</b><p>${esc(h.pick)}</p></div>` : ''}
    <section class="card"><h3>위치</h3>
      ${spots.length ? `<ul class="acc">${spots.map(([k, l]) => `<li><b>${l}</b><span>${esc(h.access[k].how)}</span><span class="n">${minTo(h, k)}분</span></li>`).join('')}</ul><p class="muted">직선거리로 계산한 대략치</p>` : ''}
      <div class="row">${map}</div></section>
    <section class="card"><h3>객실·주소</h3>${info([
      ['객실', h.room_short || h.room], ['상세', h.room !== h.room_short && h.room_short ? h.room : ''], ['지하철', h.metro], ['주소', h.address],
      ['중국어', h.name_zh], ['용도', (Array.isArray(h.good_for) ? h.good_for : []).join(', ')]])}</section>
    ${h.note ? `<section class="card"><h3>메모</h3><p>${esc(h.note)}</p></section>` : ''}
    <section class="card"><h3>찜한 사람</h3><p class="row">${ms ? `${avatars(ms)} ${esc(names(ms))}` : '<span class="muted">아직 없어요</span>'}</p></section>
    <section class="card"><h3>의견</h3>${commentsBox('hotel:' + h.id)}</section>
    <p class="note">${esc([H().note || h.price_source, h.pick && H().picks_note, h.photo_credit].filter(Boolean).join(' · '))}</p>`;
  },
  bar() {
    const h = cur();
    return h ? `${hotelOk(h) ? heart('voteHotel', h.id, tallyMulti(S.doc?.votes?.hotel)[h.id], hname(h)) : ''}${link(h.url, '트립닷컴에서 자세히 보기', 'btn primary grow')}${hotelOk(h) ? sheetBtn('더보기', 'hmore', { id: h.id }) : ''}` : '';
  },
};

// 지역별 특징 + 지역 투표 + 숙소 지도 (#hotel-areas)
export const areas = {
  view() {
    const as = arrOf(H().areas), dec = S.doc?.decided || {}, ta = tally(S.doc?.votes?.hotelArea), mine = S.doc?.votes?.hotelArea?.[S.me], u = U();
    if (!as.length) return empty();
    return `${okHotels().some(h => num(h.lat) != null && num(h.lng) != null) ? `${btn(u.map ? '지도 닫기' : '숙소 지도 보기', 'hotelMap', {}, 'wide')}${u.map ? '<div id="hotelMap" class="map"></div>' : ''}` : ''}
    ${as.map(a => `<section class="card ${dec.hotelArea === a.key ? 'hl' : ''}">
      <h3>${esc(a.name)} ${dec.hotelArea === a.key ? badge('확정', 'ok') : ''}</h3>
      ${a.pros?.length ? `<div class="box good"><b>장점</b>${li(a.pros)}</div>` : ''}${a.cons?.length ? `<div class="box warn"><b>단점</b>${li(a.cons)}</div>` : ''}
      ${fold('교통·가격대', info([['지하철', a.metro], ['푸둥공항', a.to_pvg], ['훙차오역', a.to_hongqiao], ['가격대', a.price_level], ['추천', a.best_for]]), false, 'ha:' + a.key)}
      <p class="row">${ta[a.key]?.length || 0}표 ${avatars(ta[a.key])}</p>
      <div class="row">${btn(mine === a.key ? '투표 취소' : '이 지역에 투표', 'voteArea', { k: a.key }, 'grow ' + (mine === a.key ? 'on' : 'primary'))}
        ${dec.hotelArea === a.key ? btn('확정 해제', 'decideArea', { k: '' }, 'danger') : btn('확정', 'decideArea', { k: a.key })}</div>
    </section>`).join('')}`;
  },
  after() {
    if (!U().map) return;
    showMap('hotelMap', okHotels().filter(h => num(h.lat) != null && num(h.lng) != null).map(h => ({ lat: h.lat, lng: h.lng, label: hname(h) })), false);
  },
};

// 표로 비교 (#hotel-compare): 담은 곳(최대 3)은 세로 비교, 아래에 목록 전체 표
export const compare = {
  view() {
    const hs = cmpList().map(id => arrOf(H().hotels).find(h => h.id === id)), opt = optKey();
    const th = tallyMulti(S.doc?.votes?.hotel), rows = shown(th);
    const u = U(), on = [u.area !== 'all' && areaName(u.area), ...FILTERS.filter(([k]) => u[k]).map(x => x[1])].filter(Boolean);
    const filt = on.length ? `<div class="row between"><span>적용 중: ${esc(on.join(', '))}</span>${btn('필터 해제', 'hotelReset')}</div>` : '';
    const table = filt + (rows.length ? `<h3>숙소 목록 <small>${rows.length}곳 · 줄을 누르면 상세</small></h3>${hotelTable(rows, opt)}` : empty(okHotels().length ? '조건에 맞는 숙소가 없습니다' : undefined));
    if (!hs.length) return `${table}<p class="note">숙소 상세의 "더보기"에서 비교 담기를 누르면 최대 3곳을 나란히 볼 수 있어요.</p>`;
    const area = h => arrOf(H().areas).find(a => a.key === h.area) || {};
    // best: 'min' | 'max' → 최저/최고 칸 초록
    const row = (label, val, best, fmt = v => esc(v ?? '-')) => {
      const vs = hs.map(val), nums = vs.filter(v => typeof v === 'number');
      const target = best && nums.length > 1 ? (best === 'min' ? Math.min(...nums) : Math.max(...nums)) : null;
      return `<tr><th>${esc(label)}</th>${vs.map(v => `<td class="${best ? 'n' : ''} ${target != null && v === target ? 'win' : ''}">${v == null || v === '' ? '<span class="muted">-</span>' : fmt(v)}</td>`).join('')}</tr>`;
    };
    return `<h3>담은 곳 비교 <small>${hs.length}곳</small></h3>
    <div class="tscroll cmpwrap" data-keep="cmp"><table class="hcmp" style="--cols:${hs.length}"><thead>
      <tr><th></th>${hs.map(h => `<td>${photo(h) && imgOk(photo(h)) ? `<img src="${esc(photo(h))}" alt="" loading="lazy" onerror="window.__slideErr(this)">` : ''}<a href="${hhref(h.id)}">${esc(hname(h))}</a>${btn('빼기', 'hotelCmp', { id: h.id })}</td>`).join('')}</tr>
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
      ${row('예약', h => link(h.url, '예약 페이지', 'btn'), null, v => v)}
    </tbody></table></div>
    ${table}<p class="note">초록 칸 = 가격 최저 / 평점 최고. 담은 목록은 이 기기에만 저장됩니다.</p>`;
  },
};

export const modal = {
  gallery: m => {
    const h = arrOf(H().hotels).find(x => x.id === m.id);
    return `<div class="row between"><b>${esc(h?.name_ko || '')}</b>${btn('닫기', 'closeModal', {}, 'primary')}</div>
      ${slider('g-' + m.id, h?.photos)}<p class="gal-empty">사진을 불러오지 못했습니다. 트립닷컴에서 확인해 주세요.</p>`;
  },
  hsort: () => optSheet('정렬', SORTS, U().sort, 'hotelSet', 'sort'),
  harea: () => optSheet('지역', [['all', '전체 지역'], ...arrOf(H().areas).map(a => [a.key, a.name])], U().area, 'hotelSet', 'area'),
  hmore: m => {
    const h = arrOf(H().hotels).find(x => x.id === m.id), inCmp = cmpList().includes(m.id);
    return `<h2>${esc(h ? hname(h) : '')}</h2><div class="opts">
      ${S.doc?.decided?.hotel === m.id ? btn('확정 해제', 'decideHotel', { id: '' }, 'danger') : btn('이 숙소로 확정', 'decideHotel', { id: m.id }, 'primary')}
      ${btn(inCmp ? '비교에서 빼기' : '비교 담기', 'hotelCmp', { id: m.id })}
      <a class="btn" href="#hotel-compare">표로 비교 보기</a></div>${btn('닫기', 'closeModal', {}, 'wide')}`;
  },
};

export const actions = {
  hotelReset: () => { const u = U(); u.area = 'all'; for (const [k] of FILTERS) u[k] = false; render(true); },
  hotelSet: el => { S.ui.rank = null; U()[el.dataset.f] = el.dataset.v; S.ui.modal = null; render(true); scrollTo(0, 0); },
  hotelChk: el => { const u = U(); u[el.dataset.f] = !u[el.dataset.f]; render(true); scrollTo(0, 0); },
  hotelGo: el => { location.hash = hhref(el.dataset.id); },
  hotelMap: () => { U().map = !U().map; render(true); },
  hotelCmp: el => {
    const id = el.dataset.id, cur = cmpList();
    if (cur.includes(id)) saveCmp(cur.filter(x => x !== id));
    else if (cur.length >= 3) return toast('비교는 최대 3곳까지입니다. 하나를 빼고 담아 주세요');
    else saveCmp([...cur, id]);
    toast(cur.includes(id) ? '비교에서 뺐습니다' : '비교에 담았습니다');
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
  decideHotel: el => { decide('hotel', el.dataset.id || null, hlabel); if (S.ui.modal?.type === 'hmore') { S.ui.modal = null; render(true); } },
};
