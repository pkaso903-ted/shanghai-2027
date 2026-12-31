import * as store from './store.js';
import { tripFromQuery, MEMBER_IDS, applyPlanOp, jo } from './calc.js';
import { S, esc, memberName, toast, dv, clearDrafts, hashParts, slideCount, ic } from './ui.js';
import * as home from './home.js';
import * as datesec from './date.js';
import * as flight from './flight.js';
import * as hotel from './hotel.js';
import * as place from './place.js';
import * as area from './area.js';
import * as plan from './plan.js';
import * as money from './money.js';
import * as check from './check.js';
import * as logsec from './log.js';

export const APP_VERSION = '1.3.4';
const TRIP_ID = 'sh27-b2yiwx52n136pjcnoa37';
S.trip = tripFromQuery(location.search, TRIP_ID);
const ME_KEY = 'sh27-me-' + S.trip;
try { S.me = localStorage.getItem(ME_KEY); } catch { S.me = null; }
if (!MEMBER_IDS.includes(S.me)) S.me = null;

// back이 있으면 전체 화면(상단 뒤로 화살표, 하단 탭 숨김)이고, 값은 주소로 바로 들어왔을 때 돌아갈 목록. 끝이 '/'면 뒤에 값이 붙는 주소
const ROUTES = {
  home: { mod: home, title: '2027 상하이' },
  flight: { mod: flight, title: '항공권' },
  'flight/': { mod: flight.detail, title: '항공 조합', back: 'flight' },
  'flights-all': { mod: flight.all, title: '전체 항공편', back: 'flight' },
  hotel: { mod: hotel, title: '숙소' },
  'hotel/': { mod: hotel.detail, title: '숙소 상세', back: 'hotel' },
  'hotel-compare': { mod: hotel.compare, title: '표로 비교', back: 'hotel' },
  'hotel-areas': { mod: hotel.areas, title: '지역별 특징', back: 'hotel' },
  places: { mod: place, title: '여행지' },
  'place/': { mod: place.detail, title: '장소 상세', back: 'places' },
  'place-add': { mod: place.add, title: '장소 직접 추가', back: 'places' },
  'area/': { mod: area.detail, title: '지역 안내', back: 'places' },
  plan: { mod: plan, title: '일정' },
  money: { mod: money, title: '경비·정산', back: 'home' },
  check: { mod: check, title: '준비물 체크리스트', back: 'home' },
  log: { mod: logsec, title: '변경 기록', back: 'home' },
  date: { mod: datesec, title: '날짜 정보', back: 'home' },
  install: { mod: home.install, title: '홈 화면에 추가', back: 'home' },
  credits: { mod: logsec.credits, title: '사진 출처', back: 'home' },
};
const TABS = [['home', '홈', 'home'], ['flight', '항공', 'plane'], ['hotel', '숙소', 'bed'], ['places', '여행지', 'compass'], ['plan', '일정', 'calendar']];
const ALIAS = { place: 'places', areas: 'places', compare: 'hotel-compare' }; // v1.2에서 공유된 옛 주소
const route = () => {
  const { base, param } = hashParts(), r = param ? base + '/' : ALIAS[base] || base;
  return Object.hasOwn(ROUTES, r) ? r : 'home';
};

// ---------- 쓰기 (모든 변경 = 점 경로 update + log 1건) ----------
// 저장할 수 없으면 안내하고 false (입력을 지우거나 성공 안내를 하기 전에 먼저 확인)
export function canWrite() {
  if (!S.me) { openWho(); return false; }
  if (!store.ready()) { toast(store.status.auth === 'fail' ? '연결되지 않아 저장할 수 없습니다. 새로고침 해 주세요' : '아직 연결 준비 중입니다. 잠시 후 다시 시도해 주세요'); return false; }
  return true;
}
export function commit(changes, log) {
  if (!canWrite()) return false;
  const all = [...changes, { path: ['presence', S.me], value: store.ts() }];
  return store.write(all, log && { by: S.me, byName: memberName(S.me), ...log }).catch(e => toast('저장 실패: ' + (e?.code || e?.message || e)));
}
// 일정: op를 서버 최신 plan에 트랜잭션으로 다시 적용 (동시 편집 시 남의 추가·이동 보존)
// 오프라인이면 op를 대기열(localStorage)에 두고 화면엔 덧씌워 보여준 뒤, 연결되면 차례로 적용
const Q_KEY = 'sh27-planq-' + S.trip;
let planQ = [];
try { planQ = JSON.parse(localStorage.getItem(Q_KEY) || '[]'); if (!Array.isArray(planQ)) planQ = []; } catch { planQ = []; }
const saveQ = () => { try { localStorage.setItem(Q_KEY, JSON.stringify(planQ)); } catch {} };
let rawDoc = {};
function withQueue(d) {
  if (!planQ.length) return d;
  let plan = { ...(d.plan || {}) };
  for (const q of planQ) { const r = applyPlanOp(plan, q.op); if (r) plan = { ...plan, ...r.next }; }
  return { ...d, plan };
}
const isOnline = () => store.status.online && !store.status.fromCache;
function sendPlan(q) {
  return store.txWrite(data => {
    const plan = data.plan || {}, r = applyPlanOp(plan, q.op);
    if (!r) return null;
    const ds = Object.keys(r.next), one = ds.length === 1 ? ds[0] : null;
    const before = Object.fromEntries(ds.map(d => [d, Array.isArray(plan[d]) ? plan[d] : []]));
    return {
      changes: ds.map(d => ({ path: ['plan', d], value: r.next[d] })),
      log: { by: q.me, byName: memberName(q.me), action: q.op.type === 'restore' ? 'revert' : 'plan', target: one ? `plan.${one}` : 'plan', before: one ? before[one] : before, after: one ? r.next[one] : r.next, text: q.text },
    };
  }, [{ path: ['presence', q.me], value: store.ts() }]);
}
const GONE = '그 사이 다른 사람이 바꿨습니다. 다시 확인해 주세요';
const queuePlan = q => {
  planQ.push(q); saveQ();
  S.doc = withQueue(rawDoc); render();
  toast('오프라인: 일정 변경은 연결되면 반영됩니다');
};
// 저장할 수 없으면 false, 아니면 처리가 끝날 때 풀리는 Promise. done = 서버에 반영된 뒤 띄울 안내
export function commitPlan(op, text, done) {
  if (!canWrite()) return false;
  const q = { op, text, me: S.me };
  if (!isOnline() || planQ.length) {
    queuePlan(q);
    return flushPlan();
  }
  return sendPlan(q).then(res => (res == null ? toast(GONE) : done && toast(done)))
    .catch(e => { if (e?.code === 'unavailable') { queuePlan(q); setTimeout(flushPlan, 5000); } else toast('저장 실패: ' + (e?.code || e?.message || e)); });
}
let flushing = false;
async function flushPlan() {
  if (flushing || !planQ.length || !store.ready() || !isOnline()) return;
  flushing = true;
  try {
    while (planQ.length && isOnline()) {
      if (await sendPlan(planQ[0]) == null) toast(`반영하지 못함: ${planQ[0].text} (그 사이 다른 사람이 바꿈)`);
      planQ.shift(); saveQ();
    }
  } catch (e) { console.warn('일정 대기열 재시도 예정', e); setTimeout(flushPlan, 5000); }
  finally { flushing = false; S.doc = withQueue(rawDoc); render(); }
}
export const get = (path, o = S.doc) => path.reduce((a, k) => (a == null ? undefined : a[k]), o);

// ---------- 데이터 파일 ----------
async function loadJson(name, v) {
  try {
    const r = await fetch(`data/${name}.json?v=${encodeURIComponent(v)}`);
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    console.warn(name, e);
    return null;
  }
}
async function loadData() {
  let v = String(Date.now());
  try {
    const r = await fetch('data/version.json?t=' + Date.now(), { cache: 'no-store' });
    if (r.ok) v = (await r.json()).v || v;
  } catch {}
  S.data.version = v;
  const names = ['dateCompare', 'flights', 'hotels', 'places', 'checklist', 'photo_credits', 'areas', 'details'];
  const vals = await Promise.all(names.map(n => loadJson(n, v)));
  names.forEach((n, i) => (S.data[n] = vals[i]));
  S.dataReady = true;
  render();
}

// ---------- 렌더 ----------
let pending = false, lastHtml = '', lastModal = '', lastNav = '';
const editing = () => {
  const a = document.activeElement;
  return a && a.closest('#main, #modal') && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'checkbox' && a.type !== 'radio';
};
// 다시 그려도 키보드 포커스를 같은 버튼·링크로 돌려놓는다
const focusKey = e => (e?.matches?.('[data-act], a[href]') ? JSON.stringify([e.getAttribute('href'), { ...e.dataset }, e.closest('#top, #main, #bar, #nav, #modal')?.id, e.closest('.card')?.querySelector('.stretch')?.getAttribute('href')]) : null);
const refocus = key => key && document.activeElement === document.body && [...document.querySelectorAll('[data-act], a[href]')].find(e => focusKey(e) === key)?.focus({ preventScroll: true });
let opener = null; // 선택창을 연 버튼
// 누르고 있는 동안 다시 그리면 그 클릭이 사라지므로 손을 뗀 뒤로 미룬다
let pressing = false;
addEventListener('pointerdown', () => (pressing = true), true);
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => setTimeout(() => { pressing = false; if (pending) render(); }, 50), true);
export function render(force) {
  if (!force && (editing() || pressing)) { pending = true; return; }
  pending = false;
  const r = route(), R = ROUTES[r], foc = focusKey(document.activeElement);
  document.body.classList.toggle('sub', !!R.back);
  const nav = R.back ? '' : TABS.map(([t, label, icon]) => `<a href="#${t}"${t === r ? ' class="on" aria-current="page"' : ''}>${ic(icon, 24)}<span>${label}</span></a>`).join('');
  if (nav !== lastNav) document.getElementById('nav').innerHTML = lastNav = nav;
  let body, bar = '';
  try {
    body = S.dataReady ? R.mod.view() : '<p class="empty">불러오는 중</p>';
    if (S.dataReady) bar = R.mod.bar?.() || '';
  } catch (e) {
    console.error(e);
    body = `<p class="empty">화면을 그리는 중 오류가 났습니다: ${esc(e.message)}</p>`;
  }
  renderHeader();
  // 동기화로 다시 불렸는데 바뀐 게 없으면 사진·지도를 다시 그리지 않는다
  if (force || body + bar !== lastHtml) {
    lastHtml = body + bar;
    // 가로로 민 위치는 다시 그려도 유지. 남의 변경으로 카드가 늘거나 줄면 보던 카드 기준으로 세로 위치도 맞춘다
    const seen = !force && [...document.querySelectorAll('#main .stretch')].find(e => e.getBoundingClientRect().bottom > 130);
    const at = seen && [seen.getAttribute('href'), seen.getBoundingClientRect().top];
    const keep = [...document.querySelectorAll('[data-keep]')].map(e => [e.dataset.keep, e.scrollLeft]);
    document.getElementById('main').innerHTML = body;
    const b = document.getElementById('bar');
    b.innerHTML = bar;
    b.hidden = !bar;
    document.body.classList.toggle('hasbar', !!bar);
    for (const [k, x] of keep) { const e = document.querySelector(`[data-keep="${CSS.escape(k)}"]`); if (e && x) { e.scrollLeft = x; const sl = e.closest('.slider'); if (sl) slideCount(sl); } }
    const now = at && document.querySelector(`#main .stretch[href="${CSS.escape(at[0])}"]`);
    if (now && scrollY > 0) scrollBy(0, now.getBoundingClientRect().top - at[1]);
  }
  renderModal(force, foc);
  refocus(foc);
  try { R.mod.after?.(); } catch (e) { console.error(e); }
}
document.addEventListener('focusout', () => setTimeout(() => pending && !editing() && render(), 0));

function renderHeader() {
  const st = store.status, R = ROUTES[route()];
  const [msg, cls] = st.auth === 'fail' ? ['연결 실패 - 새로고침 해 주세요', 'bad'] : st.auth === 'pending' ? ['연결 중', 'warn']
    : !st.online || st.fromCache ? ['오프라인 - 변경은 연결되면 반영', 'warn'] : [st.pending ? '저장 중' : '연결됨', 'ok'];
  const conn = document.getElementById('conn');
  conn.className = 'conn ' + cls;
  if (conn.textContent !== msg) conn.textContent = msg;
  const html = `${R.back ? `<button type="button" class="icb" data-act="goBack" aria-label="뒤로">${ic('back', 24)}</button>` : ''}
    <h1>${esc(R.title)}</h1>${S.trip !== TRIP_ID ? '<span class="badge test">테스트 문서</span>' : ''}
    ${R.back ? '' : `<button type="button" class="btn who" id="who" data-act="who">${S.me ? `나: ${esc(memberName(S.me))}` : '나는 누구?'}</button>
    <button type="button" class="icb" data-act="share" aria-label="링크 복사">${ic('link', 22)}</button>`}`;
  const top = document.getElementById('top');
  if (top.dataset.h !== html) { top.dataset.h = html; top.innerHTML = html; }
}

// ---------- 모달 ----------
// 저장하지 않은 일정 수정이 있으면 확인
const canLeave = () => !plan.unsaved(S.ui.modal) || confirm('저장하지 않고 닫을까요?');
function openWho() { clearDrafts('rn:'); S.ui.modal = { type: 'who' }; render(true); }
function renderModal(force, foc) {
  const m = S.ui.modal, el = document.getElementById('modal');
  for (const id of ['top', 'main', 'bar', 'nav']) document.getElementById(id).inert = !!m;
  if (!m) {
    if (!el.hidden) {
      el.hidden = true; el.innerHTML = lastModal = ''; refocus(opener);
      if (history.state?.m) { popping = true; history.back(); } // 버튼으로 닫음: 쌓아 둔 상태를 되돌린다
    }
    return;
  }
  let inner = '';
  if (m.type === 'who') {
    inner = `<h2>나는 누구?</h2><p class="muted">선택은 이 기기에 기억됩니다. 이름은 셋 모두에게 같게 보입니다.</p>
      ${MEMBER_IDS.map(id => `<div class="who-row">
        <button type="button" class="btn ${S.me === id ? 'primary' : ''}" data-act="pickMe" data-m="${id}">${esc(memberName(id))}${S.me === id ? ' (나)' : ''}</button>
        <form class="row nowrap" data-submit="rename" data-m="${id}"><input data-draft="rn:${id}" value="${esc(dv('rn:' + id, memberName(id)))}" maxlength="12" aria-label="${esc(memberName(id))} 이름 변경"><button class="btn" type="submit">이름 저장</button></form>
      </div>`).join('')}
      ${S.me ? '<button type="button" class="btn" data-act="closeModal">닫기</button>' : ''}`;
  } else if (m.type === 'share') {
    inner = `<h2>링크 복사</h2><p>아래 주소를 길게 눌러 복사하세요.</p><input id="shareInput" readonly value="${esc(m.url)}"><button type="button" class="btn" data-act="closeModal">닫기</button>`;
  } else {
    const mod = Object.values(ROUTES).find(R => R.mod.modal?.[m.type])?.mod;
    try { inner = mod ? mod.modal[m.type](m) : ''; } catch (e) { console.error(e); inner = `<p>열 수 없습니다: ${esc(e.message)}</p><button type="button" class="btn" data-act="closeModal">닫기</button>`; }
  }
  if (!force && inner === lastModal) return;
  lastModal = inner;
  if (el.hidden) pushModal();
  const opening = el.hidden, top = el.firstElementChild?.scrollTop || 0;
  el.hidden = false;
  el.innerHTML = `<div class="sheet ${m.type === 'zh' ? 'full' : m.type === 'gallery' ? 'gallery' : ''}${opening ? ' in' : ''}" role="dialog" aria-modal="true" tabindex="-1">${inner}</div>`;
  const sheet = el.firstElementChild;
  sheet.setAttribute('aria-label', sheet.querySelector('h2, b, .zh-big')?.textContent || '');
  if (opening) { opener = foc; sheet.focus({ preventScroll: true }); } else { sheet.scrollTop = top; refocus(foc); }
  if (m.type === 'share') document.getElementById('shareInput')?.select();
}

// ---------- 공통 액션 ----------
const common = {
  who: openWho,
  closeModal: () => { if (canLeave()) { S.ui.modal = null; render(true); } },
  // 앱 안에서 들어왔으면 이전 화면으로, 주소로 바로 들어왔으면 목록으로. 연타해도 한 번만 움직인다
  goBack: () => {
    if (backing) return;
    backing = true;
    setTimeout(() => (backing = false), 350);
    if (history.state?.n > 0) history.back(); else replaceTo('#' + (ROUTES[route()].back || 'home'));
  },
  openSheet: el => { clearDrafts('pt:'); clearDrafts('pm:'); S.ui.modal = { ...el.dataset, type: el.dataset.sheet }; render(true); },
  pickMe: el => {
    S.me = el.dataset.m;
    try { localStorage.setItem(ME_KEY, S.me); } catch {}
    S.ui.modal = null;
    render(true);
    beat();
  },
  share: async () => {
    const url = location.href.split('#')[0];
    try { await navigator.clipboard.writeText(url); toast('링크를 복사했습니다'); }
    catch { S.ui.modal = { type: 'share', url }; render(true); }
  },
  rename: form => {
    const id = form.dataset.m, name = (S.drafts['rn:' + id] ?? '').trim();
    if (!name || name.length > 12) return toast('이름은 1~12자로 입력해 주세요');
    if (MEMBER_IDS.some(o => o !== id && memberName(o) === name)) return toast('다른 멤버와 같은 이름은 쓸 수 없습니다');
    const before = memberName(id);
    if (name === before) return;
    if (!S.me) return toast('먼저 위에서 본인 이름을 눌러 선택해 주세요');
    if (!canWrite()) return;
    commit([{ path: ['members', id, 'name'], value: name }], { action: 'member', target: `members.${id}.name`, before, after: name, text: `${jo(memberName(S.me), '가')} ${jo(before, '를')} ${jo(name, '로')} 이름 변경` });
    delete S.drafts['rn:' + id];
    toast('이름을 저장했습니다');
  },
  comment: form => {
    const key = form.dataset.key, text = (S.drafts['cm:' + key] ?? '').trim();
    if (!text) return toast('의견을 입력해 주세요');
    if (text.length > 200) return toast('200자 이내로 입력해 주세요');
    if (!canWrite()) return;
    const id = store.newId();
    commit([{ path: ['comments', key, id], value: { by: S.me, text, at: store.ts() } }], { action: 'comment', target: `comments.${key}`, before: null, after: text, text: `${jo(memberName(S.me), '가')} 의견 남김: ${text.slice(0, 40)}` });
    clearDrafts('cm:' + key);
    render(true);
  },
};
const allActions = () => Object.assign({}, common, ...Object.values(ROUTES).map(R => R.mod.actions || {}));

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) {
    e.preventDefault();
    if (editing() && !el.contains(document.activeElement)) document.activeElement.blur(); // 아이폰은 버튼을 눌러도 입력칸 포커스가 남는다
    const fn = allActions()[el.dataset.act];
    if (fn) fn(el, e); else console.warn('없는 동작', el.dataset.act);
    return;
  }
  // 선택창 안 링크: 창이 쌓은 방문 기록 자리를 새 화면으로 바꾼다 (뒤로 한 번이면 원래 화면)
  const a = e.target.closest('#modal a[href^="#"]');
  if (a) {
    e.preventDefault();
    if (!canLeave()) return;
    if (history.state?.m && a.hash !== location.hash) location.replace(a.hash);
    else { S.ui.modal = null; render(true); location.hash = a.hash; }
    return;
  }
  if (e.target.id === 'modal' && S.me) common.closeModal();
});
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-submit]');
  if (!f) return;
  e.preventDefault();
  allActions()[f.dataset.submit]?.(f, e);
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.dataset?.draft) S.drafts[el.dataset.draft] = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset?.live) allActions()[el.dataset.live]?.(el, e);
});
document.addEventListener('change', e => {
  const el = e.target;
  if (el.dataset?.draft) S.drafts[el.dataset.draft] = el.type === 'checkbox' ? el.checked : el.value;
  if (el.dataset?.change) allActions()[el.dataset.change]?.(el, e);
});
document.addEventListener('toggle', e => { const k = e.target.dataset?.fold; if (k) (S.ui.folds ||= {})[k] = e.target.open; }, true);
document.addEventListener('keydown', e => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role=button][data-act]')) { e.preventDefault(); e.target.click(); }
  if (e.key === 'Escape' && S.ui.modal && S.me) common.closeModal();
});
// data-commit 입력: 포커스가 빠질 때(또는 Enter) 저장
document.addEventListener('focusout', e => {
  const el = e.target;
  if (el.dataset?.commit && el.value !== el.dataset.orig) allActions()[el.dataset.commit]?.(el);
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.commit) { e.preventDefault(); e.target.blur(); } });
// 방문 기록마다 순번 n을 붙여 새로 들어온 화면인지, 되돌아온 화면인지 구분한다
let backing = false, replacing = false, curN = history.state?.n ?? 0, curHash = location.hash;
const POS_KEY = 'sh27-scroll', reloaded = history.state?.n != null;
let scrollPos = {};
try { if (reloaded) scrollPos = JSON.parse(sessionStorage.getItem(POS_KEY)) || {}; } catch {}
addEventListener('pagehide', () => { scrollPos[curHash] = scrollY; try { sessionStorage.setItem(POS_KEY, JSON.stringify(scrollPos)); } catch {} });
// 뒤로 가기에 지금 화면을 남기지 않고 바꾼다
export function replaceTo(hash) { replacing = true; location.replace(hash); }
history.scrollRestoration = 'manual';
history.replaceState({ ...history.state, n: curN }, '');
// 선택창·사진 보기를 열면 상태를 하나 쌓아(m) 휴대폰 뒤로 가기로 창만 닫히게 한다. 이름을 꼭 골라야 하는 첫 창은 제외
let popping = false;
function pushModal() { if (S.me && !history.state?.m) history.pushState({ n: curN, m: 1 }, ''); }
addEventListener('popstate', () => {
  const st = history.state;
  if (st?.n == null || location.hash !== curHash) return; // 화면 이동은 hashchange가 처리
  if (popping) { popping = false; if (S.ui.modal) pushModal(); return; } // 닫자마자 다른 창을 연 경우
  if (st.m) { if (!S.ui.modal) { popping = true; history.back(); } return; } // 닫힌 창의 자리(앞으로 가기 등)는 건너뛴다
  if (!S.ui.modal || !S.me) return;
  if (!canLeave()) return pushModal();
  S.ui.modal = null;
  render(true);
});
addEventListener('hashchange', () => {
  scrollPos[curHash] = scrollY;
  const fresh = history.state?.n == null;
  curN = fresh ? curN + (replacing ? 0 : 1) : history.state.n;
  if (fresh) history.replaceState({ n: curN }, '');
  replacing = false;
  if (fresh) S.ui.rank = null;
  curHash = location.hash;
  popping = false;
  if (S.me) S.ui.modal = null;
  render(true);
  scrollTo(0, fresh && ROUTES[route()].back ? 0 : scrollPos[curHash] || 0);
});

// 접속 표시: 화면이 보일 때 60초마다 presence 갱신 (log 없음)
function beat() {
  if (S.me && store.ready() && document.visibilityState === 'visible') store.write([{ path: ['presence', S.me], value: store.ts() }], null).catch(() => {});
}
setInterval(beat, 60000);
setInterval(() => route() === 'home' && render(), 30000);

// ---------- 시작 ----------
document.getElementById('ver').textContent = `앱 ${APP_VERSION}`;
render(true);
if (!S.me) openWho(); else if (history.state.m) { popping = true; history.back(); } // 창이 열린 채 새로고침
store.on('doc', d => { S.synced = !!d.members || !store.status.fromCache; rawDoc = d; S.doc = withQueue(d); render(); });
store.on('log', l => { S.log = l; render(); });
store.on('status', () => { renderHeader(); if (store.status.auth === 'ok') { beatOnce(); flushPlan(); } });
store.on('error', e => toast('동기화 오류: ' + (e?.code || e?.message || e)));
let beaten = false;
const beatOnce = () => { if (!beaten && S.me) { beaten = true; beat(); } };
loadData().then(() => { if (reloaded) scrollTo(0, scrollPos[curHash] || 0); document.getElementById('ver').textContent = `앱 ${APP_VERSION} · 자료 ${S.data.version}`; });
store.start(S.trip);
window.__app = { S, store };
