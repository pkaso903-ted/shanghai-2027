import { tallyMulti, flightTally, comboFlights, list, hotelOk, leader, dday, estimate, won, DAYS, MEMBER_IDS } from './calc.js';
import { S, esc, memberName, badge } from './ui.js';
import { tripDates } from './date.js';
import { comboLabel } from './flight.js';
import { areaName, hotelName } from './hotel.js';
import { logLine } from './log.js';

const counts = (t, label) => Object.entries(t).sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `${label(k)} ${v.length}`).join(' : ');

export function view() {
  const d = S.doc || {}, dec = d.decided || {}, trip = tripDates(), dd = dday(trip.start);
  const stat = (title, href, decidedVal, decLabel, t, label) => `<a class="stat" href="#${href}"><b>${title}</b>
    ${decidedVal ? `${badge('확정', 'ok')}<br>${esc(decLabel(decidedVal))}` : Object.keys(t).length ? `${badge('투표 중', 'warn')}<br>${esc(counts(t, label))}` : badge('투표 전')}</a>`;
  const placed = DAYS.reduce((a, k) => a + (Array.isArray(d.plan?.[k]) ? d.plan[k].length : 0), 0);
  const e = estimate(d, S.data.flights, S.data.hotels, S.data.dateCompare);
  const now = Date.now();
  const online = MEMBER_IDS.filter(m => { const t = d.presence?.[m]?.toMillis?.(); return t && now - t < 120000; });
  const ft = flightTally(d, S.data.flights), fl = leader(ft), fdec = comboFlights(S.data.flights, dec.flight) && dec.flight;
  const hotels = list(S.data.hotels?.hotels), noRoom = new Set(hotels.filter(h => !hotelOk(h)).map(h => h.id));
  const lost = dec.hotel && hotels.length && !hotels.some(h => h.id === dec.hotel && hotelOk(h));
  const ht = Object.fromEntries(Object.entries(tallyMulti(d.votes?.hotel)).filter(([id]) => !noRoom.has(id)));
  return `<div class="hero"><h1>2027 상하이 3박4일</h1><p class="big">${dd || '날짜 자료 준비 중'}</p></div>
  <div class="stat-grid">
    <a class="stat" href="#date"><b>날짜</b>${trip.label ? `${S.data.dateCompare.fixed ? badge('확정', 'ok') + '<br>' : ''}${esc(String(trip.label).replace(/\s*~\s*/, '~'))}` : badge('자료 준비 중')}</a>
    <a class="stat" href="#flight"><b>항공</b>${fdec ? `${badge('확정', 'ok')}<br>${esc(comboLabel(fdec))}` : fl ? `${badge('투표 중', 'warn')}<br>1위 ${ft[fl].length}표: ${esc(comboLabel(fl))}` : badge('투표 전')}</a>
    ${lost ? `<a class="stat" href="#hotel"><b>숙소</b>${badge('다시 정하기', 'warn')}<br>${esc(hotelName(dec.hotel))}<br><small>확정했지만 3인 객실 없음</small></a>` : dec.hotel || !dec.hotelArea ? stat('숙소', 'hotel', dec.hotel, hotelName, ht, hotelName)
      : `<a class="stat" href="#hotel"><b>숙소</b>${badge('지역 확정', 'ok')}<br>${esc(areaName(dec.hotelArea))}</a>`}
    <a class="stat" href="#plan"><b>일정</b>${placed ? badge(`${placed}곳 배치`, 'pri') : badge('비어 있음')}<br><small>찜 ${Object.keys(d.likes || {}).filter(k => Object.values(d.likes[k] || {}).some(Boolean)).length}곳</small></a>
  </div>
  <div class="card"><div class="row between"><b>1인 예상 경비</b><span class="big">${won(e.per)}</span></div><small class="muted">3인 ${won(e.all)} · <a class="btn small" href="#money">자세히</a></small></div>
  <div class="card"><b>접속 중</b> ${online.length ? online.map(m => badge(memberName(m), 'ok')).join(' ') : '<span class="muted">최근 2분 내 활동 없음</span>'}</div>
  <div class="card"><div class="row between"><h3>최근 변경</h3><a class="btn small" href="#log">전체 보기</a></div>
    ${S.log.items.slice(0, 5).map(logLine).join('') || '<p class="muted">아직 변경이 없습니다.</p>'}</div>`;
}
