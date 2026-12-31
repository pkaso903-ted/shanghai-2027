// 여행지의 지역 카드 (data/areas.json) + 지역 상세 (#area/<key>)
import { list } from './calc.js';
import { S, esc, empty, badge, info, prose, hashParts, photoBox } from './ui.js';
import { placeById, placeCard, localPhoto, richText } from './place.js';

export const areas = () => list(S.data.areas?.areas).filter(a => a.key && a.name);
const strs = a => (Array.isArray(a) ? a.filter(x => typeof x === 'string' && x.trim()) : []);
const txt = v => (typeof v === 'string' ? v : '');
const photo = a => localPhoto(a.photo);
export const areaCard = a => `<a class="card pic acard" href="#area/${esc(encodeURIComponent(a.key))}">${photoBox(photo(a), a.name)}
  <span class="pic-b"><b class="ct one">${esc(a.name)}</b><span>장소 ${strs(a.place_ids).filter(placeById).length}곳</span></span></a>`;

export const detail = {
  view() {
    const a = areas().find(x => String(x.key) === hashParts().param);
    if (!a) return empty('없는 지역입니다');
    const places = strs(a.place_ids).map(placeById).filter(Boolean), must = strs(a.must_do), tips = strs(a.tips);
    const tbl = info([['추천 시간', txt(a.best_time)], ['소요', txt(a.time_needed)], ['먹거리', txt(a.food) && prose(a.food), { html: true }]]);
    return `<article class="pdetail">
      ${photo(a) ? `<div class="hero-ph">${photoBox(photo(a), a.name)}</div>` : ''}
      <h2>${esc(a.name)} ${badge(a.type === 'daytrip' ? '근교' : '시내')}</h2>
      ${txt(a.summary) ? `<p class="lead">${esc(a.summary)}</p>` : ''}
      ${strs(a.vibe).length ? `<p class="vibe">${strs(a.vibe).map(v => badge(v, 'pri')).join('')}</p>` : ''}
      ${txt(a.intro) ? `<section class="card"><h3>소개</h3><p>${prose(a.intro)}</p></section>` : ''}
      ${tbl ? `<section class="card"><h3>한눈에</h3>${tbl}</section>` : ''}
      ${txt(a.getting_there) ? `<section class="card"><h3>가는 법</h3>${richText(a.getting_there)}</section>` : ''}
      ${must.length ? `<section class="card"><h3>할 일</h3><ol class="numl">${must.map(m => `<li>${esc(m)}</li>`).join('')}</ol></section>` : ''}
      ${tips.length ? `<div class="box info"><b>팁</b><ul>${tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
      <h3>이 지역 장소 <small>${places.length}곳</small></h3>
      ${places.length ? places.map(placeCard).join('') : empty('연결된 장소가 없습니다')}
    </article>`;
  },
};
