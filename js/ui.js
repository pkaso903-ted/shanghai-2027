// 화면 공용 도우미
import { safeUrl, MEMBER_IDS, sentences, WARN_WORDS } from './calc.js';
import { DEFAULT_MEMBERS } from './store.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const link = (u, text, cls = '', icon = '') => {
  const s = safeUrl(u);
  return s ? `<a class="${cls}" href="${esc(s)}" target="_blank" rel="noopener noreferrer">${esc(text || s)}${icon}</a>` : '';
};
export const hashParts = () => {
  const [base, ...rest] = location.hash.slice(1).split('/');
  let param = rest.join('/');
  try { param = decodeURIComponent(param); } catch {}
  return { base, param };
};
export const S = { data: {}, doc: {}, log: { items: [], limit: 50 }, me: null, trip: '', ui: {}, drafts: {}, dataReady: false };

export const memberName = m => S.doc?.members?.[m]?.name || DEFAULT_MEMBERS[m]?.name || m;
// 동그라미 한 글자. 첫 글자가 겹치면(친구1·친구2) 끝 글자
export const initial = m => {
  const n = memberName(m), clash = MEMBER_IDS.some(o => o !== m && memberName(o)[0] === n[0]);
  return clash ? n.slice(-1) : n.slice(0, 1);
};
export const avatars = ms => (ms?.length ? `<span class="avs" role="img" aria-label="${esc(names(ms))}">${ms.map(m => `<span class="av ${m}">${esc(initial(m))}</span>`).join('')}</span>` : '');
export const names = ms => (ms || []).map(memberName).join(', ');

// 입력 초안: 재렌더 중에도 입력 값 보존
export const dv = (key, def = '') => (key in S.drafts ? S.drafts[key] : def);
export const clearDrafts = prefix => { for (const k of Object.keys(S.drafts)) if (k.startsWith(prefix)) delete S.drafts[k]; };

export const empty = (msg = '자료 준비 중') => `<p class="empty">${esc(msg)}</p>`;
export const badge = (t, cls = '') => `<span class="badge ${cls}">${esc(t)}</span>`;
export const btn = (label, act, data = {}, cls = '') =>
  `<button type="button" class="btn ${cls}" data-act="${act}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}>${esc(label)}</button>`;
export const sheetBtn = (label, sheet, data = {}, cls = '') => btn(label, 'openSheet', { sheet, ...data }, cls);
// 옆으로 미는 칩, 아래에서 올라오는 선택창, 찜 하트
export const chip = (label, act, data, on) => `<button type="button" class="chip ${on ? 'on' : ''}" data-act="${act}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')} aria-pressed="${!!on}">${esc(label)}</button>`;
export const optSheet = (title, opts, cur, act, f) => `<h2>${esc(title)}</h2><div class="opts">${opts.map(([v, l]) => `<button type="button" class="opt ${v === cur ? 'on' : ''}" data-act="${act}" data-f="${f}" data-v="${esc(v)}" aria-pressed="${v === cur}"><span>${esc(l)}</span>${v === cur ? ic('check', 22) : ''}</button>`).join('')}</div>${btn('닫기', 'closeModal', {}, 'wide')}`;
export const heart = (act, id, ms = [], name = '') => `<button type="button" class="hrt ${ms.includes(S.me) ? 'on' : ''}" data-act="${act}" data-id="${esc(id)}" aria-pressed="${ms.includes(S.me)}" aria-label="${esc(name)} 찜 ${ms.length}${ms.length ? ` (${esc(names(ms))})` : ''}">${ic('heart', 24)}${ms.length ? `<b>${ms.length}</b>` : ''}</button>`;
// 득표순 정렬 기준은 화면에 들어올 때·정렬을 바꿀 때만 새로 잡는다 (찜하자마자 카드가 튀어 다른 곳을 누르는 것 방지)
export const rank = (key, calc) => {
  if (S.ui.rank?.[key]) return S.ui.rank[key];
  const v = calc();
  if (S.synced) (S.ui.rank ||= {})[key] = v;
  return v;
};
// 큰 사진: 없거나 실패하면 회색 바탕에 이름이 남는다
export const photoBox = (src, name, over = '') => `<div class="ph"><span class="ph-n" aria-hidden="true">${esc(name)}</span>${src && imgOk(src) ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="window.__slideErr(this)">` : ''}${over}</div>`;

let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 3000);
}

export const fmtTime = at => {
  const d = at?.toDate ? at.toDate() : at instanceof Date ? at : null;
  if (!d) return '';
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// 한 줄 의견 (comments.<key>.<id>)
export function commentsBox(key) {
  const list = Object.entries(S.doc?.comments?.[key] || {})
    .map(([id, c]) => ({ id, ...c }))
    .sort((a, b) => (a.at?.toMillis?.() || 0) - (b.at?.toMillis?.() || 0));
  return `<div class="comments">
    ${list.map(c => `<p class="comment"><b>${esc(memberName(c.by))}</b> ${esc(c.text)} <small>${esc(fmtTime(c.at))}</small></p>`).join('')}
    <form class="row nowrap" data-submit="comment" data-key="${esc(key)}">
      <input data-draft="cm:${esc(key)}" value="${esc(dv('cm:' + key))}" maxlength="200" placeholder="한 줄 의견" aria-label="한 줄 의견">
      <button class="btn" type="submit">남기기</button>
    </form>
  </div>`;
}

// ---------- 가독성 공용 블록 (추가 3) ----------
const has = v => v != null && v !== '' && !(Array.isArray(v) && !v.length);
// 정보표: [[라벨, 값(텍스트), {html, cls}]] - 값 없으면 행 숨김
export const info = rows => {
  const r = rows.filter(([, v]) => has(v));
  return r.length ? `<dl class="kv">${r.map(([k, v, o = {}]) => `<dt>${esc(k)}</dt><dd class="${o.cls || ''}">${o.html ? v : esc(v)}</dd>`).join('')}</dl>` : '';
};
// 주의 문구(폐업·휴업·확인 못 함·자료마다 다름) 주황 강조. 입력은 원문, 출력은 이스케이프된 html
const WARN_RE = new RegExp(`(${WARN_WORDS.join('|')})`, 'g');
export const hlWarn = t => esc(t).replace(WARN_RE, '<mark class="wm">$1</mark>');
// 긴 글: 문장마다 줄바꿈
export const prose = t => sentences(t).map(hlWarn).join('<br>');
// key를 주면 다시 그려도 열림/닫힘 유지 (S.ui.folds)
export const fold = (title, body, open = false, key = '') => `<details class="fold"${(key && S.ui.folds?.[key] != null ? S.ui.folds[key] : open) ? ' open' : ''}${key ? ` data-fold="${esc(key)}"` : ''}><summary>${title}</summary><div class="fold-b">${body}</div></details>`;

// 단순 아이콘 (이모지 대신)
const P = {
  metro: '<rect x="4" y="3" width="16" height="14" rx="3"/><path d="M4 11h16M8 21l2-4M16 21l-2-4"/><circle cx="8.5" cy="14" r=".5"/><circle cx="15.5" cy="14" r=".5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 15h2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
  plane: '<path d="M10.5 13.5L3 11l1.5-1.5L12 10l4.5-4.5c1-1 2.7-1.3 3.3-.8.5.6.2 2.3-.8 3.3L14.5 12.5l.5 7.5-1.5 1.5-3-7.5-3 3v2.5l-1 1-1.5-3-3-1.5 1-1H6z"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  calendar: '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  next: '<path d="M9 5l7 7-7 7"/>',
  out: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3.5-3.5a4 4 0 0 0-5.7-5.7L12 6.3M14 10a4 4 0 0 0-5.7 0l-3.5 3.5a4 4 0 0 0 5.7 5.7l1.5-1.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  heart: '<path d="M12 20s-8-5-8-10.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.5C20 15 12 20 12 20z"/>',
  bed: '<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="2"/>',
};
export const ic = (n, s = 16) => `<svg class="ic ic-${n}" viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;

// 사진 슬라이더: 가로 스냅 + "2/7" + 라벨. 실패한 장은 빼고, 다 실패하면 슬라이더째 숨김
// 한 번 실패한 주소는 기억해 두고 다시 그리지 않는다 (다시 그릴 때마다 화면이 밀리는 것 방지)
const badImg = new Set();
export const imgOk = u => !badImg.has(u);
export function slider(id, photos, act = '') {
  const ph = (Array.isArray(photos) ? photos : []).filter(x => x && safeUrl(x.u) && imgOk(safeUrl(x.u)));
  if (!ph.length) return '';
  return `<div class="slider" data-slider="${esc(id)}">
    <div class="slides" data-keep="sl-${esc(id)}">${ph.map((x, i) => `<figure class="slide"${act ? ` data-act="${act}" data-id="${esc(id)}" data-i="${i}" role="button" tabindex="0" aria-label="사진 ${i + 1} 크게 보기"` : ''}><img src="${esc(safeUrl(x.u))}" alt="${esc(x.t || '사진 ' + (i + 1))}" loading="lazy" onerror="window.__slideErr(this)">${x.t ? `<span class="slide-t">${esc(x.t)}</span>` : ''}</figure>`).join('')}</div>
    <span class="slide-n">1/${ph.length}</span></div>`;
}
export function slideCount(sl) {
  const box = sl.querySelector('.slides'), n = box.children.length, w = box.clientWidth || 1;
  const c = sl.querySelector('.slide-n');
  if (c) c.textContent = `${Math.min(n, Math.round(box.scrollLeft / w) + 1)}/${n}`;
}
if (typeof window !== 'undefined') {
  window.__slideErr = img => {
    badImg.add(img.getAttribute('src'));
    const sl = img.closest('.slider'), fig = img.closest('.slide');
    // 목록 카드·비교표 사진은 해당 칸만 숨김
    if (!sl) { (fig || img).remove(); return; }
    fig.remove();
    if (!sl.querySelector('.slide')) sl.remove(); else slideCount(sl);
  };
  document.addEventListener('scroll', e => { const sl = e.target.closest?.('.slider'); if (sl && e.target.classList.contains('slides')) slideCount(sl); }, true);
}
