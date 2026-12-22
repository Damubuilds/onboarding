// The course look: a player on top, lessons by module beside it, tabs below. Used by guides and by any form with this look.
import { h, rich, safeUrl } from './ui.js';
import { t } from './lang.js';

export const length = m => { m = Math.round(Number(m) || 0); return !m ? '' : m < 60 ? t('{n} min', { n: m }) : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };
const sum = list => list.reduce((a, s) => a + (Number(s.minutes) || 0), 0);
/** A form that only asks questions has sections, not lessons. */
const asks = lessons => lessons.length > 0 && lessons.every(s => s.kind === 'Questions'), noun = lessons => asks(lessons) ? 'Sections' : 'Lessons';
export const lessonsText = (n, form) => t(form ? (n === 1 ? '1 section' : '{n} sections') : n === 1 ? '1 lesson' : '{n} lessons', { n });
export const askText = s => s.asks && s.kind !== 'Questions' ? t(s.asks === 1 ? '1 question' : '{n} questions', { n: s.asks }) : '';
export const countText = lessons => lessonsText(lessons.length, asks(lessons));
/** Lessons next to each other that name the same module belong together. */
export function modules(lessons) {
  const out = [];
  lessons.forEach((s, i) => { if (!out.length || out.at(-1).name !== (s.module || '')) out.push({ name: s.module || '', items: [] }); out.at(-1).items.push({ ...s, i }); });
  return out;
}
const css = url => url ? `background-image:url("${url.replace(/["\\]/g, encodeURIComponent)}")` : null;
const thumb = (url, badge) => h('span.thumbnail', { style: css(safeUrl(url)) }, badge && h('b', null, badge));

/** The accordion of modules. open(i) starts a lesson; without it the list only shows what is inside. */
export function lessonList(lessons, { cover, done = [], at = -1, open, after, locked } = {}) {
  const groups = modules(lessons);
  return h('div.lessons', null, groups.map((m, n) => {
    const got = m.items.filter(s => done.includes(s.id)).length;
    return h('details', { open: groups.length < 4 || (at < 0 ? n === 0 : m.items.some(s => s.i === at)) },
      h('summary', null, thumb(m.items[0].thumb || cover, groups.length > 1 && `M${n + 1}`), h('span', null, h('strong', null, m.name || t(noun(lessons))), h('small', null, [open ? t('{done}/{n} complete', { done: got, n: m.items.length }) : lessonsText(m.items.length, asks(lessons)), length(sum(m.items))].filter(Boolean).join(' · ')), open && h('i.meter', { 'aria-hidden': 'true' }, h('i', { style: `width:${got / m.items.length * 100}%` })))),
      h('ol', null, m.items.map(s => {
        const ok = done.includes(s.id), body = [h(`span.mark${ok ? '.ok' : ''}`, { 'aria-hidden': 'true' }, ok ? '✓' : s.kind === 'Video' ? '▶' : s.i + 1), h('span', null, s.title, h('small', null, [ok && t('Done'), locked?.(s.i) && t('Locked'), t(s.kind), askText(s), length(s.minutes)].filter(Boolean).join(' · ')))];
        return h('li', null, open ? h('button', { type: 'button', disabled: locked?.(s.i), 'aria-current': s.i === at ? 'step' : null, onclick: () => open(s.i) }, body) : h('div', null, body));
      })));
  }), after);
}
export const lessonsPanel = (lessons, o) => h('section.cpanel', null, h('div.phead', null, h('h2', null, t(noun(lessons))), o.open && h('span.count', null, `${lessons.filter(s => o.done.includes(s.id)).length}/${lessons.length}`)),
  h('p.muted', null, [modules(lessons).length > 1 && t('{n} modules', { n: modules(lessons).length }), countText(lessons), length(sum(lessons))].filter(Boolean).join(' · ')), lessonList(lessons, o));

export function glance(c, lessons) {
  const rows = [[noun(lessons), lessons.length], ['Length', length(sum(lessons))], ['Topic', c.topic], ['Level', c.level], ['Host', c.host], ['Downloads', c.files?.length]].filter(x => x[1]);
  return h('section.cpanel', null, h('h2', null, t('At a glance')), h('dl.glance', null, rows.map(([k, v]) => h('div', null, h('dt', null, t(k)), h('dd', null, v)))));
}
/** The big picture on top when there is no video to play. */
export const hero = ({ title, label, meta, image, play, playLabel, slim }) => h(slim ? 'div.hero.slim' : 'div.hero', { style: css(safeUrl(image)) }, play && h('button.play', { type: 'button', 'aria-label': playLabel, onclick: play }, '▶'),
  h('div.herotext', null, label && h('p.kicker', null, label), h('h1', { tabindex: -1 }, title), meta && h('p', null, meta)));
export const labelOf = c => [c.topic, c.level].filter(Boolean).join(' · ');
export const strip = (done, n, lessons = []) => { const pct = n ? Math.round(done / n * 100) : 0; return h('div.strip', null, h('div', null, h('span', null, t(asks(lessons) ? '{done} of {n} sections complete' : '{done} of {n} lessons complete', { done, n })), h('b', null, pct + '%')), h('i.meter', { 'aria-hidden': 'true' }, h('i', { style: `width:${pct}%` }))); };

const lines = text => String(text ?? '').split('\n').map(x => x.trim()).filter(Boolean);
function overview({ description, course: c, lessons }) {
  const learn = lines(c.learn), before = lines(c.before), tiles = [[noun(lessons), lessons.length], ['Modules', modules(lessons).length], ['Length', length(sum(lessons))], ['Level', c.level]].filter(x => x[1]);
  return h('div.stackd', null, description && h('p.about', null, rich(description)), h('dl.tiles', null, tiles.map(([k, v]) => h('div', null, h('dt', null, t(k)), h('dd', null, v)))),
    learn.length > 0 && h('div', null, h('h3', null, t('What you will be able to do')), h('ul.ticks', null, learn.map(x => h('li', null, x)))), before.length > 0 && h('div', null, h('h3', null, t('Before you start')), h('ul.ticks.dots', null, before.map(x => h('li', null, x)))));
}
function hostCard(c, ask) {
  const photo = safeUrl(c.photo), book = safeUrl(c.booking);
  return h('div.host', null, photo ? h('img', { src: photo, alt: '' }) : h('span.initials', { 'aria-hidden': 'true' }, c.host.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase()),
    h('div', null, h('h3', null, c.host), c.role && h('p.muted', null, c.role), c.bio && h('p.about', null, rich(c.bio)), h('div.go', null, book && h('a.btn', { href: book, target: '_blank', rel: 'noopener' }, t('Book a call')), ask && h('button.btn.primary', { type: 'button', onclick: ask }, t('Ask a question')))));
}
const fileList = files => h('ul.rows', null, files.map(x => h('li', null, h('span', null, x.label || t('File'), x.size && h('small', null, x.size)), h('a.btn', { href: safeUrl(x.url), target: '_blank', rel: 'noopener' }, t('Open')))));

let chosen = 'overview'; // the tab stays put while you move from lesson to lesson
/** Tabs under the player. ask: the conversation, when there is one. Returns the box, with pick(id) to open a tab. */
export function tabs(d, list, ask) {
  const c = d.course, files = (c.files ?? []).filter(x => safeUrl(x.url)), body = h('div.tabbody', { role: 'tabpanel' }), bar = h('div.ctabs', { role: 'tablist' });
  const all = [['overview', 'Overview', () => overview(d)], ['lessons', noun(d.lessons), () => lessonList(d.lessons, list)], c.host && ['host', 'Host', () => hostCard(c, ask && (() => pick('ask')))], files.length > 0 && ['files', 'Resources', () => fileList(files)], ask && ['ask', 'Ask a question', ask]].filter(Boolean);
  const pick = id => { const x = all.find(y => y[0] === id) ?? all[0]; chosen = x[0]; bar.replaceChildren(...all.map(([k, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === x[0]), onclick: () => pick(k) }, t(label)))); body.replaceChildren(x[2]()); };
  pick(chosen);
  return Object.assign(h('section.cpanel', null, bar, body), { pick });
}
export const layout = (main, side) => h('div.course', null, h('main', null, main), h('aside', { 'aria-label': t('Lessons') }, side));

/** The catalogue in the portal: folders inside folders, search, filter by topic or progress, start or go on. */
export function catalogue(guides, act) {
  const q = h('input', { type: 'search', placeholder: t('Search'), 'aria-label': t('Search') }), chips = h('div.chips'), dirs = h('div.dirs'), grid = h('div.guides', { 'aria-live': 'polite' });
  const going = g => g.token && !g.finished, topics = [...new Set(guides.map(g => g.topic).filter(Boolean))], filters = { all: ['All', () => true], going: ['In progress', going], done: ['Finished', g => g.finished], ...Object.fromEntries(topics.map(x => ['t:' + x, [x, g => g.topic === x]])) }; let on = 'all';
  let at = ''; const within = (g, dir) => !dir || g.folder === dir || g.folder?.startsWith(dir + '/'), go = dir => { at = dir; draw(); };
  const draw = () => {
    const found = q.value.trim() || on !== 'all', path = at ? at.split('/') : [], inside = [...new Set(guides.filter(g => within(g, at) && g.folder && g.folder !== at).map(g => g.folder.split('/').slice(0, path.length + 1).join('/')))].sort();
    dirs.replaceChildren(...[at && h('nav.crumbs', { 'aria-label': t('Folders') }, h('button.clear', { type: 'button', onclick: () => go('') }, t('All')), path.map((x, i) => [' / ', h('button.clear', { type: 'button', 'aria-current': i === path.length - 1 ? 'true' : null, onclick: () => go(path.slice(0, i + 1).join('/')) }, x)])),
      !found && inside.length > 0 && h('div.dirgrid', null, inside.map(x => { const list = guides.filter(g => within(g, x)), ok = list.filter(g => g.finished).length; return h('button.dir', { type: 'button', onclick: () => go(x) }, h('strong', null, x.split('/').at(-1)), h('small', null, [t(list.length === 1 ? '1 visual onboard' : '{n} visual onboards', { n: list.length }), ok > 0 && t('{n} finished', { n: ok })].filter(Boolean).join(' · '))); }))].filter(Boolean));
    chips.replaceChildren(...Object.entries(filters).filter(([k, [, test]]) => k === on || guides.some(test)).map(([k, [label]]) => h('button.chip', { type: 'button', 'aria-pressed': String(k === on), onclick: () => { on = k; draw(); } }, t(label))));
    const rows = guides.filter(filters[on][1]).filter(g => found ? within(g, at) : (g.folder ?? '') === at).filter(g => `${g.title} ${g.topic} ${g.description} ${g.host}`.toLowerCase().includes(q.value.trim().toLowerCase()));
    grid.replaceChildren(...rows.length ? rows.map(g => h('article.guide', null, h('div.cover', { style: css(safeUrl(g.cover)) }, labelOf(g) && h('span.badge', null, labelOf(g)), g.finished && h('span.badge.ok', null, t('Finished'))), h('div.gbody', null, h('h3', null, g.title), g.description && h('p.muted', null, g.description),
      h('p.gmeta', null, [g.host, lessonsText(g.total), length(g.minutes)].filter(Boolean).join(' · ')), g.token && strip(g.done, g.total), h('button.btn.primary', { type: 'button', onclick: () => act(g) }, t(g.finished ? 'Watch again' : g.token ? 'Continue' : 'Start'))))) : inside.length && !found ? [] : [h('p.notetext', null, t('Nothing matches.'))]);
  };
  q.addEventListener('input', draw); draw();
  return h('div.catalogue', null, guides.length > 3 && q, guides.length > 1 && chips, dirs, grid);
}
