// Builders for the reusable parts: headers, footers, widgets, client portals and custom pages.
import { h, toast, copy, theme, FONTS } from './ui.js';
import { WIDGETS } from './rules.js';
import { LANGUAGES } from './lang.js';
import { headerBar, footerBar, widgetBox, SLOTS, ITEMS, SOCIAL } from './parts.js';
import { api, act, btn, f, check, options, pickFile, upload, show, empty, table, grid, publicUrl, settings, sure, folders, dragRow } from './admin.js';
import { page, sandbox } from './site.js';

/** Inputs tied to keys of obj; every change calls redraw. */
function binder(obj, redraw) {
  const b = (key, label, o = {}) => {
    const set = e => { obj[key] = o.type === 'checkbox' ? e.target.checked : o.number && e.target.value !== '' ? Number(e.target.value) : e.target.value; redraw(); };
    if (o.type === 'checkbox') return check(label, { checked: o.value ?? !!obj[key], onchange: set });
    const value = obj[key] ?? o.value ?? '';
    return f(label, o.options ? h('select', { value, onchange: set }, options(o.options)) : h(o.rows ? `textarea${o.code ? '.code' : ''}` : 'input', { type: o.rows ? null : o.type ?? (o.number ? 'number' : 'text'), rows: o.rows, value, placeholder: o.placeholder, spellcheck: o.code ? 'false' : null, oninput: set }), o.hint);
  };
  b.file = (key, label, accept, after) => {
    const drop = h('div.dropfile', { ondragover: e => e.preventDefault(), ondrop: act(async e => { const [file] = e.dataTransfer.files; if (file) await put(file); }) }, btn(label, () => pickFile(accept, async ([file]) => put(file)), '.small'), h('span', null, 'or drop it here'));
    const put = async file => { obj[key] = await upload(file); redraw(); after?.(); toast('Uploaded'); };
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
const linkRow = redraw => x => { const b = binder(x, redraw); return h('div.grid2', null, b('label', 'Text'), b('url', 'Link', { placeholder: 'https://' })); };
let previewTimer;
function runCode(frame, code) { clearTimeout(previewTimer); previewTimer = setTimeout(() => sandbox(frame, code()), 400); }

/** List, editor and live preview for one kind of saved part. */
function library({ kind, hash, title, noun, intro, fresh, thumb, editor }) {
  return async id => {
    const all = await api('GET', 'parts/' + kind), item = id === 'new' ? { name: '', def: fresh() } : all.find(x => x.id === Number(id)), again = () => library({ kind, hash, title, noun, intro, fresh, thumb, editor })();
    if (!item) { const fold = await folders(kind, again), list = h('div'); fold.rows = all; fold.draw = () => list.replaceChildren(fold.only(all).length ? h('div.partlist', null, fold.only(all).map(x => h('article.panel', dragRow(fold, x), h('div.partview', { inert: true }, thumb(x)), h('div.row', null, fold.tick(x), h('a', { href: `#/${hash}/${x.id}` }, h('strong', null, x.name)), x.folder && h('span.tag', null, x.folder), h('span.grow'), h('a.btn.small', { href: `#/${hash}/${x.id}` }, 'Edit'),
        btn('Duplicate', async () => { await api('POST', 'parts/' + kind, { name: x.name + ' copy', def: x.def }); await again(); }, '.small'),
        btn('Delete', () => sure(`Delete this ${noun}?`, `"${x.name}" disappears from every form and page that uses it.`, 'Delete for good', async () => { await api('DELETE', `parts/${kind}/${x.id}`); await again(); }), '.small.danger'))))) : h('div.panel', null, empty(all.length ? `Nothing in this folder.` : `No ${noun}s yet.`, h('a.btn.primary', { href: `#/${hash}/new` }, `New ${noun}`))));
      show(title, h('a.btn.primary', { href: `#/${hash}/new` }, `New ${noun}`), h('p.muted', { style: 'margin:-10px 0 20px' }, intro), fold.bar, list); fold.paint(); return fold.draw(); }
    const name = h('input', { value: item.name, placeholder: `For example: Main ${noun}` }), view = h('div.partview.live'), controls = h('div.panel.stack', null, f('Name', name, 'Only you see this.'));
    const { draw, fields, side } = await editor(item, view);
    controls.append(...fields.flat().filter(Boolean));
    const save = async () => { const out = await api('POST', 'parts/' + kind, { id: item.id, name: name.value, def: item.def }); toast('Saved'); if (item.id) item.name = name.value; else location.hash = `#/${hash}/${out.id}`; };
    show(item.id ? item.name : `New ${noun}`, [side?.(), h('a.btn', { href: '#/' + hash }, 'All ' + title.toLowerCase()), btn('Save', save, '.primary')], h('div.studio', null, controls, h('section.panel', null, h('h2', null, 'Preview'), view)));
    draw();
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

const SHOW = { forms: 'Their forms', payments: 'Their payments', files: 'Their files', profile: 'Their details and password' };
export const portals = library({ kind: 'portal', hash: 'portals', title: 'Client portals', noun: 'portal', intro: 'The area where clients sign in to see their forms, payments and files. The first portal is used at /portal; each one also has its own link.',
  fresh: () => ({ title: 'Welcome, {name}', welcome: '', show: Object.keys(SHOW), widgets: [], design: { brand: settings.agency, logo: settings.logo || '', primary: settings.primary || '#dc2626', background: '#f4f4f2', font: settings.font || 'Inter', width: 900 } }), thumb: x => h('p', { style: `border-left:6px solid ${/^#\w{6}$/.test(x.def.design?.primary) ? x.def.design.primary : '#dc2626'};padding-left:12px` }, x.def.title.replace('{name}', 'Ada')),
  async editor(item, view) {
    const { def } = item, [hs, fs, ws] = await Promise.all(['header', 'footer', 'widget'].map(k => api('GET', 'parts/' + k)));
    def.design ??= {}; def.show ??= []; def.widgets ??= [];
    const pick = list => ({ '': 'None', ...Object.fromEntries(list.map(x => [x.id, x.name])) }), find = (list, id) => list.find(x => x.id === Number(id))?.def;
    const draw = () => {
      theme(view, def.design);
      const head = find(hs, def.design.header), foot = find(fs, def.design.footer_id);
      view.replaceChildren(head ? headerBar(head) : headerBar({ brand: def.design.brand, logo: def.design.logo }), h('div.portalview', null, h('h2', null, def.title.replace('{name}', 'Ada')), def.welcome && h('p', { style: 'white-space:pre-line' }, def.welcome), def.show.map(k => h('div.panel', null, h('strong', null, SHOW[k]), h('p.muted', null, { forms: 'Client onboarding: in progress, 4 of 23 sections', payments: '$250.00, paid', files: 'logo.png', profile: 'Name, company, phone and password' }[k]))), def.widgets.map(id => find(ws, id) && h('div.panel', null, widgetBox(find(ws, id), id)))), foot ? footerBar(foot) : '');
    };
    const b = binder(def, draw), d = binder(def.design, draw), tick = (list, key, label) => check(label, { checked: list.includes(key), onchange: e => { if (e.target.checked) list.push(key); else list.splice(list.indexOf(key), 1); if (list === def.show) list.sort((x, y) => Object.keys(SHOW).indexOf(x) - Object.keys(SHOW).indexOf(y)); draw(); } });
    return { draw, fields: [b('title', 'Heading', { hint: '{name} becomes the client’s first name.' }), b('welcome', 'Welcome text', { rows: 3 }), h('h3', null, 'What clients see'), Object.entries(SHOW).map(([k, l]) => tick(def.show, k, l)), ws.length > 0 && h('h3', null, 'Widgets'), ws.map(w => tick(def.widgets, w.id, w.name)),
      h('h3', null, 'Design'), d('brand', 'Brand name'), d('logo', 'Logo link'), d.file('logo', 'Upload a logo', 'image/*'), h('div.grid2', null, d('primary', 'Main colour', { type: 'color' }), d('background', 'Background', { type: 'color' }), d('font', 'Font', { options: Object.fromEntries(FONTS.map(x => [x, x])) }), d('language', 'Language', { options: { '': 'Same as Settings', ...LANGUAGES } }), d('header', 'Header', { options: pick(hs) }), d('footer_id', 'Footer', { options: pick(fs) }))],
      side: () => item.id && [btn('Copy link', () => copy(publicUrl('/portal/' + slug(item.name)))), h('a.btn', { href: page('portal', slug(item.name)), target: '_blank' }, 'Open')] };
  } });
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// ── Custom pages ──────────────────────────────────────────────
export async function pages(id) {
  const all = await api('GET', 'pages'), p = id === 'new' ? { title: '', slug: '', html: '<h1>New page</h1>\n<p>Write something here.</p>\n', css: '', js: '', meta: {}, published: 0 } : all.find(x => x.id === Number(id));
  if (!p) { const fold = await folders('pages', () => pages()), list = h('div'); fold.rows = all; fold.draw = () => list.replaceChildren(grid([['Page', x => h('a', { href: '#/pages/' + x.id }, x.title), x => x.title], ['Link', x => h('a', { href: page('p', x.slug), target: '_blank' }, '/p/' + x.slug)], ['Status', x => h(x.published ? 'span.tag.live' : 'span.tag', null, x.published ? 'Published' : 'Draft'), x => x.published], ['Folder', x => x.folder, x => x.folder], ['', x => btn('Copy link', () => copy(publicUrl('/p/' + x.slug)), '.small')]], fold.only(all), empty('No pages yet. Use one for a welcome note, a price list or an embedded widget.', h('a.btn.primary', { href: '#/pages/new' }, 'New page')), fold.picked));
    show('Custom Pages', h('a.btn.primary', { href: '#/pages/new' }, 'New page'), fold.bar, list); fold.paint(); return fold.draw(); }
  const [hs, fs, ws, forms] = await Promise.all([api('GET', 'parts/header'), api('GET', 'parts/footer'), api('GET', 'parts/widget'), api('GET', 'forms')]);
  const frame = h('iframe.preview', { title: 'Preview', style: 'height:640px' }), editor = h('div.stack'); let tab = 'html';
  const draw = () => runCode(frame, () => ({ html: p.html.replace(/\[\[\s*(widget|form)\s+([\w-]+)\s*\]\]/g, (_, k, x) => `<div style="padding:24px;border:2px dashed #999;text-align:center">${k === 'form' ? 'Form' : 'Widget'}: ${k === 'form' ? x : (ws.find(w => w.id === Number(x))?.name ?? 'not found').replace(/[<&]/g, '')}</div>`), css: p.css, js: p.js, width: p.meta.width }));
  const b = binder(p, draw), m = binder(p.meta, draw), none = list => ({ '': 'None', ...Object.fromEntries(list.map(x => [x.id, x.name])) });
  const insert = (label, list) => list.length > 0 && h('select', { 'aria-label': label, onchange: e => { if (!e.target.value) return; const t = editor.querySelector('textarea'), at = t.selectionStart; tab = 'html'; p.html = p.html.slice(0, at) + `\n[[${e.target.value}]]\n` + p.html.slice(at); paint(); draw(); } }, h('option', { value: '' }, label), list.map(([v, l]) => h('option', { value: v }, l)));
  const paint = () => editor.replaceChildren(h('div.tabs', { role: 'tablist' }, Object.entries({ html: 'HTML', css: 'CSS', js: 'JavaScript' }).map(([k, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === tab), onclick: () => { tab = k; paint(); } }, l))), b(tab, { html: 'HTML', css: 'CSS', js: 'JavaScript' }[tab], { rows: 18, code: true }),
    ...(tab === 'html' ? [h('div.grid2', null, insert('Insert a widget', ws.map(w => ['widget ' + w.id, w.name])), insert('Insert a form', forms.filter(x => x.version && !x.archived).map(x => ['form ' + x.slug, x.title])))] : []));
  paint();
  const save = async open => { const out = await api('POST', 'pages', p); toast('Page saved'); if (open) window.open(page('p', out.slug), '_blank', 'noopener'); if (p.id) { p.slug = out.slug; } else location.hash = '#/pages/' + out.id; };
  show(p.title || 'New page', [p.id && btn('Delete', () => sure('Delete this page?', `"${p.title}" will be deleted for good.`, 'Delete for good', async () => { await api('DELETE', 'pages/' + p.id); location.hash = '#/pages'; }), '.danger'), btn('Save and open', () => save(true)), btn('Save', () => save(), '.primary')],
    h('div.studio.wide', null, h('div.panel.stack', null, h('div.grid2', null, b('title', 'Title'), b('slug', 'Link name', { hint: 'Empty uses the title' })), b('published', 'Published', { type: 'checkbox' }), editor,
      h('h3', null, 'Layout'), h('div.grid3', null, m('width', 'Content width in pixels', { number: true, hint: 'Empty fills the page' }), m('header', 'Header', { options: none(hs) }), m('footer_id', 'Footer', { options: none(fs) })),
      h('h3', null, 'Search engines and sharing'), m('seoTitle', 'Title in search results', { hint: 'Empty uses the page title' }), m('description', 'Description', { rows: 2 }), m('image', 'Sharing image link', { placeholder: 'https://' }), m('noindex', 'Hide this page from search engines', { type: 'checkbox' })),
    h('section.panel', null, h('h2', null, 'Preview'), frame)));
  draw();
}
