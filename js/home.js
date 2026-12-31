import { tallyMulti, flightTally, comboFlights, list, hotelOk, leader, dday, estimate, won, DAYS, MEMBER_IDS } from './calc.js';
import { S, esc, memberName, names, btn, ic } from './ui.js';
import { tripDates } from './date.js';
import { comboLabel } from './flight.js';
import { areaName, hotelName } from './hotel.js';
import { logLine } from './log.js';
import { progress } from './check.js';

const step = (n, href, title, state, text) => `<a class="step ${state}" href="#${href}"><span class="dot">${state === 'done' ? ic('check', 18) : n}</span>
  <span class="step-t"><b>${title}</b><span class="step-s">${esc(text)}</span></span>${ic('next', 20)}</a>`;
const menu = (href, title, sub = '') => `<a class="menu-row" href="#${href}"><b>${title}</b><span>${esc(sub)}</span>${ic('next', 20)}</a>`;

// 홈 화면 아이콘으로 열었는지 (navigator.standalone은 아이폰)
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// 내가 할 일 한 가지: [문구, 버튼, 주소]
function todo(d, dec, placed) {
  const liked = Object.values(d.likes || {}).some(l => l?.[S.me]);
  if (!dec.flight && !comboFlights(S.data.flights, d.votes?.flight?.[S.me])) return ['항공 투표를 아직 안 했어요', '투표하기', 'flight'];
  if (!dec.hotel && !d.votes?.hotel?.[S.me]?.length) return ['마음에 드는 숙소를 찜해 주세요', '숙소 보기', 'hotel'];
  if (!liked) return ['가고 싶은 곳을 찜해 주세요', '여행지 보기', 'places'];
  if (!placed) return ['일정이 아직 비어 있어요', '일정 짜기', 'plan'];
  const p = progress(), left = p.total - p.by(S.me);
  if (left > 0) return [`준비물이 ${left}개 남았어요`, '확인하기', 'check'];
  return ['지금 할 일을 모두 마쳤어요', '', ''];
}

export function view() {
  const d = S.doc || {}, dec = d.decided || {}, trip = tripDates();
  const placed = DAYS.reduce((a, k) => a + (Array.isArray(d.plan?.[k]) ? d.plan[k].length : 0), 0);
  const e = estimate(d, S.data.flights, S.data.hotels, S.data.dateCompare), now = Date.now(), p = progress();
  const online = MEMBER_IDS.filter(m => { const t = d.presence?.[m]?.toMillis?.(); return t && now - t < 120000; });

  const ft = flightTally(d, S.data.flights), voted = MEMBER_IDS.filter(m => Object.values(ft).some(ms => ms.includes(m)));
  const fdec = comboFlights(S.data.flights, dec.flight) && dec.flight, flost = dec.flight && !fdec && S.data.flights;
  const flight = fdec ? ['done', comboLabel(fdec)] : flost ? ['redo', '다시 정하기 · 확정한 항공편이 자료에 없어요']
    : voted.length === 3 ? ['now', `3명 모두 투표 · 1위 ${comboLabel(leader(ft))}`]
    : voted.length ? ['now', `${names(voted)} 투표 · ${3 - voted.length}명 남음`] : ['now', '아직 투표가 없어요'];

  const hotels = list(S.data.hotels?.hotels), ok = new Set(hotels.filter(hotelOk).map(h => h.id));
  const ht = Object.fromEntries(Object.entries(tallyMulti(d.votes?.hotel)).filter(([id]) => ok.has(id))), hn = Object.keys(ht).length;
  const hotel = dec.hotel && hotels.length && !ok.has(dec.hotel) ? ['redo', `다시 정하기 · ${hotelName(dec.hotel)}에 3인 객실 없음`]
    : dec.hotel ? ['done', hotelName(dec.hotel)]
    : dec.hotelArea ? ['now', `지역 확정 ${areaName(dec.hotelArea)}${hn ? ` · 찜 ${hn}곳` : ''}`]
    : hn ? ['now', `찜 ${hn}곳 · 1위 ${hotelName(leader(ht))}`] : ['now', '아직 찜한 숙소가 없어요'];

  const [msg, label, href] = S.me ? todo(d, dec, placed) : ['내 이름을 먼저 골라 주세요', '나는 누구?', ''];
  return `<div class="hero"><h2>2027 상하이 3박4일</h2><p>${esc([trip.label, dday(trip.start)].filter(Boolean).join(' · ') || '날짜 자료 준비 중')}</p></div>
  <div class="card todo"><p><b>${esc(msg)}</b></p>${!S.me ? btn(label, 'who', {}, 'primary') : href ? `<a class="btn primary" href="#${href}">${label}</a>` : ''}</div>
  <section class="card steps"><h3>결정 진행</h3>
    ${step(1, 'date', '날짜', S.data.dateCompare?.fixed ? 'done' : 'now', trip.label ? `${S.data.dateCompare.fixed ? '확정 · ' : ''}${trip.label}` : '자료 준비 중')}
    ${step(2, 'flight', '항공', ...flight)}
    ${step(3, 'hotel', '숙소', ...hotel)}
    ${step(4, 'plan', '일정', 'now', placed ? `${placed}곳 넣음` : '아직 비어 있어요')}
  </section>
  <a class="card cost" href="#money"><span>1인 예상 경비</span><b class="big">${won(e.per)}</b><span class="more">자세히 ${ic('next', 18)}</span></a>
  <section class="card menus">
    ${menu('money', '경비·정산')}${menu('check', '준비물 체크리스트', p.all ? `${p.pct}%` : '')}${menu('log', '변경 기록')}${menu('date', '날짜 정보')}${standalone() ? '' : menu('install', '홈 화면에 추가하는 법')}
  </section>
  <section class="card"><h3>최근 변경</h3>
    ${S.log.items.slice(0, 3).map(l => logLine(l, false)).join('') || '<p class="muted">아직 변경이 없습니다.</p>'}</section>
  <p class="note">지금 접속 중: ${online.length ? esc(online.map(memberName).join(', ')) : '없음'} · <a href="#credits">사진 출처</a></p>`;
}

export const install = {
  view: () => `<p class="top-note">홈 화면에 추가하면 주소창 없이 앱처럼 열립니다. 카카오톡 안에서 열었다면 먼저 사파리나 크롬으로 다시 열어 주세요.</p>
  <div class="card"><h3>아이폰 (사파리)</h3><ol>
    <li>공유 버튼(네모에서 위로 나가는 화살표)을 누릅니다. 안 보이면 점 세 개 버튼 안에 있습니다.</li>
    <li>목록을 내려 "홈 화면에 추가"를 누릅니다.</li>
    <li>오른쪽 위 "추가"를 누릅니다.</li></ol></div>
  <div class="card"><h3>안드로이드 (크롬)</h3><ol>
    <li>오른쪽 위 점 세 개 메뉴를 누릅니다.</li>
    <li>"홈 화면에 추가"를 누릅니다.</li>
    <li>"설치" 또는 "추가"를 누릅니다.</li></ol></div>
  <p class="note">아이콘으로 처음 열면 이름을 다시 골라야 할 수 있습니다. 투표와 일정은 그대로 이어집니다. 인터넷 연결은 필요합니다.</p>`,
};
