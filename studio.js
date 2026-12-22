// Builders for the reusable parts: headers, footers, widgets, client portals and custom pages.
import { h, toast, copy, FONTS, theme } from './ui.js';
import { LOOKS, FIELDS, PAGE_BLOCKS, PORTAL_BLOCKS, portalPages } from './blocks.js';
import { content } from './messages.js';
import { WIDGETS } from './rules.js';
import { LANGUAGES } from './lang.js';
import { headerBar, footerBar, widgetBox, SLOTS, ITEMS, SOCIAL } from './parts.js';
import { api, act, btn, f, check, options, pickFile, upload, show, empty, table, grid, publicUrl, settings, sure, folders, dragRow } from './admin.js';
import { page, sandbox } from './site.js';
import { tryPortal, lookOf } from './try.js';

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
let openBlock; // the one block whose settings show; the others are one line each
/** Content you can add, order and edit. change(fn, key) runs an edit; without a key it was more than typing. */
export function blockEditor(list, kinds, { widgets = [], forms = [] }, change) {
  const box = h('div.stack'), from = { widgets: Object.fromEntries(widgets.map(w => [w.id, w.name])), forms: Object.fromEntries(forms.map(x => [x.slug, x.title])) }; let moving = null;
  const edit = fn => { change(fn); paint(); };
  const fields = x => { const b = binder(x, null, change); return h('div.stack', null, (FIELDS[x.type] ?? [['label', 'Heading']]).map(([key, label, o = {}]) => [b(key, label, o.from ? { ...o, options: { '': 'Choose one', ...from[o.from] } } : o), o.upload && b.file(key, 'Upload a file', o.upload, paint)])); };
  const paint = () => box.replaceChildren(...list.map((x, i) => h('div.rowitem', { ondragover: e => moving !== null && e.preventDefault(), ondrop: e => { if (moving === null) return; e.preventDefault(); e.stopPropagation(); const at = moving; moving = null; edit(() => list.splice(i, 0, ...list.splice(at, 1))); } },
    h('div.row', null, h('span.grip', { draggable: 'true', ondragstart: e => { moving = i; e.dataTransfer.setData('text/plain', 'block'); }, ondragend: () => { moving = null; } }, 'Drag'), h('button.blockname', { type: 'button', 'aria-expanded': String(x === openBlock), onclick: () => { openBlock = x === openBlock ? null : x; paint(); } }, h('strong', null, kinds[x.type] ?? x.type), x.label && h('small', null, x.label)), h('span.grow'),
      i > 0 && btn('Up', () => edit(() => list.splice(i - 1, 0, ...list.splice(i, 1))), '.small'), i < list.length - 1 && btn('Down', () => edit(() => list.splice(i + 1, 0, ...list.splice(i, 1))), '.small'), btn('Copy', () => edit(() => list.splice(i + 1, 0, structuredClone(x))), '.small'), btn('Remove', () => edit(() => list.splice(i, 1)), '.small')), x === openBlock && fields(x))),
  h('select', { 'aria-label': 'Add content', onchange: e => { const type = e.target.value; if (type) edit(() => { list.push(openBlock = { type, ...FRESH[type] }); }); } }, h('option', { value: '' }, 'Add content'), options(kinds)));
  paint(); return box;
}
const FRESH = { banner: { label: 'Your heading' }, note: { text: 'Write something helpful here.' }, contact: { label: 'Write to us' } };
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

/** List, editor and live preview for one kind of saved part. */
function library({ kind, hash, title, noun, intro, fresh, thumb, editor }) {
  return async id => {
    const all = await api('GET', 'parts/' + kind), item = id === 'new' ? { name: '', def: fresh() } : all.find(x => x.id === Number(id)), again = () => library({ kind, hash, title, noun, intro, fresh, thumb, editor })();
    if (!item) { const fold = await folders(kind, again), list = h('div'); fold.rows = all; fold.draw = () => list.replaceChildren(fold.only(all).length ? h('div.partlist', null, fold.only(all).map(x => h('article.panel', dragRow(fold, x), h('div.partview', { inert: true }, thumb(x)), h('div.row', null, fold.tick(x), h('a', { href: `#/${hash}/${x.id}` }, h('strong', null, x.name)), x.folder && h('span.tag', null, x.folder), h('span.grow'), h('a.btn.small', { href: `#/${hash}/${x.id}` }, 'Edit'),
        btn('Duplicate', async () => { await api('POST', 'parts/' + kind, { name: x.name + ' copy', def: x.def }); await again(); }, '.small'),
        btn('Delete', () => sure(`Delete this ${noun}?`, `"${x.name}" disappears from every form and page that uses it.`, 'Delete for good', async () => { await api('DELETE', `parts/${kind}/${x.id}`); await again(); }), '.small.danger'))))) : h('div.panel', null, empty(all.length ? `Nothing in this folder.` : kind === 'portal' ? 'Clients see the standard portal at /portal. Make your own to change its pages and look.' : `No ${noun}s yet.`, h('a.btn.primary', { href: `#/${hash}/new` }, `New ${noun}`))));
      show(title, h('a.btn.primary', { href: `#/${hash}/new` }, `New ${noun}`), h('p.muted', { style: 'margin:-10px 0 20px' }, intro), fold.bar, list); fold.paint(); return fold.draw(); }
    let past = [], next = [], last, saved, timer, name;
    const now = () => JSON.stringify({ name: name.value, def: item.def }), note = () => { const x = now(); if (x !== last) { past.push(last); past = past.slice(-100); next = []; last = x; } };
    const step = async (from, to) => { note(); if (!from.length) return toast('Nothing more to go back or forward to'); to.push(last); last = from.pop(); const x = JSON.parse(last); item.def = x.def; await open(x.name); };
    const save = async () => { const out = await api('POST', 'parts/' + kind, { id: item.id, name: name.value, def: item.def }); saved = now(); toast('Saved'); if (item.id) item.name = name.value; else location.hash = `#/${hash}/${out.id}`; };
    const open = async called => {
      name = h('input', { value: called, placeholder: `For example: Main ${noun}` });
      const view = h('div.partview.live'), controls = h('div.panel.stack', null, f('Name', name, 'Only you see this.')), { draw, fields, side } = await editor(item, view), later = () => { clearTimeout(timer); timer = setTimeout(note, 350); };
      controls.append(...fields.flat(2).filter(Boolean));
      show(item.id ? item.name : `New ${noun}`, [side?.(), h('a.btn', { href: '#/' + hash }, 'All ' + title.toLowerCase()), btn('Undo', () => step(past, next)), btn('Redo', () => step(next, past)), btn('Save', save, '.primary')], h(kind === 'portal' ? 'div.studio.big' : 'div.studio', { oninput: later, onchange: later, onclick: later, ondrop: later }, controls, h('section.panel', null, h('h2', null, 'Preview'), view)));
      draw();
    };
    await open(item.name); last = saved = now(); unsaved = () => now() !== saved;
  };
}

export const headers = library({ kind: 'header', hash: 'headers', title: 'Headers', noun: 'header', intro: 'Make a header once and use it on any form, page or portal.',
  fresh: () => ({ brand: settings.agency, logo: settings.logo || '', links: [], slots: { logo: 'left', menu: 'right', button: 'right' }, background: '#ffffff', colour: '#1b1b1a', height: 72, logoHeight: 44 }), thumb: x => headerBar(x.def),
  editor({ def }, view) {
    def.links ??= []; def.slots ??= {};
    let moving; const selects = {};
    const place = (k, slot) => { def.slots[k] = slot; selects[k].value = slot; draw(); };
    const draw = () => {
      const bar = headerBar(def, (k, el) => h('div.part', { draggable: 'true', title: 'Drag to the left, centre or right', ondragstart: e => { moving = k; e.dataTransfer.setData('text/plain', k); } }, el ?? h('span.muted', null, ITEMS[k])));
      for (const slot of bar.querySelectorAll('.slot')) { slot.addEventListener('dragover', e => { if (moving) { e.preventDefault(); slot.classList.add('over'); } }); slot.addEventListener('dragleave', () => slot.classList.remove('over')); slot.addEventListener('drop', e => { e.preventDefault(); if (moving) place(moving, slot.dataset.slot); moving = null; }); }
      bar.addEventListener('click', e => e.target.closest('a') && e.preventDefault());
      view.replaceChildren(bar, h('p.muted', { style: 'margin-top:12px' }, 'Drag the logo, menu or button to the left, centre or right.'));
    };
    const b = binder(def, draw);
    return { draw, fields: [b('brand', 'Name, shown when there is no logo'), b('logo', 'Logo link', { placeholder: '/files/... or https://' }), b.file('logo', 'Upload a logo', 'image/*'), h('div.grid2', null, b('logoHeight', 'Logo height', { number: true }), b('height', 'Header height', { number: true }), b('background', 'Background', { type: 'color' }), b('colour', 'Text colour', { type: 'color' })),
      h('h3', null, 'Positions'), h('div.grid3', null, Object.entries(ITEMS).map(([k, label]) => f(label, selects[k] = h('select', { value: def.slots[k] ?? 'left', onchange: e => place(k, e.target.value) }, options(Object.fromEntries(SLOTS.map(s => [s, { left: 'Left', center: 'Centre', right: 'Right' }[s]]))))))),
      h('h3', null, 'Menu'), rowList(def.links, linkRow(draw), draw, 'Menu item', () => ({ label: '', url: '' })), h('h3', null, 'Button'), h('div.grid2', null, b('buttonLabel', 'Button text'), b('buttonUrl', 'Button link', { placeholder: 'https://' }))] };
  } });

export const footers = library({ kind: 'footer', hash: 'footers', title: 'Footers', noun: 'footer', intro: 'Columns, contact details, social links and copyright, reused wherever you need them.',
  fresh: () => ({ columns: [{ title: 'About', text: '', links: [] }], contact: { title: 'Contact', email: settings.supportEmail ?? '' }, social: {}, copyright: `© {year} ${settings.agency || ''}`.trim(), background: '#1b1b1a', colour: '#ffffff' }), thumb: x => footerBar(x.def),
  editor({ def }, view) {
    def.columns ??= []; def.contact ??= {}; def.social ??= {};
    const draw = () => view.replaceChildren(footerBar(def)), b = binder(def, draw), c = binder(def.contact, draw), s = binder(def.social, draw);
    return { draw, fields: [h('div.grid2', null, b('background', 'Background', { type: 'color' }), b('colour', 'Text colour', { type: 'color' })), h('h3', null, 'Columns'), rowList(def.columns, x => { x.links ??= []; const k = binder(x, draw); return h('div.stack', null, k('title', 'Heading'), k('text', 'Text', { rows: 2 }), rowList(x.links, linkRow(draw), draw, 'Link', () => ({ label: '', url: '' }))); }, draw, 'Column', () => ({ title: '', text: '', links: [] })),
      h('h3', null, 'Contact'), c('title', 'Heading'), c('address', 'Address', { rows: 2 }), h('div.grid2', null, c('phone', 'Phone'), c('email', 'Email')), h('h3', null, 'Social links'), h('div.grid2', null, SOCIAL.map(x => s(x, x, { placeholder: 'https://' }))), b('copyright', 'Copyright', { hint: '{year} becomes the current year.' })] };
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

let asPhone = false, signedOut = false; // how the portal preview is shown, kept while you undo
export const portals = library({ kind: 'portal', hash: 'portals', title: 'Client portals', noun: 'portal', intro: 'The area where clients sign in. Give it as many pages as you like, each with their forms, messages, payments and files, and your own banners, videos, text and web pages. The first portal is used at /portal; each one also has its own link.',
  fresh: () => ({ title: 'Welcome, {name}', welcome: '', pages: portalPages({}), design: { brand: settings.agency, logo: settings.logo || '', primary: settings.primary || '#dc2626', background: '#f4f4f2', font: settings.font || 'Inter', width: 900 } }), thumb: x => h('p', { style: `border-left:6px solid ${/^#\w{6}$/.test(x.def.design?.primary) ? x.def.design.primary : '#dc2626'};padding-left:12px` }, x.def.title.replace('{name}', 'Ada')),
  async editor(item, view) {
    const { def } = item, [hs, fs, ws, forms] = await Promise.all([...['header', 'footer', 'widget'].map(k => api('GET', 'parts/' + k)), api('GET', 'forms')]);
    def.design ??= {}; def.pages = portalPages(def); delete def.show; delete def.widgets;
    const lists = { widgets: ws, forms: forms.filter(x => x.version && !x.archived) }, shown = Object.fromEntries(ws.map(w => [w.id, w.def])), box = h('div.stack'); let at = 0;
    const pick = list => ({ '': 'None', ...Object.fromEntries(list.map(x => [x.id, x.name])) });
    // The real portal, with a made-up client, on what you have not saved yet
    const frame = h('iframe.tryframe', { title: 'The portal as a client sees it' }); let timer;
    window.tryApi = tryPortal(() => ({ def, forms: lists.forms, signedOut, look: lookOf(def.design, (kind, id) => (kind === 'header' ? hs : fs).find(x => x.id === Number(id))?.def, shown, settings.language) }));
    const follow = () => { const id = frame.contentWindow.location.hash.slice(1), i = def.pages.findIndex(p => p.id === id); if (i >= 0 && i !== at) { at = i; paint(); } };
    frame.addEventListener('load', () => frame.contentWindow.addEventListener('hashchange', follow));
    const refresh = () => { const w = frame.contentWindow; if (!w) return; if (w.tryAgain) { if (w.location.hash.slice(1) !== def.pages[at].id) w.history.replaceState(null, '', '#' + def.pages[at].id); w.tryAgain(); } else frame.src = `${page('portal', 'try')}&${Date.now()}#${def.pages[at].id}`; };
    const draw = () => { clearTimeout(timer); timer = setTimeout(refresh, frame.src ? 250 : 0); };
    const flip = (label, on, fn) => h('button.btn.small', { type: 'button', 'aria-pressed': String(on), onclick: e => { const x = fn(); e.target.setAttribute('aria-pressed', String(x)); } }, label);
    view.classList.toggle('phone', asPhone); view.append(h('div.row', { style: 'padding:10px' }, flip('Phone size', asPhone, () => { asPhone = view.classList.toggle('phone'); return asPhone; }), flip('Sign-in page', signedOut, () => { signedOut = !signedOut; draw(); return signedOut; }), h('span.muted', null, 'An example client. Nothing is saved or sent.')), frame);
    const b = binder(def, draw), d = binder(def.design, draw), turn = to => () => { at = to; paint(); draw(); }, newId = () => 'p' + Date.now().toString(36);
    const paint = () => {
      const p = def.pages[at];
      box.replaceChildren(h('div.tabs', { role: 'tablist' }, def.pages.map((x, i) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(i === at), onclick: turn(i) }, x.title || 'Untitled')), btn('Add page', () => { def.pages.push({ id: newId(), title: 'New page', blocks: [{ type: 'banner', label: 'Your heading' }] }); turn(def.pages.length - 1)(); }, '.small')),
        binder(p, () => { draw(); box.querySelector('[aria-selected=true]').textContent = p.title || 'Untitled'; })('title', 'Page name'), blockEditor(p.blocks, PORTAL_BLOCKS, lists, fn => { fn(); draw(); }),
        h('div.row', null, at > 0 && btn('Move page left', () => { def.pages.splice(at - 1, 0, ...def.pages.splice(at, 1)); turn(at - 1)(); }, '.small'), at < def.pages.length - 1 && btn('Move page right', () => { def.pages.splice(at + 1, 0, ...def.pages.splice(at, 1)); turn(at + 1)(); }, '.small'), btn('Duplicate page', () => { def.pages.splice(at + 1, 0, { ...structuredClone(p), id: newId(), title: `${p.title} copy` }); turn(at + 1)(); }, '.small'), def.pages.length > 1 && btn('Remove page', () => sure('Remove this page?', `"${p.title}" and what is on it leave this portal when you press Save.`, 'Remove page', () => { def.pages.splice(at, 1); turn(0)(); }), '.small.danger')));
    };
    paint();
    return { draw, fields: [b('title', 'Heading', { hint: '{name} becomes the client’s first name.' }), b('welcome', 'Welcome text', { rows: 3 }), b('signIn', 'Text on the sign-in page', { rows: 2 }), h('h3', null, 'Pages'), box,
      h('h3', null, 'Design'), d('look', 'Look', { options: LOOKS }), d('brand', 'Brand name'), d('logo', 'Logo link'), d.file('logo', 'Upload a logo', 'image/*'), h('div.grid2', null, d('primary', 'Main colour', { type: 'color' }), d('background', 'Background', { type: 'color' }), d('font', 'Font', { options: Object.fromEntries(FONTS.map(x => [x, x])) }), d('language', 'Language', { options: { '': 'Same as Settings', ...LANGUAGES } }), d('header', 'Header', { options: pick(hs) }), d('footer_id', 'Footer', { options: pick(fs) }))],
      side: () => item.id && [btn('Copy link', () => copy(publicUrl('/portal/' + slug(item.name)))), h('a.btn', { href: page('portal', slug(item.name)), target: '_blank' }, 'Open')] };
  } });
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ── Custom pages ──────────────────────────────────────────────
export async function pages(id) {
  const all = await api('GET', 'pages'), p = id === 'new' ? { title: '', slug: '', html: '', css: '', js: '', meta: { blocks: [{ type: 'banner', label: 'Your heading' }] }, published: 0 } : all.find(x => x.id === Number(id));
  if (!p) { const fold = await folders('pages', () => pages()), list = h('div'); fold.rows = all; fold.draw = () => list.replaceChildren(grid([['Page', x => h('a', { href: '#/pages/' + x.id }, x.title), x => x.title], ['Link', x => h('a', { href: page('p', x.slug), target: '_blank' }, '/p/' + x.slug)], ['Status', x => h(x.published ? 'span.tag.live' : 'span.tag', null, x.published ? 'Published' : 'Draft'), x => x.published], ['Folder', x => x.folder, x => x.folder], ['', x => h('div.row', null, btn('Copy link', () => copy(publicUrl('/p/' + x.slug)), '.small'), btn(x.published ? 'Unpublish' : 'Publish', async () => { await api('POST', 'pages', { ...x, published: !x.published }); toast(x.published ? 'Only your team can open it now' : 'Published'); await pages(); }, '.small'), btn('Duplicate', async () => { await api('POST', 'pages', { ...x, id: undefined, title: x.title + ' copy', slug: '', published: false }); await pages(); }, '.small'))]], fold.only(all), empty('No pages yet. Use one for a welcome note, a video, a price list or a contact form.', h('a.btn.primary', { href: '#/pages/new' }, 'New page')), fold.picked));
    show('Custom Pages', h('a.btn.primary', { href: '#/pages/new' }, 'New page'), fold.bar, list); fold.paint(); return fold.draw(); }
  const [hs, fs, ws, forms] = await Promise.all([api('GET', 'parts/header'), api('GET', 'parts/footer'), api('GET', 'parts/widget'), api('GET', 'forms')]);
  const frame = h('iframe.preview', { title: 'Preview of your code', style: 'height:640px' }), view = h('div.pageview'), editor = h('div.stack'), live = Object.fromEntries(ws.map(w => [w.id, w.def])); let tab = 'html';
  p.meta.blocks ??= [];
  const code = () => { frame.hidden = !(p.html.trim() || p.js.trim()); if (!frame.hidden) runCode(frame, () => ({ html: p.html.replace(/\[\[\s*(widget|form)\s+([\w-]+)\s*\]\]/g, (_, k, x) => `<div style="padding:24px;border:2px dashed #999;text-align:center">${k === 'form' ? 'Form' : 'Widget'}: ${k === 'form' ? x : (ws.find(w => w.id === Number(x))?.name ?? 'not found').replace(/[<&]/g, '')}</div>`), css: p.css, js: p.js, width: p.meta.width })); };
  const drawBlocks = () => { theme(view, { primary: p.meta.primary || settings.primary, background: p.meta.background || '#ffffff', font: settings.font, width: p.meta.width || 900 }); view.replaceChildren(h('div.blocks', { inert: true }, content(p.meta.blocks, { widgets: live, builder: true }))); };
  const draw = () => { drawBlocks(); code(); };
  const b = binder(p, code), m = binder(p.meta, draw), none = list => ({ '': 'None', ...Object.fromEntries(list.map(x => [x.id, x.name])) });
  const insert = (label, list) => list.length > 0 && h('select', { 'aria-label': label, onchange: e => { if (!e.target.value) return; const t = editor.querySelector('textarea'), at = t.selectionStart; tab = 'html'; p.html = p.html.slice(0, at) + `\n[[${e.target.value}]]\n` + p.html.slice(at); paint(); draw(); } }, h('option', { value: '' }, label), list.map(([v, l]) => h('option', { value: v }, l)));
  const paint = () => editor.replaceChildren(h('div.tabs', { role: 'tablist' }, Object.entries({ html: 'HTML', css: 'CSS', js: 'JavaScript' }).map(([k, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), onclick: () => { tab = k; paint(); } }, l))), b(tab, { html: 'HTML', css: 'CSS', js: 'JavaScript' }[tab], { rows: 18, code: true }),
    ...(tab === 'html' ? [h('div.grid2', null, insert('Insert a widget', ws.map(w => ['widget ' + w.id, w.name])), insert('Insert a form', forms.filter(x => x.version && !x.archived).map(x => ['form ' + x.slug, x.title])))] : []));
  paint();
  let saved = JSON.stringify(p); unsaved = () => JSON.stringify(p) !== saved;
  const save = async open => { const out = await api('POST', 'pages', p); saved = JSON.stringify(p); toast('Page saved'); if (open) window.open(page('p', out.slug), '_blank', 'noopener'); if (p.id) { p.slug = out.slug; } else location.hash = '#/pages/' + out.id; };
  show(p.title || 'New page', [p.id && btn('Delete', () => sure('Delete this page?', `"${p.title}" will be deleted for good.`, 'Delete for good', async () => { await api('DELETE', 'pages/' + p.id); unsaved = null; location.hash = '#/pages'; }), '.danger'), btn('Save and open', () => save(true)), btn('Save', () => save(), '.primary')],
    h('div.studio.wide', null, h('div.panel.stack', null, h('div.grid2', null, b('title', 'Title'), b('slug', 'Link name', { hint: 'Empty uses the title' })), b('published', 'Published', { type: 'checkbox' }), h('h3', null, 'Content'), blockEditor(p.meta.blocks, PAGE_BLOCKS, { widgets: ws, forms: forms.filter(x => x.version && !x.archived) }, fn => { fn(); drawBlocks(); }),
      h('details', { open: !!(p.html || p.js) }, h('summary', null, 'Your own HTML, CSS and JavaScript'), h('div.stack', null, h('p.muted', null, 'Optional. Shown below the content above.'), editor)),
      h('h3', null, 'Layout'), h('div.grid2', null, m('background', 'Background', { type: 'color', value: '#ffffff' }), m('primary', 'Main colour', { type: 'color', value: settings.primary || '#dc2626' })), h('div.grid3', null, m('width', 'Content width in pixels', { number: true, hint: '480 to 1200' }), m('header', 'Header', { options: none(hs) }), m('footer_id', 'Footer', { options: none(fs) })),
      h('h3', null, 'Search engines and sharing'), m('seoTitle', 'Title in search results', { hint: 'Empty uses the page title' }), m('description', 'Description', { rows: 2 }), m('image', 'Sharing image link', { placeholder: 'https://' }), m('noindex', 'Hide this page from search engines', { type: 'checkbox' })),
    h('section.panel', null, h('h2', null, 'Preview'), view, frame)));
  draw();
}
