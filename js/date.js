import { list, jo, planDateKey } from './calc.js';
import { S, esc, empty, link, memberName, commentsBox, badge, info } from './ui.js';
import { commit } from './app.js';

// 여행 날짜 {label, start, end, nights, leave, decidedAt?}: fixed 우선, 없으면(옛 자료) 해당 안의 값
export function tripDates() {
  const d = S.data.dateCompare, o = d?.options?.[planDateKey(d, S.data.flights)];
  return { ...o, label: o?.range, ...d?.fixed };
}

// 확정/해제 공통 (decided.<key>)
export function decide(key, value, labelFn) {
  const before = S.doc?.decided?.[key] ?? null;
  const text = value == null ? `${jo(memberName(S.me), '가')} ${labelFn.title} 확정 해제` : `${jo(memberName(S.me), '가')} ${jo(labelFn.title, '를')} ${jo(labelFn(value), '로')} 확정`;
  if (!confirm(value == null ? `${labelFn.title} 확정을 해제할까요?` : `${jo(labelFn.title, '를')} ${jo(`"${labelFn(value)}"`, '로')} 확정할까요?`)) return;
  commit([{ path: ['decided', key], value }, { path: ['decided', 'by'], value: S.me }, { path: ['decided', 'at'], value: Date.now() }],
    { action: 'decide', target: `decided.${key}`, before, after: value, text });
}

export function view() {
  const d = S.data.dateCompare, k = planDateKey(d, S.data.flights), t = tripDates(), rows = list(d?.rows);
  if (!t.label && !rows.length) return `<h2>여행 날짜</h2>${empty()}`;
  return `<h2>여행 날짜</h2>
  <div class="card hl">
    <div class="card-h"><h3 class="ct">${d.fixed ? `여행 날짜 확정 ${badge('확정', 'ok')}` : '여행 날짜'}</h3>
      <p class="big">${esc(t.label)}</p></div>
    ${info([['숙박', t.nights], ['연차', t.leave], ['확정일', t.decidedAt],
      ...rows.map(r => [r.k, [r[k] && esc(r[k]), r.note && `<small>${esc(r.note)}</small>`].filter(Boolean).join('<br>'), { html: true }])])}
    ${d.checkedAt ? `<small class="muted">조회일 ${esc(d.checkedAt)}</small>` : ''}
    ${commentsBox('sec:date')}
  </div>
  ${list(d.sources).length ? `<div class="card"><h3>출처</h3><ul>${list(d.sources).map(s => `<li class="src">${link(s.u, s.t)}</li>`).join('')}</ul></div>` : ''}`;
}
