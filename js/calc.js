// 순수 계산 함수 (DOM·Firebase 의존 없음 → Node 테스트 가능)

export const MEMBER_IDS = ['m1', 'm2', 'm3'];
export const DAYS = ['d1', 'd2', 'd3', 'd4'];
const WD = ['일', '월', '화', '수', '목', '금', '토'];

export const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
// 배열 안의 null·문자열 등 잘못된 항목은 버린다 (데이터 파일 방어)
export const list = x => (Array.isArray(x) ? x.filter(o => o && typeof o === 'object') : []);
export const won = v => (num(v) == null ? '-' : Math.round(v).toLocaleString('ko-KR') + '원');

// "A|outId|inId" 형식 집계: {값: [memberId...]}
export function tally(votes = {}) {
  const t = {};
  for (const m of MEMBER_IDS) {
    const v = votes[m];
    if (v == null || v === '') continue;
    (t[v] ||= []).push(m);
  }
  return t;
}
// 다중 선택(배열) 집계
export function tallyMulti(votes = {}) {
  const t = {};
  for (const m of MEMBER_IDS) for (const v of Array.isArray(votes[m]) ? votes[m] : []) (t[v] ||= []).push(m);
  return t;
}
// 최다 득표 키 (동률이면 order 순서 앞쪽)
export function leader(t, order = []) {
  let best = null, n = 0;
  const keys = [...order.filter(k => k in t), ...Object.keys(t).filter(k => !order.includes(k))];
  for (const k of keys) if (t[k].length > n) { best = k; n = t[k].length; }
  return best;
}

// 날짜안 키: 확정(fixed) > 항공 자료의 fixedOption > 첫 번째 안. Firestore의 votes.date·decided.date는 쓰지 않는다
export function planDateKey(dateCompare, flights) {
  const k = dateCompare?.fixed?.key ?? flights?.fixedOption ?? Object.keys(dateCompare?.options || {})[0];
  return typeof k === 'string' && k ? k : 'B';
}

export const toMin = hhmm => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  return m ? +m[1] * 60 + +m[2] : null;
};
// 현지(상하이) 기준 분 단위 시각: 날짜 + 시각 (+1일)
function stamp(date, hhmm, plusDay) {
  const t = Date.parse(date + 'T00:00:00Z');
  const m = toMin(hhmm);
  if (Number.isNaN(t) || m == null) return null;
  return t / 60000 + m + (plusDay ? 1440 : 0);
}
// 체류 시간(분): 가는 편 도착 ~ 오는 편 출발 (둘 다 상하이 현지 시각)
export function stayMinutes(out, back) {
  const a = stamp(out?.date, out?.arr, out?.nextDay), b = stamp(back?.date, back?.dep, false);
  return a == null || b == null ? null : b - a;
}
// 비행 시간(분): 한국이 상하이보다 1시간 빠르다. 모르는 공항이면 null
export function flyMinutes(f) {
  const kr = ['ICN', 'GMP'], cn = ['PVG', 'SHA'], a = stamp(f?.date, f?.dep, false), b = stamp(f?.date, f?.arr, f?.nextDay);
  const tz = kr.includes(f?.from) && cn.includes(f?.to) ? 60 : cn.includes(f?.from) && kr.includes(f?.to) ? -60 : null;
  return a == null || b == null || tz == null || b - a + tz <= 0 ? null : b - a + tz;
}
export const fmtDur = m => (m == null ? '-' : `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}`);

// 시간 조건: 가는 편 출발 12:00 이전, 오는 편 한국 도착 13:00~16:00
export const outOk = f => toMin(f?.dep) != null && toMin(f.dep) < 720;
export const inOk = f => toMin(f?.arr) != null && !f.nextDay && toMin(f.arr) >= 780 && toMin(f.arr) <= 960;

export function parseCombo(s) {
  const [opt, outId, inId] = String(s || '').split('|');
  return { opt, outId, inId };
}
export function comboFlights(flights, s) {
  const { opt, outId, inId } = parseCombo(s);
  const o = flights?.options?.[opt];
  const out = list(o?.out).find(f => f.id === outId), back = list(o?.in).find(f => f.id === inId);
  return out && back ? { opt, out, back } : null;
}
// 두 편에 맞는 추천 조합(combos): 가는 편이 outId인 것 우선, 없으면 같은 요금인 altOutIds에 있는 것
export function findCombo(flights, out, back) {
  const cs = list(flights?.combos).filter(c => c.inId === back?.id);
  return cs.find(c => c.outId === out?.id) || cs.find(c => Array.isArray(c.altOutIds) && c.altOutIds.includes(out?.id));
}
// 1인 항공가: 추천 조합(altOutIds 포함)에 맞으면 그 요금(왕복 할인), 아니면 편도 두 편 합. 모르는 가격이 있으면 null
export function comboPrice(flights, out, back) {
  const p = num(findCombo(flights, out, back)?.price);
  if (p != null) return p;
  return num(out?.price) != null && num(back?.price) != null ? out.price + back.price : null;
}
// 항공 투표 집계: 지금 자료에 없는 조합(예전 A안 등)은 뺀다
export const flightTally = (doc, flights) => Object.fromEntries(Object.entries(tally(doc?.votes?.flight)).filter(([k]) => comboFlights(flights, k)));
// 최저가 조합: 시간 조건을 더 많이 지키는 쪽 우선, 그다음 1인 항공가
export function cheapestCombo(flights, opt) {
  const o = flights?.options?.[opt];
  let best = null;
  for (const out of list(o?.out)) for (const back of list(o?.in)) {
    const price = comboPrice(flights, out, back), ok = outOk(out) + inOk(back);
    if (price != null && (!best || ok > best.ok || (ok === best.ok && price < best.price))) best = { opt, out, back, ok, price };
  }
  return best && { opt, out: best.out, back: best.back };
}

// 숙소: 3인 객실 없음(available3=false)만 제외, 필드가 없는 옛 자료는 후보로 본다
export const hotelOk = h => h?.available3 !== false;
export const hotelTotal = (h, opt) => num(h?.[`price${opt}_krw`]);
export const hotelPer = (h, opt) => num(h?.per_person_krw) ?? (hotelTotal(h, opt) != null ? hotelTotal(h, opt) / 3 : null);

// 경비 추정 (1인)
export function estimate(doc, flights, hotels, dateCompare) {
  const opt = planDateKey(dateCompare, flights);
  const b = { foodPerDayKrw: 70000, localTransportKrw: 60000, etcKrw: 50000, ...(doc?.budget || {}) };
  let combo = comboFlights(flights, doc?.decided?.flight), flightNote = '확정 조합';
  if (!combo) { combo = comboFlights(flights, leader(flightTally(doc, flights))); flightNote = '최다 득표 조합'; }
  if (!combo) { combo = cheapestCombo(flights, opt); flightNote = '최저가 조합'; }
  const flight = combo ? comboPrice(flights, combo.out, combo.back) : null;

  const hl = list(hotels?.hotels).filter(hotelOk);
  let hotel = hotelPer(hl.find(h => h.id === doc?.decided?.hotel), opt), hotelNote = '확정 숙소 1인당 (3박)';
  if (hotel == null) {
    const ps = hl.map(h => hotelPer(h, opt)).filter(v => v != null);
    hotel = ps.length ? ps.reduce((a, c) => a + c, 0) / ps.length : null;
    hotelNote = ps.length ? `${doc?.decided?.hotel ? '확정 숙소는 3인 가격 없음 · ' : ''}후보 ${ps.length}곳 1인당 평균 (3박)` : '';
  }
  const food = (num(b.foodPerDayKrw) || 0) * 4, trans = num(b.localTransportKrw) || 0, etc = num(b.etcKrw) || 0;
  const per = (flight || 0) + (hotel || 0) + food + trans + etc;
  return { opt, combo, flight, flightNote, hotel, hotelNote, food, trans, etc, per, all: per * 3 };
}

// 정산: expenses → 사람별 낸 돈/써야 할 돈/차액 + 최소 송금 목록
export function settle(expenses = {}, members = MEMBER_IDS) {
  const paid = {}, owe = {};
  for (const m of members) { paid[m] = 0; owe[m] = 0; }
  for (const e of Object.values(expenses || {})) {
    const amt = num(e?.amountKrw);
    const split = (Array.isArray(e?.split) ? e.split : []).filter(m => members.includes(m));
    if (amt == null || amt <= 0 || !members.includes(e.payer) || !split.length) continue;
    paid[e.payer] += amt;
    for (const m of split) owe[m] += amt / split.length;
  }
  const rows = members.map(m => ({ m, paid: Math.round(paid[m]), owe: Math.round(owe[m]), diff: Math.round(paid[m] - owe[m]) }));
  // 그리디: 가장 많이 받을 사람 ← 가장 많이 낼 사람 (n=3이면 최소 송금 수 보장)
  const cred = rows.filter(r => r.diff > 0).map(r => ({ m: r.m, v: r.diff }));
  const debt = rows.filter(r => r.diff < 0).map(r => ({ m: r.m, v: -r.diff }));
  const transfers = [];
  while (cred.length && debt.length) {
    cred.sort((a, b) => b.v - a.v); debt.sort((a, b) => b.v - a.v);
    const c = cred[0], d = debt[0], v = Math.min(c.v, d.v);
    if (v >= 1) transfers.push({ from: d.m, to: c.m, amount: v });
    c.v -= v; d.v -= v;
    if (c.v < 1) cred.shift();
    if (d.v < 1) debt.shift();
  }
  return { rows, transfers };
}

export function haversineKm(a, b) {
  const R = 6371, rad = x => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
const hasLL = p => num(p?.lat) != null && num(p?.lng) != null;
// 연속 장소 직선거리 합 (좌표 없는 장소는 건너뜀)
export function routeKm(places) {
  const pts = places.filter(hasLL);
  let km = 0;
  for (let i = 1; i < pts.length; i++) km += haversineKm(pts[i - 1], pts[i]);
  return km;
}

export function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const md = iso => (/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? `${+iso.slice(5, 7)}/${+iso.slice(8, 10)}` : '');
export const weekday = iso => WD[new Date(iso + 'T00:00:00Z').getUTCDay()] || '';

// closed 문자열에 해당 요일이 있는지 ("월요일 휴관", "월·화 휴무", "Mon")
export function closedOn(closed, iso) {
  if (!closed || typeof closed !== 'string' || !iso) return false;
  const day = new Date(iso + 'T00:00:00Z').getUTCDay();
  if (Number.isNaN(day)) return false;
  const w = WD[day], en = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][day];
  if (closed.includes(w + '요일')) return true;
  if (new RegExp(`(^|[\\s,·/(])${w}(?=[\\s,·/)]|$|휴)`).test(closed)) return true;
  return new RegExp(`\\b${en}`, 'i').test(closed);
}

export function dday(iso, today = new Date()) {
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const d = Date.parse(iso + 'T00:00:00Z');
  if (Number.isNaN(d)) return '';
  const n = Math.round((d - t) / 86400000);
  return n > 0 ? `D-${n}` : n === 0 ? 'D-DAY' : `D+${-n}`;
}

// rating 값: 숫자 / 문자열 / {score,count}
const RATING_LABEL = { google: '구글', trip: '트립닷컴', dianping: '다중뎬핑', tripadvisor: '트립어드바이저', other: '기타' };
export function fmtCount(n) {
  if (num(n) == null) return String(n ?? '');
  return n >= 10000 ? `${+(n / 10000).toFixed(1)}만` : n.toLocaleString('ko-KR');
}
export function ratingText(rating) {
  if (rating == null) return '';
  if (typeof rating !== 'object') return String(rating);
  return Object.entries(rating)
    .filter(([, v]) => v != null && v !== '')
    .map(([k, v]) => {
      const label = RATING_LABEL[k] || k;
      if (typeof v === 'object') {
        const s = v.score ?? v.value ?? v.rating, c = v.count ?? v.reviews;
        return `${label} ${s ?? ''}${c != null ? ` (${fmtCount(c)})` : ''}`.trim();
      }
      return `${label} ${v}`;
    })
    .join(' · ');
}
export function ratingScore(rating) {
  if (rating == null) return -1;
  if (typeof rating !== 'object') return parseFloat(rating) || -1;
  for (const k of ['google', 'trip', 'dianping', 'tripadvisor', 'other']) {
    const v = rating[k];
    const s = typeof v === 'object' && v ? v.score ?? v.value ?? v.rating : v;
    const n = parseFloat(s);
    if (Number.isFinite(n)) return n;
  }
  return -1;
}

// 금액 입력 검증: 양수, 1억 미만
export function parseAmount(s) {
  const n = Number(String(s ?? '').replace(/[,\s원]/g, ''));
  return Number.isFinite(n) && n > 0 && n < 1e8 ? n : null;
}
export const safeUrl = u => (typeof u === 'string' && /^https?:\/\//i.test(u.trim()) ? u.trim() : null);

// ?trip= 값: 16자 이상, 영문/숫자/-/_ 만
export function tripFromQuery(search, fallback) {
  const t = new URLSearchParams(search).get('trip');
  return t && /^[A-Za-z0-9_-]{16,64}$/.test(t) ? t : fallback;
}

// 일정 연산 (직렬화 가능한 설명 → 서버 최신 plan에 다시 적용)
// op: {type:'add',d,item} | {type:'edit',k,fields:{time?,memo?}} | {type:'restore',days:{dX:[...]}} | {type:'move',k,to,beforeK?} | {type:'swap',k,dir} | {type:'del',k}
// → {next:{dX:[...]}, b:블록} | null(대상이 사라짐)
export function applyPlanOp(plan, op) {
  const day = d => (Array.isArray(plan?.[d]) ? plan[d].filter(b => b && typeof b === 'object').map(b => ({ ...b })) : []);
  if (op.type === 'add') return DAYS.includes(op.d) ? { next: { [op.d]: [...day(op.d).filter(b => b.k !== op.item.k), op.item] }, b: op.item } : null;
  // 되돌리기: 그날 배열을 옛 값으로 바꾸고, 그 사이 다른 날로 옮겨진 같은 블록은 그쪽에서 뺀다
  if (op.type === 'restore') {
    const next = {};
    for (const x of DAYS) if (Array.isArray(op.days?.[x])) next[x] = op.days[x];
    const ks = new Set(Object.values(next).flat().map(b => b?.k));
    for (const x of DAYS) if (!next[x] && day(x).some(b => ks.has(b.k))) next[x] = day(x).filter(b => !ks.has(b.k));
    return Object.keys(next).length ? { next } : null;
  }
  const d = DAYS.find(x => day(x).some(b => b.k === op.k));
  if (!d) return null;
  const arr = day(d), i = arr.findIndex(b => b.k === op.k), b = arr[i];
  if (op.type === 'edit') { arr[i] = { ...b, ...(op.fields || { [op.field]: op.value }) }; return { next: { [d]: arr }, b }; }
  if (op.type === 'del') return { next: { [d]: arr.filter(x => x.k !== op.k) }, b };
  if (op.type === 'swap') {
    const j = i + op.dir;
    if (j < 0 || j >= arr.length) return null;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    return { next: { [d]: arr }, b };
  }
  if (op.type === 'move') {
    if (!DAYS.includes(op.to)) return null;
    arr.splice(i, 1);
    const dest = op.to === d ? arr : day(op.to), j = op.beforeK ? dest.findIndex(x => x.k === op.beforeK) : -1;
    dest.splice(j < 0 ? dest.length : j, 0, b);
    return { next: op.to === d ? { [d]: dest } : { [d]: arr, [op.to]: dest }, b };
  }
  return null;
}

// 조사: jo('A안', '로') → 'A안으로', jo('친구1', '가') → '친구1이'
// 받침 없는 형태로 지정: 가(이/가) 를(을/를) 는(은/는) 와(과/와) 로(으로/로)
const JO = { 가: ['이', '가'], 를: ['을', '를'], 는: ['은', '는'], 와: ['과', '와'], 로: ['으로', '로'] };
function jong(word) {
  const c = [...String(word ?? '')].reverse().find(ch => /[가-힣0-9A-Za-z]/.test(ch)); // 끝 괄호·기호 무시
  if (!c) return null;
  if (/[가-힣]/.test(c)) { const j = (c.charCodeAt(0) - 0xac00) % 28; return j === 0 ? 'none' : j === 8 ? 'rieul' : 'yes'; }
  if (/[0-9]/.test(c)) return '178'.includes(c) ? 'rieul' : '036'.includes(c) ? 'yes' : 'none'; // 일 칠 팔 / 영 삼 육
  const l = c.toLowerCase();
  return 'lr'.includes(l) ? 'rieul' : 'mn'.includes(l) ? 'yes' : 'none'; // 엘 알 / 엠 엔
}
export function jo(word, p) {
  const [withB, noB] = JO[p], j = jong(word);
  if (j == null) return `${word}${p === '로' ? '(으)로' : withB + '(' + noB + ')'}`;
  if (p === '로') return word + (j === 'yes' ? withB : noB);
  return word + (j === 'none' ? noB : withB);
}

// 긴 글: 문장 단위로 나눔 ("1.5km"처럼 점 뒤에 공백 없는 숫자는 그대로)
export const sentences = t => String(t ?? '').split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean);

// "하루 일정 예시: 07:30 A → 08:10 B ..." → {before, rows:[{time,what}], after}
// 화살표가 없거나 한 칸뿐이면 null (그냥 문장으로 보여 준다)
export function splitSchedule(text) {
  const s = String(text ?? ''), i = s.indexOf('하루 일정 예시:');
  if (i < 0) return null;
  const before = s.slice(0, i).trim(), segs = s.slice(i + 9).split('→').map(x => x.trim()).filter(Boolean);
  // 문장이 끝나는 칸(". ")에서 시간표를 끊고, 나머지(뒤 화살표 포함)는 뒤 문장으로
  let after = '';
  const ci = segs.findIndex(x => /\.\s/.test(x));
  if (ci >= 0) {
    const cut = segs[ci].search(/\.\s/);
    after = [segs[ci].slice(cut + 1).trim(), ...segs.slice(ci + 1)].join(' → ');
    segs.splice(ci, segs.length - ci, segs[ci].slice(0, cut));
  }
  if (segs.length < 2) return null;
  const rows = segs.map(x => {
    // 맨 앞 또는 중간의 시각을 시간 칸으로 ("… 13:30 입장", "16:30까지 산책")
    const m = x.match(/(\d{1,2}:\d{2}(?:\s*전후|까지)?)/);
    if (!m) return { time: '', what: x };
    return { time: m[1], what: (x.slice(0, m.index) + ' ' + x.slice(m.index + m[1].length)).replace(/\s+/g, ' ').trim() };
  });
  return { before, rows, after };
}

// 주의 문구 강조용
export const WARN_WORDS = ['폐업', '휴업', '확인 못 함', '자료마다 다름'];
