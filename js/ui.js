// 화면 공용 도우미
import { safeUrl, MEMBER_IDS, sentences, WARN_WORDS } from './calc.js';
import { DEFAULT_MEMBERS } from './store.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const attr = esc;
export const link = (u, text, cls = '') => {
  const s = safeUrl(u);
  return s ? `<a class="${cls}" href="${esc(s)}" target="_blank" rel="noopener noreferrer">${esc(text || s)}</a>` : '';
};
export const hashParts = () => {
  const [base, ...rest] = location.hash.slice(1).split('/');
  let param = rest.join('/');
  try { param = decodeURIComponent(param); } catch {}
  return { base, param };
};
// 목록으로 (브라우저 뒤로 가기도 해시 주소라 그대로 동작)
export const backBtn = (fallback, label = '목록으로') => `<button type="button" class="btn small back" data-act="goBack" data-to="${esc(fallback)}">&lt; ${esc(label)}</button>`;
export const S = { data: {}, doc: {}, log: { items: [], limit: 50 }, me: null, trip: '', ui: {}, drafts: {}, dataReady: false };

export const memberName = m => S.doc?.members?.[m]?.name || DEFAULT_MEMBERS[m]?.name || m;
export const initial = m => memberName(m).slice(0, 1);
export const names = ms => (ms || []).map(memberName).join(', ');
export const members = () => MEMBER_IDS;

// 입력 초안: 재렌더 중에도 입력 값 보존
export const dv = (key, def = '') => (key in S.drafts ? S.drafts[key] : def);
export const clearDrafts = prefix => { for (const k of Object.keys(S.drafts)) if (k.startsWith(prefix)) delete S.drafts[k]; };

export const empty = (msg = '자료 준비 중') => `<p class="empty">${esc(msg)}</p>`;
export const badge = (t, cls = '') => `<span class="badge ${cls}">${esc(t)}</span>`;
export const btn = (label, act, data = {}, cls = '') =>
  `<button type="button" class="btn ${cls}" data-act="${act}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}>${esc(label)}</button>`;
export const sel = (draftKey, options, value, extra = '') =>
  `<select data-draft="${draftKey}" ${extra}>${options.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;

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
    <form class="row" data-submit="comment" data-key="${esc(key)}">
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
export const legend = () => `<div class="legend" aria-label="배지 색 의미">${badge('좋음·조건 충족', 'ok')}${badge('주의', 'warn')}${badge('휴무·불가', 'bad')}${badge('정보', 'pri')}${badge('기본')}</div>`;
// key를 주면 다시 그려도 열림/닫힘 유지 (S.ui.folds)
export const fold = (title, body, open = false, key = '') => `<details class="fold"${(key && S.ui.folds?.[key] != null ? S.ui.folds[key] : open) ? ' open' : ''}${key ? ` data-fold="${esc(key)}"` : ''}><summary>${title}</summary><div class="fold-b">${body}</div></details>`;

// 16px 단순 아이콘 (이모지 대신)
const P = {
  metro: '<rect x="4" y="3" width="16" height="14" rx="3"/><path d="M4 11h16M8 21l2-4M16 21l-2-4"/><circle cx="8.5" cy="14" r=".5"/><circle cx="15.5" cy="14" r=".5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 15h2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  bed: '<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="2"/>',
};
export const ic = n => `<svg class="ic" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[n] || ''}</svg>`;

// 사진 슬라이더: 가로 스냅 + "2/7" + 라벨. 실패한 장은 빼고, 다 실패하면 슬라이더째 숨김
// 한 번 실패한 주소는 기억해 두고 다시 그리지 않는다 (다시 그릴 때마다 화면이 밀리는 것 방지)
const badImg = new Set();
export const imgOk = u => !badImg.has(u);
export function slider(id, photos, act = '') {
  const ph = (Array.isArray(photos) ? photos : []).filter(x => x && safeUrl(x.u) && imgOk(safeUrl(x.u)));
  if (!ph.length) return '';
  return `<div class="slider" data-slider="${esc(id)}">
    <div class="slides" data-keep="sl-${esc(id)}">${ph.map((x, i) => `<figure class="slide"${act ? ` data-act="${act}" data-id="${esc(id)}" data-i="${i}"` : ''}><img src="${esc(safeUrl(x.u))}" alt="${esc(x.t || '사진 ' + (i + 1))}" loading="lazy" onerror="window.__slideErr(this)">${x.t ? `<span class="slide-t">${esc(x.t)}</span>` : ''}</figure>`).join('')}</div>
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
    // 갤러리(전체 화면)·비교표 사진은 해당 칸만 숨김
    if (!sl) { (fig || img).remove(); return; }
    fig.remove();
    if (!sl.querySelector('.slide')) sl.remove(); else slideCount(sl);
  };
  document.addEventListener('scroll', e => { const sl = e.target.closest?.('.slider'); if (sl && e.target.classList.contains('slides')) slideCount(sl); }, true);
}
