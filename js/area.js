// 여행지 > 지역 안내 (data/areas.json) + 지역 상세 (#area/<key>)
import { list } from './calc.js';
import { S, esc, empty, badge, info, prose, hashParts, backBtn } from './ui.js';
import { placeById, shortCard, localPhoto, richText } from './place.js';

const areas = () => list(S.data.areas?.areas).filter(a => a.key && a.name);
const strs = a => (Array.isArray(a) ? a.filter(x => typeof x === 'string' && x.trim()) : []);
const txt = v => (typeof v === 'string' ? v : '');
const photo = a => localPhoto(a.photo);
const GROUPS = [['city', '시내'], ['daytrip', '근교 당일치기']];

const card = a => `<a class="card acard" href="#area/${esc(encodeURIComponent(a.key))}">
  ${photo(a) ? `<img class="aphoto" src="${esc(photo(a))}" alt="" loading="lazy" onerror="this.remove()">` : ''}
  <div class="acard-b"><h3 class="ct">${esc(a.name)}</h3>
    ${txt(a.summary) ? `<p>${esc(a.summary)}</p>` : ''}
    ${strs(a.vibe).length ? `<p class="vibe">${strs(a.vibe).map(v => badge(v, 'pri')).join('')}</p>` : ''}
    <small>장소 ${strs(a.place_ids).filter(placeById).length}곳</small></div>
</a>`;

export function view() {
  const all = areas();
  if (!all.length) return `<h2>지역 안내</h2>${empty()}`;
  const other = all.filter(a => !GROUPS.some(([k]) => k === a.type));
  return `<h2>지역 안내</h2>
  <p class="muted">지역을 누르면 소개, 가는 법, 할 일, 그 지역 장소가 나옵니다.</p>
  ${[...GROUPS, ['', '기타']].map(([k, label]) => {
    const g = k ? all.filter(a => a.type === k) : other;
    return g.length ? `<h3>${label} <small>${g.length}곳</small></h3><div class="grid two">${g.map(card).join('')}</div>` : '';
  }).join('')}`;
}

export const detail = {
  view() {
    const a = areas().find(x => String(x.key) === hashParts().param);
    if (a) S.ui.placeBack = 'area/' + encodeURIComponent(a.key);
    if (!a) return `${backBtn('areas')}${empty('없는 지역입니다')}`;
    const places = strs(a.place_ids).map(placeById).filter(Boolean), must = strs(a.must_do), tips = strs(a.tips);
    const tbl = info([['추천 시간', txt(a.best_time)], ['소요', txt(a.time_needed)], ['먹거리', txt(a.food) && prose(a.food), { html: true }]]);
    return `${backBtn('areas', '지역 목록')}
    <article class="pdetail">
      ${photo(a) ? `<img class="photo big" src="${esc(photo(a))}" alt="${esc(a.name)}" onerror="this.remove()">` : ''}
      <h2>${esc(a.name)} ${badge(a.type === 'daytrip' ? '근교' : '시내')}</h2>
      ${txt(a.summary) ? `<p class="lead">${esc(a.summary)}</p>` : ''}
      ${strs(a.vibe).length ? `<p class="vibe">${strs(a.vibe).map(v => badge(v, 'pri')).join('')}</p>` : ''}
      ${txt(a.intro) ? `<section class="card"><h3>소개</h3><p>${prose(a.intro)}</p></section>` : ''}
      ${tbl ? `<section class="card"><h3>한눈에</h3>${tbl}</section>` : ''}
      ${txt(a.getting_there) ? `<section class="card"><h3>가는 법</h3>${richText(a.getting_there)}</section>` : ''}
      ${must.length ? `<section class="card"><h3>할 일</h3><ol class="numl">${must.map(m => `<li>${esc(m)}</li>`).join('')}</ol></section>` : ''}
      ${tips.length ? `<div class="box info"><b>팁</b><ul>${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
      <h3>이 지역 장소 <small>${places.length}곳</small></h3>
      ${places.length ? `<div class="grid two">${places.map(shortCard).join('')}</div>` : empty('연결된 장소가 없습니다')}
    </article>`;
  },
};
