// The course look: a player on top, lessons by module beside it, tabs below. Used by guides and by any form with this look.
import { h, rich, safeUrl, crumbs, when, icon } from './ui.js';
import { t } from './lang.js';
import { TYPES, STATUS } from './rules.js';
import { GUESTS } from './blocks.js';

export const length = m => { m = Math.round(Number(m) || 0); return !m ? '' : m < 60 ? t('{n} min', { n: m }) : `${Math.floor(m / 60)}h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}m` : ''}`; };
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
/** The picture over your own colour, which shows until it is there, or when it never comes. */
const css = url => url ? `background-image:url("${url.replace(/["\\]/g, encodeURIComponent)}"),radial-gradient(circle at 80% 0,color-mix(in srgb,var(--primary) 60%,#0c0909),#0f0d0c)` : null;
const thumb = (url, badge) => h('span.thumbnail', { style: css(safeUrl(url)) }, badge && h('b', null, badge));

/** The accordion of modules. open(i) starts a lesson; without it the list only shows what is inside. extra(lesson): a button beside it. */
function lessonList(lessons, { cover, done = [], at = -1, open, after, locked, extra } = {}) {
  const groups = modules(lessons), all = () => [...box.querySelectorAll('details')];
  const box = h('div.lessons', null, groups.length > 1 && h('button.clear.expand', { type: 'button', onclick: () => { const shut = all().some(d => !d.open); for (const d of all()) d.open = shut; } }, t('Open or close all')), groups.map((m, n) => {
    const got = m.items.filter(s => done.includes(s.id)).length;
    return h(groups.length > 1 || m.name ? 'details' : 'details.plain', { open: groups.length < 4 || (at < 0 ? n === 0 : m.items.some(s => s.i === at)) },
      h('summary', null, thumb(m.items[0].thumb || cover, groups.length > 1 && `M${n + 1}`), h('span', null, h('strong', null, m.name || t(noun(lessons))), h('small', null, [open ? t('{done}/{n} complete', { done: got, n: m.items.length }) : lessonsText(m.items.length, asks(lessons)), length(sum(m.items))].filter(Boolean).join(' · ')), open && h('i.meter', { 'aria-hidden': 'true' }, h('i', { style: `width:${got / m.items.length * 100}%` }))), icon('chev')),
      h('ol', null, m.items.map(s => {
        const ok = done.includes(s.id), body = [h(`span.mark${ok ? '.ok' : ''}`, { 'aria-hidden': 'true' }, ok ? '✓' : s.kind === 'Video' ? '▶' : s.i + 1), h('span', null, s.title, h('small', null, [ok && t('Done'), locked?.(s.i) && t('Locked'), t(s.kind), askText(s), length(s.minutes)].filter(Boolean).join(' · ')))];
        return h(extra ? 'li.with' : 'li', null, open ? h('button', { type: 'button', disabled: locked?.(s.i), 'aria-current': s.i === at ? 'step' : null, onclick: () => open(s.i) }, body) : h('div', null, body), extra?.(s));
      })));
  }), after);
  return box;
}
export function lessonsPanel(lessons, o) {
  const done = o.open && lessons.filter(s => o.done.includes(s.id)).length;
  return h('section.cpanel', null, h('div.phead', null, h('h2', null, t(noun(lessons))), o.open && h('span.count', null, `${done}/${lessons.length}`)), o.open && h('i.meter', { 'aria-hidden': 'true' }, h('i', { style: `width:${done / lessons.length * 100}%` })),
  h('p.muted', null, [modules(lessons).length > 1 && t('{n} modules', { n: modules(lessons).length }), countText(lessons), length(sum(lessons))].filter(Boolean).join(' · ')), lessonList(lessons, o));
}
/** The lesson after this one, as a picture to press. */
export function upNext(lessons, { cover, at, open, locked }) {
  const i = at + 1, s = lessons[i];
  return s && h('button.upnext', { type: 'button', disabled: locked(i), onclick: () => open(i) }, h('span.still', { style: css(safeUrl(s.thumb || cover)) }, h('b.badge', null, t('Up next')), h('i.dot', { 'aria-hidden': 'true' }, '▶'), s.minutes > 0 && h('b.badge.len', null, length(s.minutes))),
    h('span.about', null, h('small', null, [t('Lesson {n} of {total}', { n: i + 1, total: lessons.length }), locked(i) && t('Finish this lesson first.')].filter(Boolean).join(' · ')), h('strong', null, s.title)));
}

export function glance(c, lessons) {
  const rows = [[noun(lessons), lessons.length], ['Length', length(sum(lessons))], ['Topic', c.topic], ['Level', c.level], ['Host', [c.host, ...(c.guests ?? []).filter(g => !g.as && g.name).map(g => g.name)].filter(Boolean).join(', ')], ['Downloads', c.files?.length]].filter(x => x[1]);
  return h('section.cpanel', null, h('h2', null, t('At a glance')), h('dl.glance', null, rows.map(([k, v]) => h('div', null, h('dt', null, t(k)), h('dd', null, v)))));
}
/** The big picture on top when there is no video to play. */
export function hero({ title, label, meta, image, play, playLabel, slim }) {
  const box = h(slim ? 'div.hero.slim' : 'div.hero', { style: css(safeUrl(image)) }, play && h('button.play', { type: 'button', 'aria-label': playLabel, onclick: play }, '▶'),
    h('div.herotext', null, label && h('p.kicker', null, label), h('h1', { tabindex: -1 }, title), meta && h('p', null, meta)));
  // YouTube's small picture is blurred at this size. The large one is not there for every video: a tiny grey one comes instead
  if (/^https:\/\/i\.ytimg\.com\/vi\/[\w-]+\/mqdefault\.jpg$/.test(image)) { const big = new Image(); big.onload = () => { if (big.naturalWidth > 640) box.style.cssText = css(big.src); }; big.src = image.replace('mqdefault', 'maxresdefault'); }
  return box;
}
export const labelOf = c => [c.topic, c.level].filter(Boolean).join(' · ');
const strip = (done, n, lessons = []) => { const pct = n ? Math.round(done / n * 100) : 0; return h('div.strip', null, h('div', null, h('span', null, t(asks(lessons) ? '{done} of {n} sections complete' : '{done} of {n} lessons complete', { done, n })), h('b', null, pct + '%')), h('i.meter', { 'aria-hidden': 'true' }, h('i', { style: `width:${pct}%` }))); };

const lines = text => String(text ?? '').split('\n').map(x => x.trim()).filter(Boolean);
function overview({ description, course: c, lessons, questions }) {
  const learn = lines(c.learn), before = lines(c.before), tiles = [[noun(lessons), lessons.length, 'play'], ['Modules', modules(lessons).length > 1 && modules(lessons).length, 'list'], ['Questions', questions, 'chat'], ['Length', length(sum(lessons)), 'clock'], ['Level', c.level, 'level']].filter(x => x[1]);
  return h('div.stackd', null, description && h('p.about', null, rich(description)), h('dl.tiles', null, tiles.map(([k, v, name]) => h('div', null, h('dt', null, icon(name), t(k)), h('dd', null, v)))),
    (learn.length > 0 || before.length > 0) && h('div.duo', null, learn.length > 0 && h('div', null, h('h3', null, icon('check'), t('What you will be able to do')), h('ul.ticks', null, learn.map(x => h('li', null, x)))), before.length > 0 && h('div', null, h('h3', null, icon('list'), t('Before you start')), h('ul.ticks.dots', null, before.map(x => h('li', null, x))))));
}
function hostCard(c, ask) {
  const photo = safeUrl(c.photo), book = safeUrl(c.booking);
  const guests = (c.guests ?? []).filter(g => g.name), face = (name, src) => safeUrl(src) ? h('img', { src: safeUrl(src), alt: '' }) : h('span.initials', { 'aria-hidden': 'true' }, name.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase());
  const others = guests.length > 0 && h('ul.guests', null, guests.map(g => h('li', null, face(g.name, g.photo), h('div', null, h('span.gkind', null, t(GUESTS[g.as ?? ''])), h('h3', null, g.name), g.role && h('p.muted', null, g.role), g.bio && h('p.about', null, rich(g.bio)), safeUrl(g.link) && h('a', { href: safeUrl(g.link), target: '_blank', rel: 'noopener' }, t('Learn more'))))));
  if (!c.host) return others;
  return h('div.hosts', null, h('div.host', null, photo ? h('img', { src: photo, alt: '' }) : h('span.initials', { 'aria-hidden': 'true' }, c.host.split(/\s+/).map(x => x[0]).join('').slice(0, 2).toUpperCase()),
    h('div', null, h('h3', null, c.host), c.role && h('p.muted', null, c.role), c.bio && h('p.about', null, rich(c.bio)), h('div.go', null, book && h('a.btn', { href: book, target: '_blank', rel: 'noopener' }, t('Book a call')), ask && h('button.btn.primary', { type: 'button', onclick: ask }, t('Ask a question'))))), others);
}
const fileList = files => h('ul.rows', null, files.map(x => h('li', null, h('span', null, x.label || t('File'), x.size && h('small', null, x.size)), h('a.btn', { href: x.href ?? safeUrl(x.url), target: '_blank', rel: 'noopener' }, t('Open')))));

let chosen = 'overview'; // the tab stays put while you move from lesson to lesson
/** Tabs under the player. ask: the conversation, when there is one. lesson: { note, transcript } of the lesson that is open. Returns the box, with pick(id) to open a tab. */
export function tabs(d, list, ask, lesson = {}) {
  const c = d.course, files = (c.files ?? []).filter(x => x.href ?? safeUrl(x.url)), body = h('div.tabbody', { role: 'tabpanel' }), bar = h('div.ctabs', { role: 'tablist' });
  const all = [['overview', 'Overview', () => overview(d), 'info'], ['lessons', noun(d.lessons), () => lessonList(d.lessons, list), 'list'], lesson.note && ['notes', 'Notes', lesson.note, 'note'], lesson.transcript?.trim() && ['transcript', 'Transcript', () => h('p.about', null, rich(lesson.transcript)), 'text'],
    (c.host || c.guests?.some(g => g.name)) && ['host', c.guests?.some(g => g.name) ? 'Hosts' : 'Host', () => hostCard(c, ask && (() => pick('ask'))), 'user'], files.length > 0 && ['files', 'Resources', () => fileList(files), 'clip'], ask && ['ask', 'Ask a question', ask, 'chat']].filter(Boolean);
  const pick = id => { const x = all.find(y => y[0] === id) ?? all[0]; chosen = x[0]; bar.replaceChildren(...all.map(([k, label, , name]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === x[0]), onclick: () => pick(k) }, icon(name), t(label)))); body.replaceChildren(x[2]()); };
  pick(chosen);
  return Object.assign(h('section.cpanel', null, bar, body), { pick });
}
export const layout = (main, side) => h('div.course', null, h('main', null, main), h('aside', { 'aria-label': t('Lessons') }, side));

const started = g => g.token && g.status !== 'invited', going = g => started(g) && !g.finished;
const actText = g => t(g.finished ? g.questions ? 'See my answers' : 'Watch again' : started(g) ? 'Continue' : 'Start');
const facts = g => [g.course.host, countText(g.sections), g.questions > 0 && t(g.questions === 1 ? '1 question' : '{n} questions', { n: g.questions }), length(g.minutes)].filter(Boolean).join(' · ');
const state = g => g.finished ? `${t(STATUS[g.status])}, ${when(g.submitted ?? g.updated)}` : started(g) ? t('Last opened {when}', { when: when(g.updated) }) : '';
/** Something of theirs may be dragged into a folder of their own; what sits in one of your folders stays with its series. */
const loose = (g, act) => act.shelf && !g.folder, held = (g, act) => loose(g, act) ? act.shelf.drag('g:' + g.id) : null, toFolder = (g, act) => loose(g, act) && act.shelf.move('g:' + g.id, g.title);
const guideCard = (g, act) => h('article.guide', held(g, act), h('a.cover', { href: act.link(g), tabindex: -1, 'aria-hidden': 'true', style: css(safeUrl(g.cover)) }, h('span.badge', null, t(TYPES[g.kind])), g.finished && h('span.badge.ok', null, t('Finished'))), h('div.gbody', null, h('h3', null, h('a', { href: act.link(g) }, g.title)), g.description && h('p.muted', null, g.description),
  h('p.gmeta', null, [labelOf(g.course), facts(g)].filter(Boolean).join(' · ')), started(g) && strip(g.done.length, g.sections.length, g.sections), state(g) && h('p.gmeta', null, state(g)), h('div.row', null, h('button.btn.primary', { type: 'button', onclick: () => act.start(g) }, actText(g)), h('a.btn', { href: act.link(g), 'aria-label': `${t('Details')}: ${g.title}` }, t('Details')), toFolder(g, act))));
const stateOf = g => started(g) ? g.status : 'new';
/** Visual onboards as cards, forms and surveys as a list. */
export const guideCards = (items, act) => h('div.guides', null, items.map(g => guideCard(g, act)));
export const formTable = (items, act) => h('table.flist', null, h('thead', null, h('tr', null, ['Name', 'Status', 'Progress', 'Last activity'].map(x => h('th', { scope: 'col' }, t(x))), h('th', null, h('span.vh', null, t('Open'))))), h('tbody', null, items.map(g => { const pct = g.finished ? 100 : Math.round((g.done?.length ?? 0) / (g.sections.length || 1) * 100); return h('tr', held(g, act),
  h('td', null, h('a', { href: act.link(g) }, g.title), h('small', null, [t(TYPES[g.kind]), g.course.topic, g.questions > 0 && t(g.questions === 1 ? '1 question' : '{n} questions', { n: g.questions }), length(g.minutes)].filter(Boolean).join(' · '))),
  h('td', null, h(`span.st.${stateOf(g)}`, null, t(stateOf(g) === 'new' ? 'Not started' : g.status === 'draft' ? 'In progress' : STATUS[g.status]))),
  h('td.prog', null, h('i.meter', { 'aria-hidden': 'true' }, h('i', { style: `width:${pct}%` })), h('small', null, pct + '%')), h('td.last', null, h('small', null, started(g) ? when(g.submitted ?? g.updated) : t('Not opened yet'))),
  h('td', null, h(g.finished ? 'button.btn' : 'button.btn.primary', { type: 'button', 'aria-label': `${actText(g)}: ${g.title}`, onclick: () => act.start(g) }, actText(g)), toFolder(g, act))); })));
/** Every form, survey and visual onboard a client may open: folders inside folders, search, filters, progress. act: { start(item, lesson), link(item), shelf: their own folders }.
 *  A folder of their own is written as ~name, so it never mixes with one of yours. */
export function catalogue(items, act, at = '') {
  const q = h('input', { type: 'search', placeholder: t('Search'), 'aria-label': t('Search') }), chips = h('div.chips'), dirs = h('div.dirs'), grid = h('div.found', { 'aria-live': 'polite' });
  const count = test => items.filter(test).length, filters = { all: ['All', () => true], todo: ['Not started', g => !started(g)], going: ['In progress', going], done: ['Finished', g => g.finished] }; let on = 'all';
  const pick = (label, all, list) => h('select', { 'aria-label': t(label), onchange: () => draw() }, h('option', { value: '' }, t(all)), list.map(([v, text]) => h('option', { value: v }, text)));
  const kinds = Object.keys(TYPES).filter(k => items.some(g => g.kind === k)), topics = [...new Set(items.map(g => g.course.topic).filter(Boolean))].sort(), kind = pick('Type', 'All types', kinds.map(k => [k, t(TYPES[k])])), topic = pick('Topic', 'All topics', topics.map(x => [x, x]));
  const S = act.shelf, dirOf = g => g.folder || (S?.of('g:' + g.id) ? '~' + S.of('g:' + g.id) : ''), within = (g, dir) => !dir || dirOf(g) === dir || dirOf(g).startsWith(dir + '/'), go = dir => { at = dir; act.at?.(dir); draw(); };
  const order = h('select', { 'aria-label': t('Sort by'), onchange: () => draw() }, [['', 'Suggested order'], ['name', 'Name'], ['type', 'Type'], ['last', 'Last activity']].map(([v, x]) => h('option', { value: v }, t(x))));
  const SORT = { name: (a, b) => a.title.localeCompare(b.title), type: (a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || a.title.localeCompare(b.title), last: (a, b) => String(b.updated ?? '').localeCompare(String(a.updated ?? '')) };
  /** Single lessons they put in a folder. The series itself stays whole. */
  const kept = dir => !S || !dir.startsWith('~') ? [] : S.keys(dir.slice(1)).filter(k => k.startsWith('l:')).map(k => { const [, id, sid] = k.split(':'), g = items.find(x => String(x.id) === id), i = g?.sections.findIndex(s => s.id === sid) ?? -1; return i < 0 ? null : { k, g, i, s: g.sections[i] }; }).filter(Boolean);
  const draw = () => {
    const found = q.value.trim() || on !== 'all' || kind.value || topic.value, path = at ? at.split('/') : [], inside = [...new Set(items.filter(g => within(g, at) && g.folder && dirOf(g) !== at).map(g => g.folder.split('/').slice(0, path.length + 1).join('/')))].sort();
    dirs.replaceChildren(...[at && crumbs([[t('Library'), () => go('')], ...path.map((x, i) => [x.replace(/^~/, ''), () => go(path.slice(0, i + 1).join('/'))])]),
      at.startsWith('~') && h('div.row.foldertools', null, h('span.muted', null, t('Your own folder. Only you see it.')), h('button.btn', { type: 'button', onclick: () => S.rename(at.slice(1), x => { at = '~' + x; }) }, t('Rename')), h('button.btn', { type: 'button', onclick: () => S.remove(at.slice(1), () => { at = ''; }) }, t('Delete folder'))),
      !found && (inside.length > 0 || (S && !at)) && h('div.dirgrid', null, inside.map(x => { const list = items.filter(g => within(g, x)), ok = list.filter(g => g.finished).length; return h('button.dir', { type: 'button', onclick: () => go(x) }, h('strong', null, icon('folder'), x.split('/').at(-1), h('span.lock', { title: t('Kept together by us') }, icon('lock'))), h('small', null, [t(list.length === 1 ? '1 item' : '{n} items', { n: list.length }), ok > 0 && t('{n} finished', { n: ok })].filter(Boolean).join(' · '))); }), S && !at && S.folders.map(x => { const n = items.filter(g => dirOf(g) === '~' + x).length + kept('~' + x).length; return h('button.dir.own', { type: 'button', onclick: () => go('~' + x), ...S.drop(x) }, h('strong', null, icon('folder'), x), h('small', null, n ? t(n === 1 ? '1 item' : '{n} items', { n }) : t('Empty. Drag something here.'))); }), S && !at && h('button.dir.add', { type: 'button', onclick: () => S.add() }, h('strong', null, icon('plus'), t('New folder'))))].filter(Boolean));
    chips.replaceChildren(...Object.entries(filters).filter(([k, [, test]]) => k === on || items.some(test)).map(([k, [label]]) => h('button.chip', { type: 'button', 'aria-pressed': String(k === on), onclick: () => { on = k; draw(); } }, t(label), h('span', null, count(filters[k][1])))));
    const rows = items.filter(filters[on][1]).filter(g => (!kind.value || g.kind === kind.value) && (!topic.value || g.course.topic === topic.value)).filter(g => found ? within(g, at) : dirOf(g) === at).filter(g => `${g.title} ${g.course.topic ?? ''} ${g.description} ${g.course.host ?? ''}`.toLowerCase().includes(q.value.trim().toLowerCase()));
    if (order.value) rows.sort(SORT[order.value]);
    const single = found ? [] : kept(at), cards = rows.filter(g => g.kind === 'guide'), forms = rows.filter(g => g.kind !== 'guide');
    grid.replaceChildren(...[cards.length > 0 && guideCards(cards, act), forms.length > 0 && formTable(forms, act), single.length > 0 && h('section.cpanel', null, h('h2', null, t('Saved lessons')), h('ul.rows', null, single.map(({ k, g, i, s }) => h('li', null, h('span', null, h('button.clear.opens', { type: 'button', onclick: () => act.start(g, i) }, s.title), h('small', null, g.title)), h('button.btn', { type: 'button', 'aria-label': `${t('Take out of the folder')}: ${s.title}`, onclick: () => S.put(k, '') }, t('Remove')))))), !rows.length && !single.length && (!inside.length || found) && !(S && !at && !found) && h('p.notetext', null, t('Nothing matches.'))].filter(Boolean)); };
  q.addEventListener('input', draw); draw();
  const bar = [items.length > 1 && q, kinds.length > 1 && kind, topics.length > 1 && topic, items.length > 1 && order].filter(Boolean);
  const next = items.filter(going).sort((a, b) => String(b.updated).localeCompare(String(a.updated)))[0] ?? items.find(g => !started(g)); // what they had open last, or the first new one
  const lead = items.length > 1 && next && h('section.nextup', null, next.cover && h('a.cover', { href: act.link(next), tabindex: -1, 'aria-hidden': 'true', style: css(safeUrl(next.cover)) }), h('div', null, h('p.muted', null, t(started(next) ? 'Continue where you left off' : 'Up next')), h('h3', null, h('a', { href: act.link(next) }, next.title)), started(next) && strip(next.done.length, next.sections.length, next.sections)), h('button.btn.primary', { type: 'button', 'aria-label': `${actText(next)}: ${next.title}`, onclick: () => act.start(next) }, actText(next)));
  act.redraw = draw;
  return h('div.catalogue', null, lead, bar.length > 0 && h('div.catbar', null, bar), items.length > 1 && chips, dirs, grid);
}
/** One item of the library on a page of its own. */
export const itemPage = (g, act) => [
  hero({ title: g.title, label: [t(TYPES[g.kind]), labelOf(g.course)].filter(Boolean).join(' · '), meta: facts(g), image: g.cover }),
  h('section.cpanel.itemgo', null, started(g) && strip(g.done.length, g.sections.length, g.sections), h('div.go', null, h('button.btn.primary', { type: 'button', onclick: () => act.start(g) }, actText(g)), h('span.muted', null, state(g) || (g.anonymous ? t('Your answers are anonymous.') : g.required > 0 && t('{n} required', { n: g.required }))), g.submitted && g.questions > 0 && g.token && act.pdf && h('a.btn', { href: act.pdf(g) }, icon('down'), t('Download PDF')))),
  tabs({ ...g, lessons: g.sections }, { cover: g.cover, done: g.done ?? [], open: i => act.start(g, i), locked: i => { const next = g.course.inOrder && !g.finished ? g.sections.findIndex(s => !g.done?.includes(s.id)) : -1; return next >= 0 && i > next; }, extra: act.shelf && g.kind === 'guide' && (s => act.shelf.move(`l:${g.id}:${s.id}`, s.title)) })];
