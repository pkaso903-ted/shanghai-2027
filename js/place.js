import { ratingText, ratingScore, num, safeUrl, MEMBER_IDS, DAYS, list, jo, splitSchedule, sentences } from './calc.js';
import { S, esc, empty, link, memberName, names, commentsBox, btn, badge, avatars, heart, photoBox, chip, sheetBtn, optSheet, rank, dv, clearDrafts, toast, info, prose, hlWarn, fold, ic, hashParts } from './ui.js';
import { showMap } from './map.js';
import { commit, canWrite, render, replaceTo } from './app.js';
import { addToDay, dayLabel } from './plan.js';
import { areas, areaCard } from './area.js';
import * as store from './store.js';

export const CATS = [['all', '전체'], ['food', '먹거리'], ['sight', '관광'], ['night', '야경·공연'], ['daytrip', '근교'], ['shopping', '쇼핑'], ['nightlife', '밤놀이'], ['massage', '마사지']];
export const catName = k => CATS.find(c => c[0] === k)?.[1] || k || '기타';

// 데이터 장소 + 직접 추가한 장소를 같은 모양으로
export function allPlaces() {
  const base = Array.isArray(S.data.places) ? S.data.places.filter(p => p && typeof p === 'object' && p.id) : [];
  const custom = Object.entries(S.doc?.customPlaces || {}).map(([id, c]) => ({
    id, cat: c.cat, sub: '', name_ko: c.name, area: c.area, oneliner: c.memo, sources: c.url ? [c.url] : [], custom: true, by: c.by,
  }));
  return [...base, ...custom];
}
export const placeById = id => allPlaces().find(p => p.id === id);
export const inCatOf = (p, k) => k === 'all' || p.cat === k || (Array.isArray(p.tags) && p.tags.includes(k));
const U = () => (S.ui.place ||= { cat: 'all', sub: '', area: '', q: '', sort: 'likes', find: false });
const likesOf = id => MEMBER_IDS.filter(m => S.doc?.likes?.[id]?.[m]);

export function mapLinks(p) {
  const name = p.name_zh || p.name_ko || '';
  const hasLL = num(p.lat) != null && num(p.lng) != null;
  const amap = hasLL ? `https://uri.amap.com/marker?position=${p.lng},${p.lat}&name=${encodeURIComponent(name)}` : `https://uri.amap.com/search?keyword=${encodeURIComponent(name)}`;
  const g = hasLL ? `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.name_en || name)}`;
  return name ? `${link(amap, '고덕지도', 'btn')} ${link(p.map_url, '구글 지도에서 보기', 'btn') || link(g, '구글지도', 'btn')}` : '';
}
// 로컬 사진 경로만 허용 (photos/...)
export const localPhoto = f => (typeof f === 'string' && /^[\w./-]+$/.test(f) && !f.includes('..') ? f : '');
const photoLabel = p => p.photoLabel || (p.photoGeneric ? '참고 사진(음식 종류)' : '');
export const detailOf = id => {
  const d = S.data.details, v = d && typeof d === 'object' && !Array.isArray(d) ? d[id] : null;
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
};
const strs = a => (Array.isArray(a) ? a.filter(x => typeof x === 'string' && x.trim()) : typeof a === 'string' && a.trim() ? [a] : []);
const has = v => v != null && v !== '';
const txt = v => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const fmtMin = m => (m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`);

export const pname = p => String(p.name_ko || p.name_en || p.id);
// 목록 카드: 사진(있으면) + 이름 / 분류·지역 / 한 줄 / 찜
export function placeCard(p) {
  const ph = localPhoto(p.photo), lab = photoLabel(p), ms = likesOf(p.id);
  return `<article class="card pic pcard">
    ${ph ? photoBox(ph, pname(p), lab ? `<span class="ph-l"><span class="badge dark">${esc(lab)}</span></span>` : '') : ''}
    <div class="pic-b">
      <a class="ct one stretch" href="#place/${esc(encodeURIComponent(p.id))}">${esc(pname(p))}</a>
      <p class="one">${esc([catName(p.cat), p.area].filter(Boolean).join(' · '))}</p>
      ${p.oneliner ? `<p class="one">${esc(p.oneliner)}</p>` : ''}
      <div class="pc-f">${heart('like', p.id, ms, pname(p))}${avatars(ms)}</div>
    </div>
  </article>`;
}

// 다른 장소 이름이 글에 나오면 상세 링크로
const reEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function linkPlaces(t, self) {
  const names = new Map();
  for (const p of allPlaces()) {
    if (p.id === self) continue;
    const ko = String(p.name_ko || ''), inner = ko.match(/\(([^)]+)\)/)?.[1];
    for (const n of [ko, ko.replace(/\s*\([^)]*\)/g, ''), inner, p.name_zh]) { const k = String(n || '').trim(); if (k.length >= 2 && !names.has(k)) names.set(k, p.id); }
  }
  if (!names.size) return hlWarn(t);
  const re = new RegExp([...names.keys()].sort((a, b) => b.length - a.length).map(reEsc).join('|'), 'g');
  let out = '', last = 0;
  for (const m of t.matchAll(re)) {
    out += hlWarn(t.slice(last, m.index)) + `<a href="#place/${esc(encodeURIComponent(names.get(m[0])))}">${esc(m[0])}</a>`;
    last = m.index + m[0].length;
  }
  return out + hlWarn(t.slice(last));
}
// 긴 글: "하루 일정 예시"는 시간표로, 나머지는 문장마다 줄바꿈
export function richText(t) {
  const sc = splitSchedule(t);
  if (!sc) return `<p>${prose(t)}</p>`;
  return `${sc.before ? `<p>${prose(sc.before)}</p>` : ''}
    <h4>하루 일정 예시</h4>
    <table class="sched"><tbody>${sc.rows.map(r => `<tr><td class="tm">${esc(r.time)}</td><td>${hlWarn(r.what)}</td></tr>`).join('')}</tbody></table>
    ${sc.after ? `<p>${prose(sc.after)}</p>` : ''}`;
}
// 기사용 큰 글씨에서는 한국어 괄호 설명을 뺀다
const zhClean = a => txt(a).replace(/\s*\([^)]*[가-힣][^)]*\)/g, '').trim();
// 휴무 문구는 길 수 있어 배지 대신 본문으로 (실제 휴무·불가 표현이 있을 때만 빨간 배지 앞에)
const closedHtml = c => (/휴무|휴관|휴원|휴점|휴업|폐업|불가|문 닫/.test(c) && !/연중무휴|^없음|표기 없음/.test(c) ? `${badge('휴무 주의', 'bad')} ${hlWarn(c)}` : hlWarn(c));
const needBook = b => /필수|필요|권장|사전 예매|예약하/.test(b) && !/불필요|필요 없/.test(b);

const cur = () => placeById(hashParts().param);
export const detail = { view: detailView, after: detailAfter, bar: () => { const p = cur(); return p ? heart('like', p.id, likesOf(p.id), pname(p)) + sheetBtn('일정에 넣기', 'addPlan', { id: p.id }, 'primary grow') : ''; } };
function detailView() {
  const base = cur(), id = base?.id;
  if (!base) return empty('없는 장소입니다');
  const d = detailOf(id), sources = [...new Set([...strs(base.sources), ...strs(d.sources)])].filter(safeUrl);
  const ph = localPhoto(base.photo), lab = photoLabel(base);
  const book = txt(d.booking) || (base.reservation === true ? '필요' : base.reservation === false ? '불필요' : txt(base.reservation));
  const hours = txt(d.hours) || txt(base.hours), closed = txt(d.closed) || txt(base.closed);
  const glance = info([
    ['카테고리', [catName(base.cat), base.sub].filter(Boolean).join(' · ')],
    ['지역', base.area], ['지점', base.branch], ['평점', ratingText(base.rating)],
    ['1인 예산', has(txt(d.per_person_cny)) ? `${txt(d.per_person_cny)}위안` : has(base.price_cny) ? `약 ${base.price_cny}위안` : ''],
    ['입장료', txt(d.ticket) ? hlWarn(d.ticket) : has(base.ticket_cny) ? esc(`${base.ticket_cny}위안`) : '', { html: true }],
    ['소요 시간', txt(d.time_needed) || (num(base.duration_min) != null ? `약 ${fmtMin(base.duration_min)}` : '')],
    ['운영시간', hours && hlWarn(hours), { html: true }],
    ['휴무', closed && closedHtml(closed), { html: true }],
    ['예약', book && (needBook(book) ? `${badge('예약 필요', 'warn')} ${hlWarn(book)}` : hlWarn(book)), { html: true }],
    ['대기', txt(d.wait) ? hlWarn(d.wait) : txt(base.queue) && esc(base.queue), { html: true }],
    ['추천 시간', txt(d.best_time) || txt(base.best_time)], ['추가한 사람', base.custom ? memberName(base.by) : ''], ['추천 대상', txt(d.good_for)], ['복장', txt(d.dress_code)], ['최소 금액', txt(d.min_spend)],
  ]);
  const hl = list(d.highlights), menu = list(d.menu), must = strs(base.must_order);
  const sub = [['즐기는 법', d.how_to_enjoy], ['사진 포인트', d.photo_spot], ['주문 방법', d.how_to_order], ['결제', d.pay], ['팁', base.tips]].filter(([, v]) => txt(v));
  const access = [d.access, base.transport].map(txt).filter(Boolean);
  const addr = txt(d.address_zh), cautions = strs(d.cautions);
  const pair = [['같이 가기', d.pair_with], ['근처', d.nearby]].filter(([, v]) => txt(v));
  const likes = likesOf(id), hasLL = num(base.lat) != null && num(base.lng) != null;
  return `<article class="pdetail">
    ${ph ? `<div class="hero-ph">${photoBox(ph, pname(base), lab ? `<span class="ph-l"><span class="badge dark">${esc(lab)}</span></span>` : '')}</div>` : ''}
    <h2>${esc(pname(base))}</h2>
    ${base.name_zh ? `<p class="zh" lang="zh">${esc(base.name_zh)} ${btn('중국어 크게', 'zhBig', { id })}</p>` : ''}
    ${base.name_en ? `<p class="muted">${esc(base.name_en)}</p>` : ''}
    ${base.oneliner ? `<p class="lead">${esc(base.oneliner)}</p>` : ''}
    ${glance ? `<section class="card"><h3>한눈에</h3>${glance}</section>` : ''}
    ${txt(d.intro) || has(base.evidence) ? `<section class="card"><h3>소개</h3>${txt(d.intro) ? `<p>${prose(d.intro)}</p>` : ''}${has(base.evidence) ? `<p class="muted">인기 근거: ${esc(base.evidence)}</p>` : ''}</section>` : ''}
    ${hl.length ? `<section class="card"><h3>볼거리</h3><ol class="numl">${hl.map(h => `<li><b>${esc(h.t)}</b>${txt(h.d) ? `<br><span>${hlWarn(h.d)}</span>` : ''}</li>`).join('')}</ol></section>` : ''}
    ${menu.length ? `<section class="card"><h3>대표 메뉴</h3><div class="tscroll"><table class="menu"><thead><tr><th>메뉴</th><th class="r">가격<small>(위안)</small></th><th>설명</th></tr></thead><tbody>
      ${menu.map(m => `<tr><td><b>${esc(m.name)}</b>${txt(m.zh) ? `<br><small lang="zh">${esc(m.zh)}</small>` : ''}</td><td class="r">${txt(m.price_cny) ? hlWarn(m.price_cny) : '-'}</td><td>${hlWarn(txt(m.desc))}</td></tr>`).join('')}
    </tbody></table></div></section>` : must.length ? `<section class="card"><h3>대표 메뉴</h3><ul>${must.map(m => `<li>${esc(m)}</li>`).join('')}</ul></section>` : ''}
    ${sub.length ? `<section class="card"><h3>이용 안내</h3>${sub.map(([k, v]) => `<h4>${esc(k)}</h4><p>${prose(v)}</p>`).join('')}</section>` : ''}
    <section class="card"><h3>가는 법</h3>
      ${access.map(richText).join('')}
      ${addr ? `<div class="addr"><small>중국어 주소 (택시 기사에게 보여 주기)</small><p lang="zh">${hlWarn(addr)}</p>
        <div class="row">${btn('크게 보기', 'zhBig', { id })}${btn('주소 복사', 'copyAddr', { id })}</div></div>` : ''}
      <div class="row">${mapLinks(base)}</div>
      ${hasLL ? `<div id="placeMap" class="map small-map"></div>${base.coordApprox ? `<p>${badge('위치 대략', 'warn')} <small>좌표가 대략적인 장소입니다</small></p>` : ''}` : ''}
    </section>
    ${txt(d.march_note) ? `<div class="box info"><b>3월 참고</b><p>${prose(d.march_note)}</p></div>` : ''}
    ${cautions.length ? `<div class="box warn"><b>주의할 점</b><ul>${cautions.map(c => `<li>${hlWarn(c)}</li>`).join('')}</ul></div>` : ''}
    ${pair.length ? `<section class="card"><h3>같이 묶기</h3>${pair.map(([k, v]) => `<h4>${k}</h4><p>${sentences(v).map(x => linkPlaces(x, id)).join('<br>')}</p>`).join('')}</section>` : ''}
    <section class="card"><h3>찜한 사람</h3><p class="row">${likes.length ? `${avatars(likes)} ${esc(names(likes))}` : '<span class="muted">아직 없어요</span>'}</p></section>
    <section class="card"><h3>의견</h3>${commentsBox('place:' + id)}</section>
    ${sources.length ? fold(`출처 ${sources.length}개`, `<ul class="src-list">${sources.map(s => `<li class="src">${link(s, s.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60))}</li>`).join('')}</ul>`, false, 'src:' + id) : ''}
  </article>`;
}

const SORTS = [['likes', '찜 많은 순'], ['rating', '평점 순'], ['name', '이름 순']];
// 검색어를 칠 때 이 부분만 갈아끼운다
function listHtml() {
  const u = U(), all = allPlaces(), inCat = all.filter(p => inCatOf(p, u.cat)), q = u.q.trim().toLowerCase();
  const subs = [...new Set(inCat.map(p => p.sub).filter(Boolean))];
  if (u.sub && !subs.includes(u.sub)) u.sub = '';
  const list = inCat.filter(p => (!u.sub || p.sub === u.sub) && (!u.area || p.area === u.area)
    && (!q || [p.name_ko, p.name_zh, p.name_en, p.oneliner].some(s => String(s || '').toLowerCase().includes(q))));
  const byName = (a, b) => pname(a).localeCompare(pname(b), 'ko');
  const likes = rank('place', () => Object.fromEntries(all.map(p => [p.id, likesOf(p.id).length])));
  // 동점은 allPlaces() 순서 유지: 데이터 순서(추천 순) → 직접 추가한 장소
  if (u.sort === 'likes') list.sort((a, b) => (likes[b.id] || 0) - (likes[a.id] || 0));
  else if (u.sort === 'rating') list.sort((a, b) => ratingScore(b.rating) - ratingScore(a.rating));
  else list.sort(byName);
  const as = u.cat === 'all' && !q && !u.area ? areas() : [];
  return `${as.length ? `<h3>지역별로 보기</h3><div class="rail" data-keep="areas">${as.map(areaCard).join('')}</div>` : ''}
    ${u.cat !== 'all' && subs.length > 1 ? `<div class="chips" data-keep="psub">${chip('전체', 'placeSub', { k: '' }, !u.sub)}${subs.map(s => chip(s, 'placeSub', { k: s }, u.sub === s)).join('')}</div>` : ''}
    <div class="row between"><span class="cnt">${list.length}곳</span><span class="row">${sheetBtn(SORTS.find(x => x[0] === u.sort)[1], 'psort', {}, 'chip drop')}${sheetBtn(u.area || '전체 지역', 'parea', {}, 'chip drop area ' + (u.area ? 'on' : ''))}</span></div>
    ${list.map(placeCard).join('') || empty('조건에 맞는 장소가 없습니다')}`;
}
export function view() {
  const u = U(), addBtn = '<a class="btn wide" href="#place-add">장소 직접 추가</a>';
  if (!allPlaces().length) return empty() + addBtn;
  return `<div class="stick"><div class="findrow"><div class="chips" data-keep="pc">${CATS.map(([k, l]) => chip(l, 'placeCat', { k }, u.cat === k)).join('')}</div>
      <button type="button" class="icb" data-act="placeFind" aria-label="${u.find ? '검색 닫기' : '검색'}" aria-expanded="${u.find}">${ic(u.find ? 'close' : 'search', 24)}</button></div>
    ${u.find ? `<input type="search" id="pq" data-draft="pq" data-live="placeQ" value="${esc(u.q)}" placeholder="한국어·중국어·영어 이름" aria-label="장소 검색">` : ''}</div>
  <div id="placeList">${listHtml()}</div>${addBtn}`;
}

// 장소 직접 추가 (#place-add)
export const add = {
  view: () => `<form class="card form" data-submit="addPlace">
      <label>이름 (필수)<input data-draft="np:name" value="${esc(dv('np:name'))}" maxlength="40" required></label>
      <label>분류<select data-draft="np:cat">${CATS.slice(1).map(([k, l]) => `<option value="${k}"${dv('np:cat', 'food') === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <label>지역<input data-draft="np:area" value="${esc(dv('np:area'))}" maxlength="30"></label>
      <label>메모<input data-draft="np:memo" value="${esc(dv('np:memo'))}" maxlength="200"></label>
      <label>링크<input data-draft="np:url" value="${esc(dv('np:url'))}" maxlength="500" type="url" placeholder="https://"></label>
      <button class="btn primary wide" type="submit">추가</button>
    </form>`,
};

function detailAfter() {
  const p = cur();
  if (p && num(p.lat) != null && num(p.lng) != null) showMap('placeMap', [{ lat: p.lat, lng: p.lng, label: pname(p) }], false);
}

export const modal = {
  zh: m => {
    const p = { ...(placeById(m.id) || {}) }, ad = zhClean(detailOf(m.id).address_zh);
    if (ad) p.address_zh = ad;
    // branch는 한국어라 기사용 큰 글씨에서 제외, address_zh 있을 때만 중국어 주소 표시
    return `<div class="zh-big" lang="zh">${esc(p.name_zh || p.name_ko)}</div>
      ${p.address_zh ? `<div class="zh-sub" lang="zh">${esc(p.address_zh)}</div>` : ''}
      <div class="zh-sub" lang="zh">请带我去这里，谢谢</div>
      <p class="muted">${esc(p.name_ko)}${p.branch ? ' · ' + esc(p.branch) : ''}${p.area ? ' · ' + esc(p.area) : ''}</p>
      ${btn('닫기', 'closeModal', {}, 'primary')}`;
  },
  addPlan: m => `<h2>${esc(placeById(m.id)?.name_ko || '')}</h2><p>몇 일차에 넣을까요?</p>
    <div class="opts">${DAYS.map(d => btn(dayLabel(d), 'addPlanDo', { id: m.id, d }, 'primary')).join('')}</div>
    ${btn('취소', 'closeModal', {}, 'wide')}`,
  psort: () => optSheet('정렬', SORTS, U().sort, 'placeSet', 'sort'),
  parea: () => optSheet('지역', [['', '전체 지역'], ...[...new Set(allPlaces().map(p => p.area).filter(Boolean))].sort().map(a => [a, a])], U().area, 'placeSet', 'area'),
};

export const actions = {
  copyAddr: async el => {
    const a = zhClean(detailOf(el.dataset.id).address_zh);
    try { await navigator.clipboard.writeText(a); toast('주소를 복사했습니다'); } catch { toast('복사하지 못했습니다. 크게 보기로 보여 주세요'); }
  },
  placeCat: el => { S.ui.rank = null; const u = U(); u.cat = el.dataset.k; u.sub = ''; render(true); scrollTo(0, 0); },
  placeSub: el => { U().sub = el.dataset.k; render(true); },
  placeSet: el => { S.ui.rank = null; U()[el.dataset.f] = el.dataset.v; S.ui.modal = null; render(true); scrollTo(0, 0); },
  placeFind: () => { const u = U(); u.find = !u.find; u.q = ''; render(true); scrollTo(0, 0); document.getElementById('pq')?.focus(); },
  placeQ: el => { U().q = el.value; document.getElementById('placeList').innerHTML = listHtml(); },
  zhBig: el => { S.ui.modal = { type: 'zh', id: el.dataset.id }; render(true); },
  addPlanDo: el => { S.ui.modal = null; addToDay(el.dataset.id, el.dataset.d); render(true); },
  like: el => {
    const id = el.dataset.id, before = !!S.doc?.likes?.[id]?.[S.me];
    commit([{ path: ['likes', id, S.me], value: before ? undefined : true }], { action: 'like', target: `likes.${id}.${S.me}`, before, after: !before, text: `${jo(memberName(S.me), '가')} ${placeById(id)?.name_ko || id} ${before ? '찜 취소' : '찜'}` });
  },
  addPlace: () => {
    if (!canWrite()) return;
    const g = k => String(S.drafts['np:' + k] ?? (k === 'cat' ? 'food' : '')).trim();
    const name = g('name'), cat = g('cat'), url = g('url');
    if (!name) return toast('이름을 입력해 주세요');
    if (!CATS.some(c => c[0] === cat && c[0] !== 'all')) return toast('분류를 골라 주세요');
    if (url && !safeUrl(url)) return toast('링크는 http:// 또는 https:// 로 시작해야 합니다');
    const id = 'c_' + store.newId();
    const val = { name: name.slice(0, 40), cat, area: g('area').slice(0, 30), memo: g('memo').slice(0, 200), url: url ? safeUrl(url) : '', by: S.me };
    commit([{ path: ['customPlaces', id], value: val }], { action: 'place', target: `customPlaces.${id}`, before: null, after: val, text: `${jo(memberName(S.me), '가')} 장소 추가: ${val.name}` });
    clearDrafts('np:');
    toast('장소를 추가했습니다');
    replaceTo('#place/' + id); // 뒤로 가면 빈 폼이 아니라 목록으로
  },
};
