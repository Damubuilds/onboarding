// Builders for the reusable parts: headers, footers, widgets, client portals and custom pages.
import { h, toast, copy, FONTS, theme } from './ui.js';
import { LOOKS, MODES, FIELDS, PAGE_BLOCKS, PORTAL_BLOCKS, BANNER_BLOCKS, PLACING, MEETS, portalPages } from './blocks.js';
import { booking } from './book.js';
import { bands } from './messages.js';
import { WIDGETS, copyName, linesOf, stepOf, putIn, takeOut, zoneName } from './rules.js';
import { LANGUAGES } from './lang.js';
import { headerBar, footerBar, widgetBox, SLOTS, ITEMS, SOCIAL } from './parts.js';
import { api, act, btn, named, f, check, options, pickFile, upload, show, empty, table, grid, publicUrl, settings, sure, folders, inFolder, dragRow, cards, layoutButton, cardList } from './admin.js';
import { page, sandbox } from './site.js';
import { tryPortal, tryPage, lookOf } from './try.js';

/** On a phone one part of an editor shows at a time, with a bar at the bottom to switch. Wider screens show every part. */
export function panes(root, names) {
  let on, place = 0; // where the first part was scrolled to
  const first = Object.keys(names)[0], go = k => { if (k === on) return; if (on === first) place = scrollY; on = k; for (const x of root.children) if (x.dataset.part) x.classList.toggle('off', x.dataset.part !== k); for (const b of bar.children) b.setAttribute('aria-pressed', String(b.dataset.to === k)); scrollTo(0, k === first ? place : 0); };
  const bar = h('div.panes', { role: 'group', 'aria-label': 'Part of the editor' }, Object.entries(names).map(([k, label]) => h('button', { type: 'button', 'data-to': k, onclick: () => go(k) }, label)));
  go(first); return { bar, go };
}
const editorAndPreview = (tag, props, controls, preview) => { controls.dataset.part = 'edit'; preview.dataset.part = 'preview'; const root = h(tag, props, controls, preview); return [root, panes(root, { edit: 'Edit', preview: 'Preview' }).bar]; };

let binders = 0;
/** Inputs tied to keys of obj; every change calls redraw. change(fn, key) can wrap each edit instead, for undo. */
function binder(obj, redraw, change = fn => { fn(); redraw(); }) {
  const mine = ++binders;
  const b = (key, label, o = {}) => {
    const set = e => { const v = o.type === 'checkbox' ? e.target.checked : o.number && e.target.value !== '' ? Number(e.target.value) : e.target.value; change(() => { obj[key] = v; }, mine + key); };
    if (o.type === 'checkbox') return check(label, { checked: o.value ?? !!obj[key], onchange: set });
    const value = obj[key] ?? o.value ?? '';
    return f(label, o.options ? h('select', { value, onchange: set }, options(o.options)) : h(o.rows ? `textarea${o.code ? '.code' : ''}` : 'input', { type: o.rows ? null : o.type ?? (o.number ? 'number' : 'text'), rows: o.rows, value, placeholder: o.placeholder, spellcheck: o.code ? 'false' : null, oninput: set }), o.hint);
  };
  b.file = (key, label, accept, after) => {
    const drop = h('div.dropfile', { ondragover: e => e.preventDefault(), ondrop: act(async e => { const [file] = e.dataTransfer.files; if (file) await put(file); }) }, btn(label, () => pickFile(accept, async ([file]) => put(file)), '.small'), h('span', null, 'or drop it here'));
    const put = async file => { const at = await upload(file); change(() => { obj[key] = at; }, mine + key); after?.(); toast('Uploaded'); };
    return drop;
  };
  return b;
}
/** Editable rows with add, delete, and reorder by drag or button. */
function rowList(list, draw, redraw, label, make) {
  const box = h('div.stack'); let from = null;
  const paint = () => box.replaceChildren(...list.map((x, i) => h('div.rowitem', { ondragover: e => from !== null && e.preventDefault(), ondrop: e => { if (from === null) return; e.preventDefault(); e.stopPropagation(); list.splice(i, 0, ...list.splice(from, 1)); from = null; paint(); redraw(); } },
    h('div.row', null, h('span.grip', { draggable: 'true', ondragstart: e => { from = i; e.dataTransfer.setData('text/plain', 'row'); }, ondragend: () => { from = null; } }, 'Drag'), h('strong', null, `${label} ${i + 1}`), h('span.grow'), i > 0 && btn('Up', () => { list.splice(i - 1, 0, ...list.splice(i, 1)); paint(); redraw(); }, '.small'), btn('Remove', () => { list.splice(i, 1); paint(); redraw(); }, '.small')), draw(x))),
  btn(`Add ${label.toLowerCase()}`, () => { list.push(make()); paint(); redraw(); }, '.small'));
  paint(); return box;
}
/** Up and Down, and Same line to stand beside the one above; on a shared line Left and Right. */
export const moveButtons = (list, i, what, go) => { const shared = linesOf(list).find(l => l.includes(list[i])).length > 1;
  return [['up', 'Up'], ['down', 'Down'], ...shared ? [['left', 'Left'], ['right', 'Right']] : [['same', 'Same line', 'Put it beside the one above, up to three on a line']]].filter(([way]) => way !== 'same' || (i && list[i].type !== 'group'))
    .map(([way, label, title]) => h('button.btn.small', { type: 'button', disabled: !stepOf(list, i, way), title, 'aria-label': `${label}: ${what}`, onclick: () => go(way) }, label)); };
let openBlock; // the one block whose settings show; the others are one line each
/** Content you can add, order and edit. change(fn, key) runs an edit; without a key it was more than typing. */
export function blockEditor(list, kinds, { widgets = [], forms = [], meetings = [], placing }, change) {
  const box = h('div.stack'), from = { widgets: Object.fromEntries(widgets.map(w => [w.id, w.name])), forms: Object.fromEntries(forms.map(x => [x.slug, x.title])), meetings: Object.fromEntries(meetings.map(x => [x.id, x.name])) }; let moving = null;
  const edit = fn => { change(fn); paint(); };
  const fields = x => { const b = binder(x, null, change); return h('div.stack', null, [...(FIELDS[x.type] ?? [['label', 'Heading']]), ...(x.beside ? [] : placing ?? [])].map(([key, label, o = {}]) => [b(key, label, o.from ? { ...o, options: { '': o.none ?? 'Choose one', ...from[o.from] } } : o), o.upload && b.file(key, 'Upload a file', o.upload, paint)]), placing && x.beside && h('p.muted', null, 'Width, space and background are set on the first block of this line.')); };
  const paint = () => box.replaceChildren(...list.map((x, i) => h(x.beside ? 'div.rowitem.beside' : 'div.rowitem', { ondragover: e => moving !== null && e.preventDefault(), ondrop: e => { if (moving === null) return; e.preventDefault(); e.stopPropagation(); const at = moving; moving = null; edit(() => putIn(list, [list[at]], x, at < i ? 'below' : 'above')); } },
    h('div.row', null, h('span.grip', { draggable: 'true', ondragstart: e => { moving = i; e.dataTransfer.setData('text/plain', 'block'); }, ondragend: () => { moving = null; } }, 'Drag'), h('button.blockname', { type: 'button', 'aria-expanded': String(x === openBlock), onclick: () => { openBlock = x === openBlock ? null : x; paint(); } }, h('strong', null, kinds[x.type] ?? x.type), x.label && h('small', null, x.label), x.beside && h('small', null, 'Same line as the one above')), h('span.grow'),
      moveButtons(list, i, x.label || kinds[x.type], way => edit(() => putIn(list, ...stepOf(list, i, way)))),
      [btn('Copy', () => edit(() => putIn(list, [structuredClone(x)], x, 'below')), '.small'), btn('Remove', () => edit(() => takeOut(list, [x])), '.small')].map(y => named(y, x.label || kinds[x.type]))), x === openBlock && fields(x))),
  h('select', { 'aria-label': 'Add content', onchange: e => { const type = e.target.value; if (type) edit(() => { list.push(openBlock = { type, ...FRESH[type] }); }); } }, h('option', { value: '' }, 'Add content'), options(kinds)));
  paint(); return box;
}
const FRESH = { banner: { label: 'Your heading' }, note: { text: 'Write something helpful here.' }, contact: { label: 'Write to us' }, booking: { label: 'Book a time' } };
const linkRow = redraw => x => { const b = binder(x, redraw); return h('div.grid2', null, b('label', 'Text'), b('url', 'Link', { placeholder: 'https://' })); };
let previewTimer;
function runCode(frame, code) { clearTimeout(previewTimer); previewTimer = setTimeout(() => sandbox(frame, code()), 400); }

/** Says whether the open editor holds unsaved work. Set by the editors below, cleared when you move on. */
let unsaved = null;
addEventListener('click', e => { const a = unsaved?.() && e.target.closest?.('a[href^="#"]'); if (!a) return; e.preventDefault(); e.stopPropagation(); sure('Leave without saving?', 'What you changed since the last save is lost.', 'Leave', () => { unsaved = null; location.hash = a.getAttribute('href'); }); }, true);
addEventListener('beforeunload', e => unsaved?.() && e.preventDefault());
/** The browser's own Back button asks too. This listener is added before the admin's, so the editor stays on screen meanwhile. */
addEventListener('hashchange', e => {
  if (!unsaved?.()) { unsaved = null; return; }
  e.stopImmediatePropagation(); history.pushState(null, '', e.oldURL);
  sure('Leave without saving?', 'What you changed since the last save is lost.', 'Leave', () => { unsaved = null; location.hash = new URL(e.newURL).hash; });
});

/** Undo and redo for one editor. now() is all its work as text, open(work) draws that work again. */
function undoable(now, open) {
  let past = [], next = [], last, timer, back, ahead;
  const mark = () => { back.disabled = !past.length; ahead.disabled = !next.length; };
  const note = () => { const x = now(); if (x !== last) { past.push(last); past = past.slice(-100); next = []; last = x; } mark(); };
  const step = async (from, to) => { note(); if (!from.length) return; to.push(last); last = from.pop(); await open(JSON.parse(last)); mark(); };
  return { start: () => (last = now()), later: () => { clearTimeout(timer); timer = setTimeout(note, 350); }, buttons: () => { back = btn('Undo', () => step(past, next)); ahead = btn('Redo', () => step(next, past)); mark(); return [back, ahead]; } };
}

/** List, editor and live preview for one kind of saved part. */
function library(it) {
  const { kind, hash, title, noun, intro, fresh, thumb, editor, none, hint = 'Only you see this.', tools, actions } = it;
  return async id => {
    const all = await api('GET', 'parts/' + kind), item = id === 'new' ? { name: '', def: fresh(all) } : all.find(x => x.id === Number(id)), again = () => library(it)();
    if (!item) { const fold = await folders(kind, again), list = h('div'); fold.rows = all; fold.draw = () => list.replaceChildren(fold.only(all).length ? h('div.partlist', null, fold.only(all).map(x => h('article.panel', dragRow(fold, x), h('div.partview', { inert: true }, thumb(x)), h('div.row', null, fold.tick(x), h('a', { href: `#/${hash}/${x.id}` }, h('strong', null, x.name)), x.folder && h('span.tag', null, x.folder), h('span.grow'), h('a.btn.small', { href: `#/${hash}/${x.id}` }, 'Edit'), tools?.(x),
        named(btn('Duplicate', async () => { await api('POST', 'parts/' + kind, { name: copyName(x.name, all.map(y => y.name)), def: x.def }); await again(); }, '.small'), x.name),
        named(btn('Delete', () => sure(`Delete this ${noun}?`, `"${x.name}" disappears from every form and page that uses it.`, 'Delete for good', async () => { await api('DELETE', `parts/${kind}/${x.id}`); await again(); }), '.small.danger'), x.name))))) : h('div.panel', null, empty(all.length ? `Nothing in this folder.` : kind === 'portal' ? 'Clients see the standard portal at /portal. Make your own to change its pages and look.' : none ?? `No ${noun}s yet.`, h('a.btn.primary', { href: `#/${hash}/new` }, `New ${noun}`))));
      show(title, [actions?.(all), h('a.btn.primary', { href: `#/${hash}/new` }, `New ${noun}`)], h('p.muted', { style: 'margin:-10px 0 20px' }, intro), fold.bar, list); fold.paint(); return fold.draw(); }
    let saved, name;
    const now = () => JSON.stringify({ name: name.value, def: item.def }), undo = undoable(now, async x => { item.def = x.def; await open(x.name); });
    const save = async () => { const out = await api('POST', 'parts/' + kind, { id: item.id, name: name.value, def: item.def }); saved = now(); toast('Saved'); if (item.id) item.name = name.value; else location.hash = `#/${hash}/${out.id}`; };
    const open = async called => {
      name = h('input', { value: called, placeholder: kind === 'meeting' ? 'For example: Kick-off call' : `For example: Main ${noun}`, oninput: () => { item.name = name.value; draw(); } });
      const view = h('div.partview.live'), controls = h('div.panel.stack', null, f('Name', name, hint)), { draw, fields, side } = await editor(item, view);
      controls.append(...fields.flat(2).filter(Boolean));
      show({ title: item.id ? item.name : `New ${noun}`, trail: inFolder(kind, hash, item.folder) }, [side?.(), h('a.btn', { href: '#/' + hash }, 'All ' + title.toLowerCase()), undo.buttons(), btn('Save', save, '.primary')], editorAndPreview(kind === 'portal' ? 'div.studio.big' : 'div.studio', { oninput: undo.later, onchange: undo.later, onclick: undo.later, ondrop: undo.later }, controls, h('section.panel', null, h('h2', null, 'Preview'), view)));
      draw();
    };
    await open(item.name); saved = undo.start(); unsaved = () => now() !== saved;
  };
}

/** The two styles of a header or footer. page: makes the fields of the page style. */
async function styled(def, draw, b, page) {
  const [ws, forms, meetings] = await Promise.all([api('GET', 'parts/widget'), api('GET', 'forms'), api('GET', 'parts/meeting')]), box = h('div.stack');
  const lists = { widgets: ws, forms: forms.filter(x => x.version && !x.archived), meetings, placing: PLACING }, ctx = { widgets: Object.fromEntries(ws.map(w => [w.id, w.def])), builder: true };
  const paint = () => box.replaceChildren(...(def.style === 'banner' ? [h('p.muted', null, 'Text, pictures, video, embeds, forms and buttons, in the order you like. Put up to three on one line.'), blockEditor(def.blocks, BANNER_BLOCKS, lists, fn => { fn(); draw(); }), h('h2', null, 'Look'), h('div.grid2', null, b('background', 'Background', { type: 'color' }), b('colour', 'Text colour', { type: 'color' })), b('tall', 'Smallest height in pixels', { number: true, placeholder: 'Fits the content' }), b('picture', 'Picture behind it', { placeholder: 'https:// or upload' }), b.file('picture', 'Upload a picture', 'image/*', paint)] : page()).flat().filter(Boolean));
  const pick = h('div.chips', { role: 'group', 'aria-label': 'Style' }, [['', 'Page style: logo, menu and links'], ['banner', 'Banner: your own content']].map(([v, x]) => h('button.chip', { type: 'button', 'aria-pressed': String(v === (def.style ?? '')), onclick: e => { def.style = v; if (v) def.blocks ??= [{ type: 'banner', label: settings.agency || 'Your heading', text: 'Write something helpful here.', wide: 'full', space: 'none' }]; for (const c of pick.children) c.setAttribute('aria-pressed', String(c === e.currentTarget)); paint(); draw(); } }, x)));
  paint(); return { ctx, fields: [h('h2', null, 'Style'), pick, box] };
}
/** Links in a preview go nowhere. */
const still0 = el => { el.addEventListener('click', e => e.target.closest('a') && e.preventDefault()); return el; };
export const headers = library({ kind: 'header', hash: 'headers', title: 'Headers', noun: 'header', intro: 'Make a header once and use it on any form, page or portal.',
  tools: x => x.def.everywhere ? h('span.tag.live', null, 'On every page') : named(btn('Show everywhere', async () => { await api('POST', 'parts/header', { id: x.id, name: x.name, def: { ...x.def, everywhere: true } }); toast('This header is now on every form, page and portal'); await headers(); }, '.small'), x.name),
  fresh: all => ({ everywhere: !all.some(x => x.def.everywhere), brand: settings.agency, logo: settings.logo || '', links: [], slots: { logo: 'left', menu: 'right', button: 'right' }, background: '#ffffff', colour: '#1b1b1a', height: 72, logoHeight: 44 }), thumb: x => headerBar(x.def, { builder: true }),
  async editor({ def }, view) {
    def.links ??= []; def.slots ??= {};
    let moving, look = {}; const selects = {};
    const place = (k, slot) => { def.slots[k] = slot; selects[k].value = slot; draw(); };
    const draw = () => {
      if (def.style === 'banner') return view.replaceChildren(still0(headerBar(def, look)));
      const bar = headerBar(def, look, (k, el) => h('div.part', { draggable: 'true', title: 'Drag to the left, centre or right', ondragstart: e => { moving = k; e.dataTransfer.setData('text/plain', k); } }, el ?? h('span.muted', null, ITEMS[k])));
      for (const slot of bar.querySelectorAll('.slot')) { slot.addEventListener('dragover', e => { if (moving) { e.preventDefault(); slot.classList.add('over'); } }); slot.addEventListener('dragleave', () => slot.classList.remove('over')); slot.addEventListener('drop', e => { e.preventDefault(); if (moving) place(moving, slot.dataset.slot); moving = null; }); }
      bar.addEventListener('click', e => e.target.closest('a') && e.preventDefault());
      view.replaceChildren(bar, h('p.muted', { style: 'margin-top:12px' }, 'Drag the logo, menu or button to the left, centre or right.'));
    };
    const b = binder(def, draw);
    const { ctx, fields } = await styled(def, draw, b, () => [b('brand', 'Name, shown when there is no logo'), b('logo', 'Logo link', { placeholder: '/files/... or https://' }), b.file('logo', 'Upload a logo', 'image/*'), h('div.grid2', null, b('logoHeight', 'Logo height', { number: true }), b('height', 'Header height', { number: true }), b('background', 'Background', { type: 'color' }), b('colour', 'Text colour', { type: 'color' })),
      h('h2', null, 'Positions'), h('div.grid3', null, Object.entries(ITEMS).map(([k, label]) => f(label, selects[k] = h('select', { value: def.slots[k] ?? 'left', onchange: e => place(k, e.target.value) }, options(Object.fromEntries(SLOTS.map(s => [s, { left: 'Left', center: 'Centre', right: 'Right' }[s]]))))))),
      h('h2', null, 'Menu'), rowList(def.links, linkRow(draw), draw, 'Menu item', () => ({ label: '', url: '' })), h('h2', null, 'Button'), h('div.grid2', null, b('buttonLabel', 'Button text'), b('buttonUrl', 'Button link', { placeholder: 'https://' }))]);
    look = ctx; return { draw, fields: [b('everywhere', 'Show on every form, page and portal', { type: 'checkbox' }), h('small.muted', null, 'Live as soon as you save, no need to publish forms again. A form or page can still pick another header, or none, in its design settings.'), fields] };
  } });

export const footers = library({ kind: 'footer', hash: 'footers', title: 'Footers', noun: 'footer', intro: 'Columns, contact details, social links and copyright, reused wherever you need them.',
  tools: x => x.def.everywhere ? h('span.tag.live', null, 'On every page') : named(btn('Show everywhere', async () => { await api('POST', 'parts/footer', { id: x.id, name: x.name, def: { ...x.def, everywhere: true } }); toast('This footer is now on every form, page and portal'); await footers(); }, '.small'), x.name),
  fresh: all => ({ everywhere: !all.some(x => x.def.everywhere), columns: [{ title: 'About', text: '', links: [] }], contact: { title: 'Contact', email: settings.supportEmail ?? '' }, social: {}, copyright: `© {year} ${settings.agency || ''}`.trim(), background: '#1b1b1a', colour: '#ffffff' }), thumb: x => footerBar(x.def, { builder: true }),
  async editor({ def }, view) {
    def.columns ??= []; def.contact ??= {}; def.social ??= {};
    let look = {}; const draw = () => view.replaceChildren(still0(footerBar(def, look))), b = binder(def, draw), c = binder(def.contact, draw), s = binder(def.social, draw);
    const { ctx, fields } = await styled(def, draw, b, () => [h('div.grid2', null, b('background', 'Background', { type: 'color' }), b('colour', 'Text colour', { type: 'color' })), h('h2', null, 'Columns'), rowList(def.columns, x => { x.links ??= []; const k = binder(x, draw); return h('div.stack', null, k('title', 'Heading'), k('text', 'Text', { rows: 2 }), rowList(x.links, linkRow(draw), draw, 'Link', () => ({ label: '', url: '' }))); }, draw, 'Column', () => ({ title: '', text: '', links: [] })),
      h('h2', null, 'Contact'), c('title', 'Heading'), c('address', 'Address', { rows: 2 }), h('div.grid2', null, c('phone', 'Phone'), c('email', 'Email')), h('h2', null, 'Social links'), h('div.grid2', null, SOCIAL.map(x => s(x, x, { placeholder: 'https://' }))), b('copyright', 'Copyright', { hint: '{year} becomes the current year.' })]);
    look = ctx; return { draw, fields: [b('everywhere', 'Show on every form, page and portal', { type: 'checkbox' }), fields] };
  } });

const ACCEPT = { mp4: 'video/mp4', mp3: 'audio/mpeg', pdf: '.pdf' };
const EXAMPLE = { youtube: 'https://www.youtube.com/watch?v=...', vimeo: 'https://vimeo.com/...', spotify: 'https://open.spotify.com/...', soundcloud: 'https://soundcloud.com/...', calendar: 'https://calendly.com/you/intro', map: 'An address, or a Google Maps embed link', mp4: 'https:// or upload below', mp3: 'https:// or upload below', pdf: 'https:// or upload below', iframe: 'https://' };
export const widgets = library({ kind: 'widget', hash: 'widgets', title: 'Widgets', noun: 'widget', intro: 'Save a video, player, map, calendar or your own code once, then place it in forms, pages and portals.',
  fresh: () => ({ kind: 'youtube', url: '', width: '', height: '', scroll: true, html: '', css: '', js: '' }), thumb: x => h('p', null, h('span.tag', null, WIDGETS[x.def.kind]), ' ', x.def.url || 'Your own code'),
  editor(item, view) {
    const { def } = item, fields = h('div.stack'), frame = h('iframe.preview', { title: 'Preview' });
    const draw = () => {
      if (def.kind === 'html') { if (!frame.isConnected) view.replaceChildren(frame); frame.style.cssText = `width:${def.width ? def.width + 'px' : '100%'};max-width:100%;height:${def.height || 300}px`; return runCode(frame, () => ({ html: def.html, css: def.css, js: def.js })); }
      view.replaceChildren(widgetBox(def) ?? h('p.placeholder', null, 'Add a link to see the preview.'));
    };
    const b = binder(def, draw), paint = () => fields.replaceChildren(...(def.kind === 'html' ? [b('html', 'HTML', { rows: 7, code: true }), b('css', 'CSS', { rows: 5, code: true }), b('js', 'JavaScript', { rows: 5, code: true, hint: 'Runs in a sandbox: it cannot read the form or your accounts.' })]
      : [b('url', def.kind === 'map' ? 'Address or link' : 'Link', { placeholder: EXAMPLE[def.kind] }), ACCEPT[def.kind] && b.file('url', 'Upload a file', ACCEPT[def.kind], paint)].filter(Boolean)));
    paint();
    return { draw, fields: [f('Type', h('select', { value: def.kind, onchange: e => { def.kind = e.target.value; paint(); draw(); } }, options(WIDGETS))), fields, h('div.grid2', null, b('width', 'Width in pixels', { number: true, hint: 'Empty fills the space' }), b('height', 'Height in pixels', { number: true, hint: 'Empty picks a good size' })), b('scroll', 'Show scrollbars when the content is larger', { type: 'checkbox', value: def.scroll !== false })],
      side: () => item.id && btn('Copy page code', () => copy(`[[widget ${item.id}]]`)) };
  } });

const WEEK = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']];
/** Opening hours, a line per day with as many stretches as you like. */
function weekHours(hours, redraw) {
  const box = h('div.week'), set = fn => { fn(); paint(); redraw(); };
  const time = (range, i, label) => h('input', { type: 'time', step: 300, value: range[i], 'aria-label': label, onchange: e => { if (e.target.value) { range[i] = e.target.value; redraw(); } } });
  const paint = () => box.replaceChildren(...WEEK.map(([d, name]) => { const list = hours[d] ?? []; return h('div', null, check(name, { checked: list.length > 0, onchange: e => set(() => { if (e.target.checked) hours[d] = [['09:00', '17:00']]; else delete hours[d]; }) }),
    h('div', null, list.length ? list.map((r, i) => h('div.row', null, time(r, 0, `${name} from`), h('span', null, 'to'), time(r, 1, `${name} to`), h('button.btn.small.quiet.x', { type: 'button', title: 'Remove', 'aria-label': `Remove ${name} ${r.join(' to ')}`, onclick: () => set(() => { list.splice(i, 1); if (!list.length) delete hours[d]; }) }, '×'))) : h('span.muted', null, 'Closed'),
      list.length > 0 && h('div.row', null, btn('Add hours', () => set(() => { const last = list.at(-1)[1]; list.push(last < '22:00' ? [last, '23:00'] : ['06:00', '08:00']); }), '.small.quiet'), d === 1 && btn('Copy to Tue to Fri', () => { set(() => { for (const x of [2, 3, 4, 5]) hours[x] = structuredClone(list); }); toast('Copied to Tuesday, Wednesday, Thursday and Friday'); }, '.small.quiet')))); }));
  paint(); return box;
}
const hoursText = hours => { const on = WEEK.filter(([d]) => hours?.[d]?.length); return on.length ? on.map(([d, n]) => `${n.slice(0, 3)} ${hours[d].map(r => r.join('–')).join(', ')}`) : ['No opening hours yet']; };
const WHERE = { video: ['Meeting link', 'https://meet.google.com/... or Zoom', 'Clients get it once the booking is confirmed.'], person: ['Address', 'Street, city', 'Clients get it once the booking is confirmed.'], '': ['Where or how', 'Optional', 'Clients get it once the booking is confirmed.'] };
export const meetings = library({ kind: 'meeting', hash: 'meetings', title: 'Meeting types', noun: 'meeting type', hint: 'Clients see this, and its link is made from it.', none: 'No meeting types yet. Until you add one, clients type any day and time they like and you answer each request.',
  intro: 'What clients can book, and when. They only see times that are free in your calendar, in their own time zone.',
  actions: all => [h('a.btn', { href: '#/bookings' }, 'Open the calendar'), all.length > 0 && btn('Copy link to all', () => copy(publicUrl('/b/')))],
  tools: x => x.def.show !== 'off' && named(btn('Copy link', () => copy(publicUrl('/b/' + slug(x.name))), '.small'), x.name),
  fresh: () => ({ text: '', length: 30, place: 'video', where: '', colour: '#2563eb', hours: { 1: [['09:00', '17:00']], 2: [['09:00', '17:00']], 3: [['09:00', '17:00']], 4: [['09:00', '17:00']], 5: [['09:00', '17:00']] }, every: 30, buffer: 0, notice: 12, ahead: 30, perDay: 0, confirm: '', remind: 24, show: '' }),
  thumb: ({ def }) => h('div.meetcard', { style: `--mark:${/^#\w{6}$/.test(def.colour) ? def.colour : '#2563eb'}` }, h('strong', null, `${def.length} min, ${MEETS[def.place ?? ''].toLowerCase()}`), h('p', null, def.confirm === 'auto' ? 'Confirmed at once for your clients' : 'You confirm each one', def.show === 'link' && '. Only with its link', def.show === 'off' && '. Switched off'), h('small', null, hoursText(def.hours).map(x => h('span', null, x)))),
  editor(item, view) {
    const { def } = item, rules = h('div.stack'); let timer, run = 0;
    def.hours ??= {};
    const draw = () => { clearTimeout(timer); timer = setTimeout(async () => {
      const mine = ++run; let times, wrong;
      try { times = (await api('POST', 'times/try', { id: item.id, def })).times; } catch (e) { wrong = e.message; }
      if (mine !== run) return;
      view.replaceChildren(h('p.muted', { style: 'padding:12px 16px 0' }, wrong ?? `${times.length} free ${times.length === 1 ? 'time' : 'times'} in the next ${def.ahead || 30} days. Try it: nothing is booked.`), wrong ? '' : h('div.trybook', null, booking({ source: { meetings: [{ id: item.id ?? 0, name: item.name || 'Your meeting', text: def.text, length: def.length, place: def.place, colour: def.colour, auto: def.confirm === 'auto' }], times: async () => times } })));
    }, 250); };
    const b = binder(def, draw), n = (key, label, hint) => b(key, label, { number: true, hint }), place = () => { const [label, placeholder, hint] = WHERE[def.place] ?? []; rules.replaceChildren(label ? b('where', label, { placeholder, hint }) : h('p.muted', null, 'They type the number you should call.')); };
    place();
    return { draw, fields: [b('text', 'Description', { rows: 3, placeholder: 'What you will go through together' }), h('div.grid2', null, n('length', 'Length in minutes'), b('colour', 'Colour in your calendar', { type: 'color' })),
      f('How you meet', h('select', { value: def.place ?? '', onchange: e => { def.place = e.target.value; place(); draw(); } }, options({ ...MEETS, '': 'Something else' }))), rules,
      h('h2', null, 'When you are open'), h('p.muted', null, `Your own time, ${zoneName(settings.timezone || 'UTC')}. Days off for everything are set under Bookings.`), weekHours(def.hours, draw),
      h('h2', null, 'Room to breathe'), h('div.grid2', null, b('every', 'Start times', { number: true, options: { 10: 'Every 10 minutes', 15: 'Every 15 minutes', 20: 'Every 20 minutes', 30: 'Every half hour', 45: 'Every 45 minutes', 60: 'Every hour', 90: 'Every hour and a half', 120: 'Every 2 hours' } }), n('buffer', 'Break around it, in minutes'), n('notice', 'Shortest notice, in hours'), n('ahead', 'Bookable up to, in days'), n('perDay', 'Most a day', '0 means no limit')),
      h('h2', null, 'What happens then'), b('confirm', 'When a client picks a time', { options: { '': 'It waits for your yes', auto: 'It is confirmed at once' }, hint: 'Visitors who are not signed in always wait for your yes, because anyone can type any email.' }), b('remind', 'Reminder by email', { number: true, options: { 0: 'None', 1: '1 hour before', 2: '2 hours before', 24: 'The day before', 48: '2 days before' } }),
      b('show', 'Who can find it', { options: { '': 'Everyone who books a time', link: 'Only people with its link', off: 'Nobody, it is switched off' } })],
      side: () => item.id && def.show !== 'off' && btn('Copy link', () => copy(publicUrl('/b/' + slug(item.name)))) };
  } });

const flip = (label, on, fn) => h('button.btn.small', { type: 'button', 'aria-pressed': String(on), onclick: e => { const x = fn(); e.target.setAttribute('aria-pressed', String(x)); } }, label);
let asPhone = false, signedOut = false; // how the portal preview is shown, kept while you undo
export const portals = library({ kind: 'portal', hash: 'portals', title: 'Client portals', noun: 'portal', intro: 'The area where clients sign in. Give it as many pages as you like, each with their forms, messages, payments and files, and your own banners, videos, text and web pages. The first portal is used at /portal; each one also has its own link.',
  fresh: () => ({ title: 'Welcome, {name}', welcome: '', pages: portalPages({}), design: { brand: settings.agency, logo: settings.logo || '', primary: settings.primary || '#dc2626', background: '#f4f4f2', font: settings.font || 'Rajdhani', width: 900 } }), thumb: x => h('p', { style: `border-left:6px solid ${/^#\w{6}$/.test(x.def.design?.primary) ? x.def.design.primary : '#dc2626'};padding-left:12px` }, x.def.title.replace('{name}', 'Ada')),
  async editor(item, view) {
    const { def } = item, [hs, fs, ws, meetings, forms] = await Promise.all([...['header', 'footer', 'widget', 'meeting'].map(k => api('GET', 'parts/' + k)), api('GET', 'forms')]);
    def.design ??= {}; def.pages = portalPages(def); delete def.show; delete def.widgets;
    const lists = { widgets: ws, meetings, forms: forms.filter(x => x.version && !x.archived) }, shown = Object.fromEntries(ws.map(w => [w.id, w.def])), box = h('div.stack'); let at = 0;
    const pick = list => ({ '': `The one shown everywhere: ${list.find(x => x.def.everywhere)?.name ?? 'none yet'}`, none: 'None', ...Object.fromEntries(list.map(x => [x.id, x.name])) });
    // The real portal, with a made-up client, on what you have not saved yet
    const frame = h('iframe.tryframe', { title: 'The portal as a client sees it' }); let timer;
    window.tryApi = tryPortal(() => ({ def, forms: lists.forms, signedOut, look: lookOf(def.design, (kind, id) => { const list = kind === 'header' ? hs : fs; return (list.find(x => x.id === Number(id)) ?? list.find(x => x.def.everywhere))?.def; }, shown, settings.language) }));
    const follow = () => { const id = frame.contentWindow.location.hash.slice(1), i = def.pages.findIndex(p => p.id === id); if (i >= 0 && i !== at) { at = i; paint(); } };
    frame.addEventListener('load', () => frame.contentWindow.addEventListener('hashchange', follow));
    const refresh = () => { const w = frame.contentWindow; if (!w) return; if (w.tryAgain) { if (w.location.hash.slice(1) !== def.pages[at].id) w.history.replaceState(null, '', '#' + def.pages[at].id); w.tryAgain(); } else frame.src = `${page('portal', 'try')}&${Date.now()}#${def.pages[at].id}`; };
    const draw = () => { clearTimeout(timer); timer = setTimeout(refresh, frame.src ? 250 : 0); };
    view.classList.toggle('phone', asPhone); view.append(h('div.row', { style: 'padding:10px' }, flip('Phone size', asPhone, () => { asPhone = view.classList.toggle('phone'); return asPhone; }), flip('Sign-in page', signedOut, () => { signedOut = !signedOut; draw(); return signedOut; }), h('span.muted', null, 'An example client. Nothing is saved or sent.')), frame);
    const b = binder(def, draw), d = binder(def.design, draw), turn = to => () => { at = to; paint(); draw(); }, newId = () => 'p' + Date.now().toString(36);
    const paint = () => {
      const p = def.pages[at];
      box.replaceChildren(h('div.tabs', { role: 'tablist' }, def.pages.map((x, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(i === at), onclick: turn(i) }, x.title || 'Untitled')), btn('Add page', () => { def.pages.push({ id: newId(), title: 'New page', blocks: [{ type: 'banner', label: 'Your heading' }] }); turn(def.pages.length - 1)(); }, '.small')),
        binder(p, () => { draw(); box.querySelector('[aria-selected=true]').textContent = p.title || 'Untitled'; })('title', 'Page name'), blockEditor(p.blocks, PORTAL_BLOCKS, lists, fn => { fn(); draw(); }),
        h('div.row', null, at > 0 && btn('Move page left', () => { def.pages.splice(at - 1, 0, ...def.pages.splice(at, 1)); turn(at - 1)(); }, '.small'), at < def.pages.length - 1 && btn('Move page right', () => { def.pages.splice(at + 1, 0, ...def.pages.splice(at, 1)); turn(at + 1)(); }, '.small'), btn('Duplicate page', () => { def.pages.splice(at + 1, 0, { ...structuredClone(p), id: newId(), title: `${p.title} copy` }); turn(at + 1)(); }, '.small'), def.pages.length > 1 && btn('Remove page', () => sure('Remove this page?', `"${p.title}" and what is on it leave this portal when you press Save.`, 'Remove page', () => { def.pages.splice(at, 1); turn(0)(); }), '.small.danger')));
    };
    paint();
    return { draw, fields: [b('title', 'Heading', { hint: '{name} becomes the client’s first name.' }), b('welcome', 'Welcome text', { rows: 3 }), b('signIn', 'Text on the sign-in page', { rows: 2 }), h('h2', null, 'Pages'), box,
      h('h2', null, 'Design'), d('look', 'Look', { options: LOOKS }), d('brand', 'Brand name'), d('logo', 'Logo link'), d.file('logo', 'Upload a logo', 'image/*'), h('div.grid2', null, d('primary', 'Main colour', { type: 'color' }), d('background', 'Background', { type: 'color' }), d('mode', 'Light and dark', { options: MODES }), d('font', 'Font', { options: Object.fromEntries(FONTS.map(x => [x === FONTS[0] && def.design.font === 'Inter' ? 'Inter' : x, x])) }), d('language', 'Language', { options: { '': 'Same as Settings', ...LANGUAGES } }), d('header', 'Header', { options: pick(hs) }), d('footer_id', 'Footer', { options: pick(fs) }))],
      side: () => item.id && [btn('Copy link', () => copy(publicUrl('/portal/' + slug(item.name)))), h('a.btn', { href: page('portal', slug(item.name)), target: '_blank' }, 'Open')] };
  } });
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ── Custom pages ──────────────────────────────────────────────
const SAMPLE = '[Replace: ', sample = what => `${SAMPLE}${what}]`, words = (label, text, beside) => ({ type: 'note', label, text, ...(beside && { beside }) });
const TEMPLATES = {
  Welcome: ['A warm start for a new client: what happens next and how to reach you.', () => [{ type: 'banner', label: `Welcome to ${settings.agency || 'our agency'}`, text: sample('one sentence on what you will do together'), wide: 'full', space: 'none', height: 'tall', align: 'center' }, words('What happens first', sample('the first two or three steps')), words('What we need from you', sample('files, access or answers'), true), { type: 'video', label: 'A short hello', url: '' }, { type: 'contact', label: 'Questions? Write to us', fill: 'tint', space: 'large' }]],
  'Services and prices': ['What you offer, what is included and what it costs, with a form to begin.', () => [{ type: 'banner', label: 'Services and prices', text: sample('who this is for'), wide: 'full', space: 'none' }, ...['First', 'Second', 'Third', 'Fourth'].map((x, i) => words(`${x} service`, `${sample('what is included')}\n\n**${sample('price')}**`, i % 2 === 1)), { type: 'form', label: 'Ready to start?', text: sample('what happens after they send it'), slug: '', fill: 'tint', space: 'large' }]],
  Video: ['One video in the middle, a few words and the next step.', () => [{ type: 'banner', label: sample('the title of the video'), height: 'slim', align: 'center' }, { type: 'video', url: '', space: 'large' }, { type: 'note', label: 'What you will see', text: sample('two or three sentences') }, { type: 'form', label: 'Next step', slug: '', fill: 'tint' }]],
  Contact: ['A message form that lands in your Inbox, with your address and hours beside it.', () => [{ type: 'banner', label: 'Contact us', text: sample('how fast you reply'), wide: 'full', space: 'none' }, { type: 'contact', label: 'Send a message', space: 'large' }, words('Visit or call', sample('address, phone and opening hours'), true)]],
  Blank: ['An empty page with only its title.', () => []],
};
const safeColour = c => /^#[0-9a-f]{6}$/i.test(c ?? '') ? c : '#dc2626';
const usable = x => x.version && !x.archived;
/** A page as a small still picture: the real blocks, without players, frames or anything you can press. */
function still(p, live) {
  const inner = h('div', null, p.meta.showTitle && h('div.band', null, h('div.bandin', null, h('h1', null, p.title))), bands(p.meta.blocks, { widgets: live, builder: true })), view = h('div.pagethumb', { inert: true, 'aria-hidden': 'true' }, inner);
  inner.querySelectorAll('iframe, video, audio').forEach(x => x.replaceWith(h('div.shot', null, x.tagName === 'VIDEO' ? 'Video' : 'Content')));
  if (!inner.children.length) inner.append(h('p.placeholder', null, p.html.trim() ? 'Your own code' : 'Empty page'));
  theme(view, { primary: p.meta.primary || settings.primary, background: p.meta.background || '#ffffff', font: settings.font, width: p.meta.width || 900, mode: 'light' }); return view;
}
/** Runs go, but asks first when a page that will be public still has text from a template. */
const checked = (p, go) => p.published && JSON.stringify([p.title, p.meta]).includes(SAMPLE) ? sure('Publish with sample text?', 'Some text on this page still says "[Replace: ...]". Visitors would see it.', 'Publish anyway', go) : go();
const status = x => h(x.published ? 'span.tag.live' : 'span.tag', null, x.published ? 'Published' : 'Draft'), who = x => x.meta.who === 'clients' && h('span.tag', null, 'Clients only');
let pageTab = 'Content', asVisitor = false;
export async function pages(id) {
  if (id === 'new') return show({ title: 'New page' }, null, h('p.muted', { style: 'margin:-10px 0 20px' }, 'Pick a start. The page stays a draft until you publish it, and everything on it can be changed.'), h('div.formcards', null, Object.entries(TEMPLATES).map(([name, [text, blocks]]) => { const p = { title: name === 'Blank' ? 'New page' : name, html: '', meta: { blocks: blocks(), ...(name === 'Blank' && { showTitle: true }) } };
    return h('article', { style: `--accent:${safeColour(settings.primary)}` }, still(p, {}), h('h2', null, name), h('p.muted', null, text), h('div.row', null, named(btn(name === 'Blank' ? 'Start empty' : 'Use this', async () => { const taken = (await api('GET', 'pages')).some(x => x.slug === slug(p.title)) ? `${slug(p.title)}-${Date.now().toString(36)}` : ''; location.hash = '#/pages/' + (await api('POST', 'pages', { ...p, slug: taken, published: false })).id; }, '.primary'), name))); })));
  const [all, ws] = await Promise.all([api('GET', 'pages'), api('GET', 'parts/widget')]), live = Object.fromEntries(ws.map(w => [w.id, w.def])); let p = all.find(x => x.id === Number(id));
  if (!p) {
    const fold = await folders('pages', () => pages()), list = h('div');
    const tools = x => h('div.row', null, h('a.btn.small', { href: '#/pages/' + x.id }, 'Edit'), h('a.btn.small', { href: page('p', x.slug), target: '_blank' }, 'Open'), named(btn('Copy link', () => copy(publicUrl('/p/' + x.slug)), '.small'), x.title),
      named(btn(x.published ? 'Unpublish' : 'Publish', () => { const to = { ...x, published: !x.published }; return checked(to, async () => { await api('POST', 'pages', to); toast(x.published ? 'Only your team can open it now' : 'Published'); await pages(); }); }, '.small'), x.title), named(btn('Duplicate', async () => { await api('POST', 'pages', { ...x, id: undefined, title: copyName(x.title, all.map(y => y.title)), slug: `${x.slug}-${Date.now().toString(36)}`, published: false }); await pages(); }, '.small'), x.title));
    const none = empty(all.length ? 'Nothing in this folder.' : 'No pages yet. Use one for a welcome note, a video, a price list or a contact form.', h('a.btn.primary', { href: '#/pages/new' }, 'New page'));
    fold.rows = all; fold.draw = () => { const rows = fold.only(all); list.replaceChildren(!rows.length ? h('div.panel', null, none) : cards ? cardList('div.formcards', rows, x => h('article', { style: `--accent:${safeColour(x.meta.primary || settings.primary)}`, ...dragRow(fold, x) }, still(x, live), h('div.row', null, fold.tick(x), status(x), who(x), x.meta.menu && h('span.tag', null, 'In portal menu'), x.folder && h('span.tag', null, x.folder)), h('h2', null, h('a', { href: '#/pages/' + x.id }, x.title)), h('p.muted', null, '/p/' + x.slug), tools(x)))
      : grid([['Page', x => h('a', { href: '#/pages/' + x.id }, x.title), x => x.title], ['Link', x => h('a', { href: page('p', x.slug), target: '_blank' }, '/p/' + x.slug)], ['Status', x => h('span', null, status(x), ' ', who(x)), x => x.published], ['Folder', x => x.folder, x => x.folder], ['', tools]], rows, none, fold.picked)); };
    show('Custom Pages', [layoutButton(() => fold.draw()), h('a.btn.primary', { href: '#/pages/new' }, 'New page')], h('p.muted', { style: 'margin:-10px 0 20px' }, 'Pages of your own next to your forms: a welcome, prices, a video or a contact page.'), fold.bar, list); fold.paint(); return fold.draw();
  }
  const [hs, fs, forms, meetings] = await Promise.all([api('GET', 'parts/header'), api('GET', 'parts/footer'), api('GET', 'forms'), api('GET', 'parts/meeting')]), lists = { widgets: ws, meetings, forms: forms.filter(usable), placing: PLACING }, pick = (first, list) => ({ ...first, ...Object.fromEntries(list.map(x => [x.id, x.name])) });
  const frame = h('iframe.tryframe', { title: 'The page as a visitor sees it' }), view = h('div.partview.live'), body = h('div.stack'); let lang = 'html', saved, timer;
  p.meta.blocks ??= [];
  // The real page, on what you have not saved yet
  window.tryApi = tryPage(() => ({ p, visitor: asVisitor, design: { brand: settings.agency, logo: settings.logo, primary: p.meta.primary || settings.primary, background: p.meta.background || '#ffffff', font: settings.font }, look: lookOf(p.meta, (kind, id) => { const list = kind === 'header' ? hs : fs; return (list.find(x => x.id === Number(id)) ?? list.find(x => x.def.everywhere))?.def; }, live, settings.language) }));
  const refresh = () => { const w = frame.contentWindow; if (!w) return; if (w.tryAgain) w.tryAgain(); else frame.src = `${page('p', 'try')}&${Date.now()}`; };
  const draw = () => { undo.later(); clearTimeout(timer); timer = setTimeout(refresh, frame.src ? 300 : 0); };
  view.classList.toggle('phone', asPhone);
  view.append(h('div.row', { style: 'padding:10px' }, flip('Phone size', asPhone, () => { asPhone = view.classList.toggle('phone'); return asPhone; }), flip('Signed-out visitor', asVisitor, () => { asVisitor = !asVisitor; draw(); return asVisitor; }), h('span.muted', null, 'The real page. Nothing is saved or sent.')), frame);
  const PANELS = {
    Content() {
      const b = binder(p, draw), insert = (label, list) => list.length > 0 && h('select', { 'aria-label': label, onchange: e => { if (!e.target.value) return; const at = body.querySelector('textarea.code').selectionStart; p.html = p.html.slice(0, at) + `\n[[${e.target.value}]]\n` + p.html.slice(at); paint(); draw(); } }, h('option', { value: '' }, label), list.map(([v, l]) => h('option', { value: v }, l)));
      return [b('title', 'Title'), b('slug', 'Link name', { hint: 'Empty uses the title' }), blockEditor(p.meta.blocks, PAGE_BLOCKS, lists, fn => { fn(); draw(); }),
        h('details', { open: !!(p.html || p.js) }, h('summary', null, 'Your own HTML, CSS and JavaScript'), h('div.stack', null, h('p.muted', null, 'Optional. Shown below the content above.'), h('div.tabs', { role: 'tablist' }, Object.entries({ html: 'HTML', css: 'CSS', js: 'JavaScript' }).map(([k, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === lang), onclick: () => { lang = k; paint(); body.querySelector('details').open = true; } }, l))), b(lang, { html: 'HTML', css: 'CSS', js: 'JavaScript' }[lang], { rows: 18, code: true }),
          lang === 'html' && h('div.grid2', null, insert('Insert a widget', ws.map(w => ['widget ' + w.id, w.name])), insert('Insert a form', forms.filter(usable).map(x => ['form ' + x.slug, x.title])))))];
    },
    Design() {
      const m = binder(p.meta, draw);
      return [h('div.grid2', null, m('background', 'Background', { type: 'color', value: '#ffffff' }), m('primary', 'Main colour', { type: 'color', value: settings.primary || '#dc2626' })), m('width', 'Content width in pixels', { number: true, placeholder: '900', hint: '480 to 1200' }), m('showTitle', 'Show the page title at the top', { type: 'checkbox' }), h('div.grid2', null, m('header', 'Header', { options: pick({ '': hs.some(x => x.def.everywhere) ? `The one shown everywhere: ${hs.find(x => x.def.everywhere).name}` : 'Your logo or name', none: 'None' }, hs) }), m('footer_id', 'Footer', { options: pick({ '': fs.some(x => x.def.everywhere) ? `The one shown everywhere: ${fs.find(x => x.def.everywhere).name}` : 'None', none: 'None' }, fs) })),
        h('p.muted', null, 'Width, spacing and background are set on each block, under Content. Same line puts up to three beside each other.')];
    },
    Settings() {
      const m = binder(p.meta, draw);
      return [binder(p, draw)('published', 'Published', { type: 'checkbox' }), m('who', 'Who can open it', { options: { '': 'Anyone with the link', clients: 'Signed-in clients only' } }), m('menu', 'Show in the menu of the client portal', { type: 'checkbox' }), m('crumbs', 'Show signed-in clients the way back to their library', { type: 'checkbox', value: p.meta.crumbs !== false }),
        h('h2', null, 'Search engines and sharing'), m('seoTitle', 'Title in search results', { hint: 'Empty uses the page title' }), m('description', 'Description', { rows: 2 }), m('image', 'Sharing image link', { placeholder: 'https://' }), m('noindex', 'Hide this page from search engines', { type: 'checkbox', value: !!p.meta.noindex || p.meta.who === 'clients' })];
    },
  };
  const paint = () => body.replaceChildren(h('div.row', null, status(p), who(p), h('span.muted', null, '/p/' + p.slug)), h('div.tabs', { role: 'tablist' }, Object.keys(PANELS).map(x => h('button', { type: 'button', role: 'tab', 'aria-selected': String(x === pageTab), onclick: () => { pageTab = x; paint(); } }, x))), ...PANELS[pageTab]().filter(Boolean));
  const undo = undoable(() => JSON.stringify(p), x => { p = x; paint(); draw(); });
  const save = () => checked(p, async () => { const out = await api('POST', 'pages', p); p.slug = out.slug; saved = undo.start(); toast(p.published ? 'Saved. The page is live.' : 'Saved as a draft'); paint(); });
  show({ title: p.title || 'New page', trail: inFolder('pages', 'pages', p.folder) }, [btn('Delete', () => sure('Delete this page?', `"${p.title}" will be deleted for good.`, 'Delete for good', async () => { await api('DELETE', 'pages/' + p.id); unsaved = null; location.hash = '#/pages'; }), '.danger'), undo.buttons(), btn('Copy link', () => copy(publicUrl('/p/' + p.slug))), btn('Save and open', async () => { await save(); window.open(page('p', p.slug), '_blank', 'noopener'); }), btn('Save', save, '.primary')],
    editorAndPreview('div.studio.big', null, h('div.panel', null, body), h('section.panel', null, h('h2', null, 'Preview'), view)));
  paint(); saved = undo.start(); unsaved = () => JSON.stringify(p) !== saved; refresh();
}
