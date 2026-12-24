import { h, api as call, toast, dialog, confirmBox, copy, size, when, dates, safeUrl, fileUrl, signedIn, crumbs, useFont, FILE_KINDS, kindOf, fileLibrary, nudge, alertsOn, alertsButton } from './ui.js';
import { API, ROOT, page } from './site.js';

if (top !== self) throw new Error('The admin only opens as its own page.'); // nobody can frame it and trick a click
import { STATUS, INPUTS, BLOCKS, TYPES, answers, letter, watchOnly, isInput, sourceOf, momentIn, wallIn, zoneName, percent } from './rules.js';
import { lessonOf, coverOf, applySettings } from './blocks.js';
import { lessonsPanel, modules } from './course.js';
import { timeline, bars } from './charts.js';
import { builder } from './builder.js';
import { logoEditor } from './logo.js';
import { headers, footers, widgets, portals, pages } from './studio.js';
import { inbox } from './inbox.js';
import { scripts, payments, emailSettings, integrations, workflows, team, profile, general, sync } from './config.js';
['Inter', 'Space Mono'].forEach(useFont);

const app = document.getElementById('app');
/** Downloads need your sign-in, which a plain link cannot carry, so they are fetched and saved here. */
export async function download(href) {
  try {
    const res = await fetch(API + href, { headers: signedIn() });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'The download did not work.');
    h('a', { href: URL.createObjectURL(await res.blob()), download: decodeURIComponent(/filename\*?=(?:UTF-8'')?"?([^";]+)/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'download') }).click();
  } catch (x) { toast(x.message, true); }
}
document.addEventListener('click', e => {
  const a = e.target.closest?.('a[href^="/api/"], a[href^="/r/"]');
  if (!a) return;
  e.preventDefault();
  const href = a.getAttribute('href');
  if (href.startsWith('/r/')) open(page('r', href.slice(3)), '_blank', 'noopener'); // the client's form, opened by staff
  else download(href);
});
export let settings = {};
const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
export async function refresh() {
  settings = await api('GET', 'settings');
  if (!settings.timezone && settings.me.role === 'admin') { await api('PUT', 'settings', { timezone: deviceZone }); settings.timezone = deviceZone; toast(`Your time zone is now ${zoneName(deviceZone)}. You can change it under General Settings.`); }
  dates.zone = settings.timezone; dates.style = settings.dateFormat;
}

export async function api(method, url, body, file) {
  try { return await call(method, '/api/admin/' + url, body, file); }
  catch (e) { if (e.status === 401) signIn(); throw e; }
}
/** Wraps a click or submit handler: shows failures and blocks double clicks. */
export const act = fn => async e => {
  e?.preventDefault?.();
  const btn = e?.submitter ?? (e?.currentTarget?.tagName === 'BUTTON' ? e.currentTarget : null);
  if (btn) { btn.disabled = true; btn.setAttribute('aria-busy', 'true'); }
  try { await fn(e); } catch (x) { toast(x.message, true); } finally { if (btn) { btn.disabled = false; btn.removeAttribute('aria-busy'); } }
};
/** Which of your addresses a client gets the email from. Hidden while there is only one. */
export const fromPick = value => { const list = settings.senders ?? [], el = h('select', { 'aria-label': 'Send from', value: value || settings.sendFrom }, list.map(a => h('option', { value: a.id }, a.email || 'Google script'))); return Object.assign(el, { many: list.length > 1 }); };
export const btn = (label, fn, cls = '') => h('button.btn' + cls, { type: 'button', onclick: act(fn) }, label);
/** Says what a repeated button is about, for people who hear the page. */
export const named = (b, what) => { if (b) b.setAttribute('aria-label', `${b.textContent}: ${what}`); return b; };
export const f = (label, control, hint) => h('label.f', null, h('span', null, label), control, hint && h('small', null, hint));
export const check = (label, attrs) => h('label.check', null, h('input', { type: 'checkbox', ...attrs }), label);
export const options = list => Object.entries(list).map(([k, v]) => h('option', { value: k }, v));
/** publicUrl('/r/TOKEN'): the link to send people. baseUrl is your public address, when set. */
/** The public link of a form, survey or visual onboard. */
export const openPath = x => (x.kind === 'guide' ? '/c/' : '/f/') + x.slug;
export const publicUrl = p => { const [, kind, k = ''] = p.split('/'); return settings.baseUrl ? `${settings.baseUrl}/${kind}/${k ? '?' + k : ''}` : page(kind, k); };
export const isAdmin = () => settings.me.role === 'admin';
export const sure = async (title, text, label, fn) => { if (await confirmBox(title, text, label)) await fn(); };

const tag = s => h(`span.tag.${s}`, null, STATUS[s]);
export const who = r => r.company || r.name || r.email;
export const empty = (text, action) => h('div.empty', null, h('p', null, text), action);
export const table = (heads, rows, none) => rows.length ? h('div.tablewrap', null, h('table', null, h('thead', null, h('tr', null, heads.map(x => h(x.startsWith('#') ? 'th.num' : 'th', null, x.replace('#', ''))))), h('tbody', null, rows))) : h('div.panel', null, none);
const feed = (events, named) => events.length ? h('ul.feed', null, events.map(e => h(`li.${e.kind}`, null, h('small', null, [named && who(e), { agency: 'You wrote', client: 'Client wrote' }[e.kind], when(e.at)].filter(Boolean).join(', ')), named && e.response_id ? h('a', { href: '#/submission/' + e.response_id }, e.text) : e.text))) : h('p.muted', null, 'Nothing yet.');
export function pickFile(accept, fn, multiple) { const i = h('input', { type: 'file', accept, multiple, onchange: act(() => fn([...i.files])) }); i.click(); }
/** Sends a file and returns its id. Bigger ones go in parts with their progress on screen; a part that fails is sent again. */
let sending = 0;
addEventListener('beforeunload', e => { if (sending) e.preventDefault(); });
export async function sendUp(file) {
  if (file.size <= 8 * 1048576) return (await api('POST', 'files', null, file)).id;
  const { id, part } = await api('POST', 'files/big', { name: file.name, size: file.size }), n = Math.ceil(file.size / part), bar = h('progress', { value: 0, max: n, 'aria-label': `Uploading ${file.name}` }), note = toast(`Uploading ${file.name}, ${size(file.size)}. Keep this page open.`, false, true);
  note.append(bar); sending++;
  try {
    for (let i = 0; i < n; i++) for (let tries = 1; ; tries++) {
      try { await api('PUT', `files/${id}/parts/${i}`, null, Object.assign(file.slice(i * part, (i + 1) * part), { name: file.name })); bar.value = i + 1; break; }
      catch (e) { if (tries === 5 || [401, 404, 409].includes(e.status)) throw e; await new Promise(r => setTimeout(r, tries * 2000)); }
    }
  } finally { sending--; note.remove(); }
  return id;
}
export const upload = async file => '/files/' + await sendUp(file);

/** A table that sorts by its headings and shows 50 rows at a time. columns: [heading, cell, sort value?] */
export function grid(columns, rows, none, picked) {
  const PAGE = 50, box = h('div'); let by = -1, down = false, page = 0;
  const draw = () => {
    const key = columns[by]?.[2], list = key ? rows.toSorted((a, b) => { const x = key(a) ?? '', y = key(b) ?? ''; return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * (down ? -1 : 1); }) : rows;
    const last = Math.max(0, Math.ceil(list.length / PAGE) - 1); page = Math.min(page, last);
    const shown = list.slice(page * PAGE, (page + 1) * PAGE);
    const all = picked && h('input', { type: 'checkbox', 'aria-label': 'Select all on this page', checked: shown.length > 0 && shown.every(r => picked.has(r.id)), onchange: e => { for (const r of shown) e.target.checked ? picked.add(r.id) : picked.delete(r.id); picked.changed(); draw(); } });
    box.replaceChildren(rows.length ? h('div.tablewrap', null, h('table', null, h('thead', null, h('tr', null, picked && h('th', null, all), columns.map(([name, , sort], i) => h(name.startsWith('#') ? 'th.num' : 'th', { 'aria-sort': i === by ? down ? 'descending' : 'ascending' : null },
      sort ? h('button', { type: 'button', onclick: () => { down = by === i && !down; by = i; draw(); } }, name.replace('#', ''), i === by && (down ? ' ↓' : ' ↑')) : name.replace('#', ''))))),
    h('tbody', null, shown.map(r => h('tr', null, picked && h('td', null, h('input', { type: 'checkbox', 'aria-label': 'Select ' + (who(r) || r.title), checked: picked.has(r.id), onchange: e => { e.target.checked ? picked.add(r.id) : picked.delete(r.id); picked.changed(); } })), columns.map(([name, cell]) => h(name.startsWith('#') ? 'td.num' : 'td', null, cell(r)))))))) : h('div.panel', null, none),
    last > 0 && h('div.row.pager', null, btn('Previous', () => { page--; draw(); }, '.small'), h('span.muted', null, `Page ${page + 1} of ${last + 1}, ${list.length} in total`), btn('Next', () => { page++; draw(); }, '.small')) || '');
    const [prev, next] = box.querySelectorAll('.pager .btn'); if (prev) { prev.disabled = page === 0; next.disabled = page === last; }
  };
  draw(); return box;
}
/** Cards 60 (or step) at a time with a "Show more" button, so thousands of rows stay quick on a phone. */
export function cardList(cls, rows, card, step = 60) {
  const box = h(cls), more = h('button.btn.more', { type: 'button', onclick: () => add() }), add = () => {
    box.append(...rows.slice(box.children.length, box.children.length + step).map(card));
    more.hidden = box.children.length >= rows.length; more.textContent = `Show more (${rows.length - box.children.length} left)`;
  };
  add(); return h('div', null, box, more);
}
// ── Folders, the same on every list ───────────────────────────
const openFolder = {}; let path = []; // the trail above the title
export const listOf = kind => ({ guide: 'guides', survey: 'surveys' })[kind] ?? 'forms';
/** The folders an item sits in, for its trail. Each one opens the list at that folder. */
export const inFolder = (kind, list, folder) => (folder ? folder.split('/') : []).map((x, i, a) => [x, () => { openFolder[kind] = a.slice(0, i + 1).join('/'); location.hash = '#/' + list; }]);
const within = (x, dir) => x === dir || (x ?? '').startsWith(dir + '/'), leaf = x => x.slice(x.lastIndexOf('/') + 1), above = x => x.includes('/') ? x.slice(0, x.lastIndexOf('/')) : '';
/** Folder chips with counts over a list, and moving what you ticked. Set fold.rows and fold.draw, then call fold.paint(). */
export async function folders(kind, again, picked = new Set()) {
  const names = await api('GET', 'folders/' + kind), at = () => openFolder[kind] ?? '', bar = h('div.folders', { role: 'group', 'aria-label': 'Folders' });
  const ask = (title, cur, parent, fn) => { // cur: the folder being changed, which cannot go inside itself
    const i = h('input', { value: leaf(cur), required: true, maxlength: 60 }), p = h('select', { value: parent }, h('option', { value: '' }, 'Top level'), names.filter(x => !cur || !within(x, cur)).map(x => h('option', { value: x }, x.replaceAll('/', ' / '))));
    const d = dialog(title, h('form.stack', { id: 'folder', onsubmit: act(async () => { await fn([p.value, i.value.trim()].filter(Boolean).join('/')); d.close(); }) }, f('Folder name', i), names.length > (cur ? 1 : 0) && f('Inside', p)), [h('button.btn.primary', { form: 'folder' }, 'Save')]); i.select();
  };
  const go = async name => { openFolder[kind] = name; picked.clear?.(); await again(); };
  const move = h('select', { 'aria-label': 'Move ticked items to a folder', onchange: act(async e => {
    const to = e.target.value; e.target.value = '#';
    if (to === '#') return;
    const { n } = await api('POST', `folders/${kind}/move`, { ids: [...picked], folder: to });
    toast(`${n} moved ${to ? 'to ' + to : 'out of their folder'}`); picked.clear(); await again();
  }) });
  const before = picked.changed;
  picked.changed = () => { before?.(); move.disabled = !picked.size; move.replaceChildren(h('option', { value: '#' }, picked.size ? `Move ${picked.size} to…` : 'Tick items to move them'), names.map(x => h('option', { value: x }, x.replaceAll('/', ' / '))), h('option', { value: '' }, 'No folder')); };
  const fold = { bar, picked, rows: [], draw: null,
    only: rows => rows.filter(r => !at() || (at() === '/none' ? !r.folder : within(r.folder, at()))),
    tick: r => h('input.tick', { type: 'checkbox', 'aria-label': 'Tick ' + (r.title || r.name || r.email || r.id), checked: picked.has(r.id), onclick: e => e.stopPropagation(), onchange: e => { e.target.checked ? picked.add(r.id) : picked.delete(r.id); picked.changed(); } }),
    paint() {
      const cur = at(), named = cur && cur !== '/none', to = v => () => { openFolder[kind] = v; fold.paint(); fold.draw?.(); }, count = test => fold.rows.filter(test).length;
      const chip = (v, label, n) => h('button.chip', { type: 'button', 'aria-pressed': String(cur === v || (v !== '' && within(cur, v))), onclick: to(v), ondragover: e => v !== '' && e.preventDefault(), ondrop: act(async e => { e.preventDefault(); const ids = e.dataTransfer.getData('text/ids'); if (!ids) return; await api('POST', `folders/${kind}/move`, { ids: ids.split(','), folder: v === '/none' ? '' : v }); toast('Moved'); await again(); }) }, label, h('small', null, n));
      const dir = x => chip(x, leaf(x), count(r => within(r.folder, x))), levels = named ? cur.split('/').map((_, i, a) => a.slice(0, i + 1).join('/')) : [];
      bar.replaceChildren(chip('', 'All', fold.rows.length), ...names.filter(x => !above(x)).map(dir), chip('/none', 'No folder', count(r => !r.folder)),
        ...levels.map(p => [p, names.filter(x => above(x) === p)]).filter(x => x[1].length).map(([p, list]) => h('div.subfolders', { role: 'group', 'aria-label': `Folders in ${leaf(p)}` }, list.map(dir))), h('span.grow'),
        btn('New folder', () => ask('New folder', '', named ? cur : '', async x => { const { name } = await api('POST', 'folders/' + kind, { name: x }); await go(name); }), '.small.quiet'),
        named && btn('Rename or move', () => ask('Rename or move folder', cur, above(cur), async to => { const { name } = await api('PUT', 'folders/' + kind, { name: cur, to }); await go(name); }), '.small.quiet'),
        named && btn('Delete folder', () => sure('Delete this folder?', `Folders inside it go too. The items are kept and move ${above(cur) ? `to ${above(cur).replaceAll('/', ' / ')}` : 'out of the folder'}.`, 'Delete folder', async () => { await api('POST', `folders/${kind}/remove`, { name: cur }); await go(above(cur)); }), '.small.quiet'), move);
      app.querySelector('.main > .crumbs')?.replaceWith(crumbs([...path.slice(0, -1), [path.at(-1)[0], to('')], ...levels.map(p => [leaf(p), to(p)])]));
      picked.changed();
    } };
  if (at() && at() !== '/none' && !names.includes(at())) openFolder[kind] = '';
  return fold;
}
/** Lets a row or card be dragged onto a folder chip, with everything else that is ticked. */
export const dragRow = (fold, r) => ({ draggable: 'true', ondragstart: e => e.dataTransfer.setData('text/ids', [...new Set([r.id, ...fold.picked])].join(',')) });

const exportBtns = path => [['CSV, plain text', 'csv'], ['Excel', 'xlsx']].map(([label, as]) => h('a.btn', { href: `/api/admin/export/${path}${path.includes('?') ? '&' : '?'}as=${as}` }, `Export ${label}`));

// ── Shell ─────────────────────────────────────────────────────
const ICON = { bell: 'M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 21h4', play: 'M3 4h18v16H3zM10 8.500v7l6-3.500z', chat: 'M3 4h18v13H10l-5 4v-4H3zM8 9h8M8 13h5', calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4', sync: 'M4 12a8 8 0 0114-5l2-2v6h-6l2-2a5 5 0 00-9 3M20 12a8 8 0 01-14 5l-2 2v-6h6l-2 2a5 5 0 009-3', home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', form: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3', inbox: 'M3 13l3-9h12l3 9v7H3zM3 13h5l2 3h4l2-3h5', users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-7 7-7s7 3 7 7M16 3a4 4 0 010 8M22 21c0-3-1.500-5.500-4-6.500', folder: 'M3 5h6l2 3h10v12H3z', card: 'M2 5h20v14H2zM2 10h20', chart: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  pen: 'M4 20l1-5L16 4l4 4L9 19z', poll: 'M4 5h16M4 12h10M4 19h6', door: 'M5 21V3h14v18M3 21h18M15 12h.1', top: 'M3 4h18v16H3zM3 9h18', foot: 'M3 4h18v16H3zM3 15h18', plug: 'M9 3v6M15 3v6M6 9h12v3a6 6 0 01-12 0zM12 18v4', page: 'M6 2h8l5 5v15H6zM14 2v5h5', image: 'M3 4h18v16H3zM3 17l5-5 4 4 3-3 6 5M15 9h.1', code: 'M8 6l-6 6 6 6M16 6l6 6-6 6', mail: 'M2 5h20v14H2zM2 6l10 8L22 6', link: 'M10 14a5 5 0 007 0l3-3a5 5 0 00-7-7l-1 1M14 10a5 5 0 00-7 0l-3 3a5 5 0 007 7l1-1', flow: 'M3 3h6v6H3zM15 15h6v6h-6zM6 9v9h9', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4v6M8 14v6', box: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10' };
function icon(name) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'icon'); p.setAttribute('d', ICON[name]); s.append(p); return s; }
const NAV = [
  ['Main menu', [['', 'Dashboard', 'home'], ['forms', 'My Forms', 'form'], ['guides', 'Visual Onboard', 'play'], ['submissions', 'Submissions', 'inbox'], ['inbox', 'Inbox', 'chat'], ['contacts', 'CRM / Contacts', 'users'], ['bookings', 'Bookings', 'calendar'], ['files', 'File Manager', 'folder'], ['payments', 'Payments', 'card'], ['analytics', 'Analytics', 'chart']]],
  ['Builder tools', [['builder', 'Form Builder', 'pen'], ['surveys', 'Survey Builder', 'poll'], ['visual', 'Visual Onboard Builder', 'play'], ['portals', 'Portal Builder', 'door'], ['headers', 'Headers', 'top'], ['footers', 'Footers', 'foot'], ['widgets', 'Widgets', 'box'], ['pages', 'Custom Pages', 'page'], ['logo', 'Logo Editor', 'image']]],
  ['Settings', [['scripts', 'Google Scripts', 'code', 1], ['email', 'Email Settings', 'mail', 1], ['integrations', 'Integrations', 'link', 1], ['sync', 'Airtable and Sheets', 'sync', 1], ['workflows', 'Workflows', 'flow', 1], ['team', 'Team', 'users', 1], ['settings', 'General Settings', 'gear', 1]]],
];
const PARENT = { submission: 'submissions', contact: 'contacts', stats: 'forms' };
const remembered = k => { try { return localStorage.getItem(k); } catch { return null; } };

/** The button that emails a link, for the sign-in and the new-password screen. */
const mailMe = (label, reset, email, err, sent) => h('button.btn.quiet', { type: 'button', onclick: async e => {
  const b = e.currentTarget; err.textContent = sent.textContent = '';
  if (!email.value.includes('@')) { err.textContent = `Type your email above, then press "${label}" again.`; return email.focus(); }
  b.disabled = true;
  try { await call('POST', '/api/login/link', { email: email.value, reset }); sent.textContent = `If ${email.value} has an account, a ${reset ? 'link to choose a new password' : 'sign-in link'} is on its way. It works for one hour. Check spam too.`; } catch (x) { err.textContent = x.message; } finally { b.disabled = false; }
} }, label);
function signIn(problem = '') {
  const pw = h('input', { type: 'password', id: 'pw', autocomplete: 'current-password', required: true }), email = h('input', { id: 'email', autocomplete: 'username' }), err = h('p.err', { role: 'alert' }, problem), sent = h('p.muted', { role: 'status' });
  document.querySelectorAll('dialog').forEach(d => d.close());
  app.replaceChildren(h('form.login', { onsubmit: async e => {
    e.preventDefault();
    try { await call('POST', '/api/login', { email: email.value, password: pw.value }); await boot(); } catch (x) { err.textContent = x.message; pw.select(); }
  } }, h('h1', null, 'Admin sign in'), h('div.q', null, h('label', { for: 'email' }, 'Email or user name'), email), h('div.q', null, h('label', { for: 'pw' }, 'Password'), pw, check('Show password', { onchange: e => { pw.type = e.target.checked ? 'text' : 'password'; } }), err), h('button.btn.primary', null, 'Sign in'),
    sent, h('button.btn.quiet', { type: 'button', onclick: () => choosePassword('', email.value) }, 'Forgot your password?'), mailMe('Email me a sign-in link', false, email, err, sent), h('p.muted', null, 'Are you a client? ', h('a', { href: page('portal') }, 'Go to the client portal'))));
  email.focus();
}
/** From a reset link, or from Forgot your password? with a recovery code instead. The link is only used up when a password is saved, so opening it twice does no harm. */
function choosePassword(token, typed = '') {
  const code = !token && h('input', { id: 'code', autocomplete: 'off', required: true }), email = h('input', { id: 'email', type: 'email', autocomplete: 'username', value: typed }), sent = h('p.muted', { role: 'status' });
  const pw = h('input', { type: 'password', id: 'pw', autocomplete: 'new-password', minlength: 12, required: true }), err = h('p.err', { role: 'alert' });
  let proved = false;
  app.replaceChildren(h('form.login', { onsubmit: async e => {
    e.preventDefault();
    try { if (!proved) await call('POST', '/api/login/token', { token: token || code.value.trim() }); proved = true; await call('POST', '/api/admin/password', { next: pw.value }); toast('Password saved. You are signed in.'); await boot(); await recoveryCode(pw.value); } catch (x) { err.textContent = x.message; }
  } }, h('h1', null, 'Choose a new password'), code && h('div.q', null, h('label', { for: 'code' }, 'Recovery code'), h('p.muted', null, 'The code you saved from My profile. No email needed.'), code), h('div.q', null, h('label', { for: 'pw' }, 'New password'), h('p.muted', null, 'At least 12 characters'), pw, check('Show password', { onchange: e => { pw.type = e.target.checked ? 'text' : 'password'; } }), err), h('button.btn.primary', null, 'Save password'),
    code && h('details', null, h('summary', null, 'No recovery code?'), h('div.q', null, h('label', { for: 'email' }, 'Your email'), email), sent, mailMe('Email me a reset link', true, email, err, sent)),
    h('button.btn.quiet', { type: 'button', onclick: () => signIn() }, 'Back to sign in')));
  (code || pw).focus();
}
/** Shown once. Only its hash is kept, so it cannot be looked up later. */
export async function recoveryCode(current) {
  const { code } = await api('POST', 'recovery', { current }), box = h('input', { readonly: true, value: code, 'aria-label': 'Recovery code', onfocus: e => e.target.select() });
  dialog('Save your recovery code', h('div.stack', null, h('p', null, 'If you forget your password, press "Forgot your password?" on the sign-in page and enter this code. It needs no email.'), box, h('p.muted', null, 'Keep it somewhere safe, like a password manager: whoever has it can get in. It is shown only now, works once, and replaces any older code.')), [btn('Copy code', () => copy(code), '.primary')]);
}
const help = () => dialog('Help', h('div.stack', null, [['Send a form to a client', 'Press Create, then Invite a client. Choose only the sections they need, and send the private link.'], ['Change a form', 'Open it in the Form Builder. Edits save on their own but clients see them only after you press Publish.'], ['Put things side by side', 'In any builder press Same line to stand something beside the one above, up to three on a line, then Left and Right to swap them. Or drag it to the left or right edge of another one. On phones they go under each other.'], ['Make a visual onboard', 'Open Visual Onboard, press New visual onboard, then Add videos or pictures. Overview shows every module and lesson as cards you can drag, rename and add to. Preview runs it exactly as a client sees it. Publish, and press Send to a client. You see which lessons each client finished.'], ['Upload questions from Excel', 'Under My Forms or Visual Onboard press From a spreadsheet, download the example, change it and upload it. To change an existing form in Excel, open it, press Export, edit the file, then press Upload a sheet.'], ['Check what clients learned', 'Open a lesson, add a choice question under the video and set its right answer. For videos you upload you can also ask that they are watched to the end.'], ['Ask for corrections', 'Open the submission, set the status to Changes requested and write what is missing. The form reopens for the client.'], ['Invite many clients at once', 'Under CRM / Contacts import a CSV or Excel file, tick the people and press Invite them. Each gets a private link.'], ['Bring back something you deleted', 'General Settings, Backup: choose a day and press Bring back what is gone. Nothing you have now is changed.'], ['Get paid', 'Add your Stripe, PayPal, Zelle or bank details under Payments, then set an amount on the form under Finish.'], ['Send email', 'Set up Email Settings (SMTP) or Google Scripts. Without one of them you copy links and send them yourself.'], ['Talk to clients', 'Everything clients write lands in the Inbox. Press Forwarding there to get it by email too.'], ['Add video, banners or web pages', 'In the Form Builder use Content on the left, or Add content page. Portals and Custom Pages have the same blocks.']].map(([t, d]) => h('div', null, h('strong', null, t), h('p', null, d))), h('p.muted', null, 'In the builder: Ctrl+Z undoes, Ctrl+Shift+Z redoes, Ctrl+D duplicates the selected question, Alt with an arrow key moves it, also left and right.')));

let heard = null; // the newest thing you were told about, so nothing is announced twice
/** Keeps the counts right while the page is open and says what just came in. */
async function ring() {
  const { unread, inbox: waiting, events } = await api('GET', 'bell'), count = (el, n) => { el?.querySelector('b')?.remove(); if (n) el?.append(h('b', { 'aria-label': `${n} new` }, n > 99 ? '99+' : n)); };
  count(document.querySelector('.bar .bell'), unread); count(document.querySelector('.rail a[href="#/inbox"]'), waiting); document.title = (waiting ? `(${waiting}) ` : '') + document.title.replace(/^\(\d+\) /, '');
  const [last] = events; if (last && heard !== null && last.id > heard) { const text = last.text.slice(0, 160), to = last.kind === 'client' ? '#/inbox/' + last.contact_id : last.response_id ? '#/submission/' + last.response_id : '#/contact/' + last.contact_id; toast(`${who(last)}: ${text}`); nudge(who(last), text, () => { location.hash = to; }); }
  heard = last?.id ?? 0;
}
setInterval(() => { if (document.querySelector('.bar .bell') && (!document.hidden || alertsOn())) ring().catch(() => {}); }, 30000); // not on the sign-in page
async function bell(button) {
  const { events } = await api('GET', 'bell');
  const d = dialog('Notifications', feed(events, true), [alertsButton()].filter(Boolean));
  d.addEventListener('click', e => e.target.closest('a') && d.close());
  await api('POST', 'bell'); button.querySelector('b')?.remove();
}
function searchBox() {
  const out = h('div.found', { hidden: true }), input = h('input', { type: 'search', placeholder: 'Search clients, forms and answers', 'aria-label': 'Search everything' }); let run = 0, timer;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(act(async () => {
    const mine = ++run, rows = input.value.trim().length > 1 ? await api('GET', 'search?q=' + encodeURIComponent(input.value)) : null;
    if (mine !== run) return;
    out.hidden = !rows; out.replaceChildren(...(rows ?? []).map(r => h('a', { href: r.href }, h('small', null, r.kind), r.title, r.sub && h('span', null, r.sub))), rows && !rows.length ? h('p.muted', null, 'Nothing found.') : '');
  }), 250); });
  return h('div.search', { role: 'search', onkeydown: e => { if (e.key === 'Escape') out.hidden = true; }, onfocusout: e => { if (!e.currentTarget.contains(e.relatedTarget)) setTimeout(() => { out.hidden = true; }, 150); } }, input, out);
}
/** head: the title, or { title, trail: folders and parents above it, name: its short name in the trail, list: the menu item it belongs to } */
export function show(head, actions, ...body) {
  const { title, trail = [], name = title, list } = head.title ? head : { title: head }, [page, id] = location.hash.slice(2).split('/'), here = list ?? PARENT[page] ?? page, groups = NAV.map(([name, items]) => [name, items.filter(x => !x[3] || isAdmin())]).filter(x => x[1].length), entry = groups.flatMap(g => g[1].map(x => [g[0], ...x])).find(x => x[1] === here);
  const me = settings.me, bellBtn = h('button.btn.quiet.bell', { type: 'button', onclick: act(e => bell(bellBtn)) }, icon('bell'), h('span', null, 'Notifications'));
  document.title = `${title} | ${settings.agency || 'Onboarding'}`; path = [['Home', '#/'], entry && [entry[0]], entry && id && [entry[2], '#/' + here], ...trail, [name]].filter(Boolean);
  // On a phone .small means the menu is open, so start closed there and close it after a tap
  const phone = matchMedia('(max-width: 820px)').matches, frame = h(remembered('rail') === 'small' && !phone ? 'div.frame.small' : 'div.frame', { onclick: e => { if (matchMedia('(max-width: 820px)').matches && e.target.closest('.rail a')) frame.classList.remove('small'); } },
    h('header.bar', null, h('button.btn.quiet', { type: 'button', 'aria-label': 'Show or hide the menu', onclick: () => { const s = frame.classList.toggle('small'); try { localStorage.setItem('rail', s ? 'small' : ''); } catch { /* private mode */ } } }, '☰'),
      h('a.brand', { href: '#/' }, safeUrl(settings.logo) ? h('img', { src: safeUrl(settings.logo), alt: settings.agency || 'Home' }) : settings.agency || 'Onboarding'), h('a.editlogo', { href: '#/logo' }, 'Edit logo'), searchBox(),
      h('button.btn.quiet', { type: 'button', onclick: help }, 'Help'), bellBtn, btn('Create', () => createNew(), '.primary'),
      h('details.user', null, h('summary', { 'aria-label': 'Your account' }, h('span.avatar', null, (me.name || me.email).slice(0, 2).toUpperCase())), h('div', null, h('p', null, h('strong', null, me.name || me.email), h('small', null, me.role === 'admin' ? 'Admin' : 'Team member')), h('a', { href: '#/profile' }, 'My profile'), isAdmin() && h('a', { href: '#/settings' }, 'Settings'), h('button', { type: 'button', onclick: act(async () => { await call('POST', '/api/logout'); signIn(); }) }, 'Sign out')))),
    h('nav.rail', { 'aria-label': 'Admin' }, groups.map(([name, items]) => [h('h2', null, name), items.map(([id, label, i]) => h('a', { href: '#/' + id, title: label, 'aria-current': id === here ? 'page' : null }, icon(i), h('span', null, label)))])),
    h('main.main', null, here !== '' && crumbs(path), h('div.head', null, h('h1', { tabindex: -1 }, title), h('div.row', null, actions)), body));
  app.replaceChildren(frame); ring().catch(() => {});
  app.querySelector('h1').focus({ preventScroll: true });
}

// ── Create new ────────────────────────────────────────────────
const q = (type, name, label, x) => ({ type, name, label, ...x });
export const blank = (title = 'Untitled form', questions = []) => ({ title, description: '', sections: [{ id: 's1', title: 'Section one', description: '', questions }], design: { brand: settings.agency || 'YOUR BRAND', logo: settings.logo || '', primary: settings.primary || '#dc2626', background: '#f4f4f2', font: settings.font || 'Inter', width: 760, progress: 'bar', headerLinks: [], footer: '', footerLinks: [] }, finish: { title: 'Thank you', message: 'We will review your answers and reply on this page.', payLabel: '', payUrl: '', payInfo: '' } });
const TEMPLATES = {
  'Every question type': ['An example of each question, block and rule to copy from', () => ({ example: true, kind: 'form' })],
  'Client onboarding': ['The full 23-section questionnaire', () => ({ onboarding: true })],
  'Contact form': ['Name, email, message and source', () => ({ def: { ...blank('Contact form', [q('text', 'subject', 'What is this about?'), q('textarea', 'message', 'Message', { required: true }), q('select', 'source', 'How did you hear about us?', { options: ['Google Search', 'Social Media', 'Referral', 'Other'] })]), description: 'We would love to hear from you.' } })],
  'Booking request': ['Date, time, length and details', () => ({ def: blank('Booking request', [q('select', 'service', 'What would you like to book?', { required: true, options: ['Studio session', 'Consultation', 'Other'] }), q('date', 'booking_date', 'Preferred date', { required: true }), q('time', 'booking_time', 'Preferred time'), q('number', 'people', 'How many people?', { min: 1 }), q('textarea', 'details', 'Anything we should prepare?')]) })],
  'Satisfaction survey': ['Two steps that branch on the score', () => { const d = blank('How did we do?', [q('rating', 'score', 'How satisfied are you?', { required: true, max: 5 }), q('radio', 'again', 'Would you work with us again?', { required: true, options: ['Yes', 'Maybe', 'No'] })]); d.sections.push({ id: 's2', title: 'What went well', description: '', showIf: { name: 'again', equals: 'Yes' }, questions: [q('textarea', 'well', 'What should we keep doing?')] }, { id: 's3', title: 'What we can fix', description: '', showIf: { name: 'again', equals: 'No' }, questions: [q('textarea', 'fix', 'What went wrong?', { required: true })] }); return { def: d, kind: 'survey' }; }],
};
const slot = (id, module, title, description, type = 'video') => ({ id, module, title, description, questions: [q(type, 'c_' + id, '', type === 'note' ? { text: 'Write this lesson here.' } : { url: '' })] });
const guide = (title, sections, extra) => { const d = blank(title); return { kind: 'guide', def: { ...d, course: { host: settings.agency || '' }, ...extra, sections, design: { ...d.design, look: 'course', primary: '#00d26a', background: '#0a0c0b', font: 'Rajdhani', width: 1000 }, finish: { ...d.finish, title: 'You finished your visual onboarding', message: 'Come back any time, everything stays open to watch again.' } } }; };
const GUIDES = {
  'Visual onboard with questions': ['Four example lessons: videos, questions with right answers, a file and a picture', () => ({ example: true, kind: 'guide' })],
  'Blank visual onboard': ['One module with one empty lesson', () => guide('Untitled visual onboard', [slot('s1', 'Module 1', 'First lesson', '')])],
  'Visual onboard outline': ['3 modules and 7 lessons to fill in', () => guide('Client visual onboarding', [slot('s1', 'Welcome', 'Meet the team', ''), slot('s2', 'Welcome', 'What happens in the first month', ''), slot('s3', 'How we work', 'How to reach us', '', 'note'), slot('s4', 'How we work', 'Giving feedback and approvals', ''), slot('s5', 'How we work', 'Sharing files with us', '', 'image'), slot('s6', 'Get set up', 'Giving us access to your accounts', ''), slot('s7', 'Get set up', 'Your first call', '')], { description: 'Everything you need to start working with us.' })],
};
function createNew(only) {
  const make = async body => { const { id } = await api('POST', 'forms', body); d.close(); location.hash = '#/form/' + id; };
  const card = (title, text, fn) => h('button.choicecard', { type: 'button', onclick: act(fn) }, h('strong', null, title), h('span', null, text));
  const guides = Object.entries(GUIDES).map(([name, [text, body]]) => card(name, text, () => make(body())));
  const d = dialog('Create new', only === 'guide' ? h('div.cards3', null, guides) : h('div.stack', null,
    h('div.cards3', null, only !== 'survey' && card('Blank form', 'Start with an empty page', () => make({ def: blank() })), card('Blank survey', 'Steps that branch on the answers', () => make({ def: blank('Untitled survey'), kind: 'survey' })), !only && card('Client portal', 'A sign-in area for clients', () => { d.close(); location.hash = '#/portals/new'; }), !only && card('Invite a client', 'Send a form, survey or visual onboard by private link', () => { d.close(); invite(); }), !only && card('Custom page', 'Start from a template, then add banners, video, text or forms', () => { d.close(); location.hash = '#/pages/new'; })),
    !only && h('h3', null, 'Visual onboard'), !only && h('div.cards3', null, guides),
    h('h3', null, 'Start from a template'), h('div.cards3', null, Object.entries(TEMPLATES).map(([name, [text, body]]) => card(name, text, () => make(body()))))));
}

// ── Dashboard and analytics ───────────────────────────────────
const change = (now, before, better = 1) => { if (!before) return h('small', null, now ? 'New in this period' : 'No change yet'); const p = Math.round((now - before) / before * 100); return h(`small${p * better > 0 ? '.up' : p ? '.down' : ''}`, null, p ? `${p > 0 ? 'Up' : 'Down'} ${Math.abs(p)}% on the period before` : 'Same as the period before'); };
const stat = (label, value, note, href) => h(href ? 'a' : 'div', { href }, h('span', null, label), h('b', null, value), note);
const minutes = m => m == null ? 'None yet' : m < 1 ? 'Under 1 min' : m < 90 ? `${Math.round(m)} min` : m < 2880 ? `${(m / 60).toFixed(1)} hours` : `${Math.round(m / 1440)} days`;

async function dashboard() {
  const d = await api('GET', 'dashboard'), n = s => d.counts[s] ?? 0;
  const line = r => h('tr', null, h('td', null, h('a', { href: '#/submission/' + r.id }, who(r)), h('small', null, r.form)), h('td', null, tag(r.status)), h('td', null, when(r.submitted && r.status === 'submitted' ? r.submitted : r.updated)));
  const todo = isAdmin() ? [[!settings.agency, 'Enter your company name', 'settings'], [!settings.me.email.includes('@'), 'Add your email, so you can sign in with it', 'profile'], [!settings.mailReady, 'Connect your Gmail, so invitations and alerts go out by email', 'scripts'], [!settings.notifyEmail && !settings.inboxEmail, 'Choose where alerts and messages are sent', 'email'], [!d.published, 'Publish a form', 'forms'], [!d.submissions, 'Invite your first client', 'contacts']].filter(x => x[0]) : [];
  show('Dashboard', null,
    todo.length > 0 && h('section.panel', { style: 'margin-bottom:18px' }, h('h2', null, 'Before you send your first form'), h('ul.statuses', null, todo.map(([, text, to]) => h('li', null, h('a', { href: '#/' + to }, text))))),
    h('div.figures', null, stat('Forms', d.forms, h('small', null, 'Not archived'), '#/forms'), stat('Submissions', d.submissions, change(d.now.submitted, d.before.submitted), '#/submissions'), stat('Unread messages', d.inbox, h('small', null, 'In the inbox'), '#/inbox'), stat('Contacts', d.contacts, change(d.now.contacts, d.before.contacts), '#/contacts'), stat('Revenue, 30 days', d.now.revenue, h('small', null, `${d.before.revenue} the 30 days before`), '#/payments'), stat('Files stored', size(d.storage), settings.quotaMb > 0 && h('small', null, `of ${size(settings.quotaMb * 1048576)}`), '#/files')),
    h('section.panel', null, h('h2', null, 'Quick actions'), h('div.row', null, btn('Invite a client', () => invite(), '.primary'), btn('Create a form', () => createNew('form')), h('a.btn', { href: '#/submissions' }, 'View submissions'), btn('Add a contact', () => editContact(undefined, id => { location.hash = '#/contact/' + id; })), h('a.btn', { href: '#/files' }, 'Manage files'), h('a.btn', { href: '#/pages/new' }, 'New page'))),
    h('div.cols', null, h('div', null,
      h('section.panel', null, h('h2', null, 'Submissions, last 30 days'), timeline(d.series, 'Submissions')),
      h('section.panel', null, h('h2', null, 'Waiting for your review'), d.waiting.length ? table(['Client', 'Status', 'Submitted'], d.waiting.map(line)) : h('p.muted', null, 'Nothing is waiting on you.')),
      h('section.panel', null, h('h2', null, 'Quiet for more than 7 days'), d.stale.length ? table(['Client', 'Status', 'Last activity'], d.stale.map(line)) : h('p.muted', null, 'No client has stalled.'))),
    h('div', null, d.bookings?.length > 0 && h('section.panel', null, h('h2', null, 'Coming up'), h('ul.feed', null, d.bookings.map(b => h('li', null, h('small', null, `${bookingWhen(b.starts)}, ${BOOKED[b.status]}`, theirs(b) && `. ${theirs(b)}`), h('a', { href: '#/bookings' }, `${b.title}: ${who(b)}`))))), h('section.panel', null, h('h2', null, 'Where clients are'), h('ul.statuses', null, Object.entries(STATUS).map(([k, v]) => h('li', null, h('a', { href: '#/submissions/' + k }, v), h('b', null, n(k)))))), h('section.panel', null, h('h2', null, 'Recent activity'), feed(d.events, true)))));
}
async function analytics() {
  const forms = await api('GET', 'forms'), out = h('div'), days = h('select', { onchange: () => load() }, options({ 7: 'Last 7 days', 30: 'Last 30 days', 90: 'Last 90 days', 365: 'Last 12 months' })), form = h('select', { onchange: () => load() }, h('option', { value: '' }, 'All forms'), forms.map(x => h('option', { value: x.id }, x.title)));
  days.value = '30';
  const load = act(async () => {
    const a = await api('GET', `analytics?days=${days.value}&form=${form.value}`), rate = x => x.started ? Math.round(x.finished / x.started * 100) : 0;
    out.replaceChildren(h('div.figures', null, stat('Views', a.now.views, change(a.now.views, a.before.views)), stat('Started', a.now.started, change(a.now.started, a.before.started)), stat('Submitted', a.now.submitted, change(a.now.submitted, a.before.submitted)), stat('Completion rate', percent(a.now.finished, a.now.started), change(rate(a.now), rate(a.before))), stat('Average time to submit', minutes(a.now.minutes), change(a.now.minutes, a.before.minutes, -1)), stat('Revenue', a.now.revenue, h('small', null, `${a.before.revenue} the period before`))),
      h('section.panel', null, h('h2', null, 'Submissions per day'), timeline(a.series, 'Submissions')),
      h('section.panel', null, h('h2', null, 'By form'), grid([['Form', r => h('a', { href: '#/stats/' + r.id }, r.title), r => r.title], ['#Views', r => r.views, r => r.views], ['#Started', r => r.started, r => r.started], ['#Submitted', r => r.submitted, r => r.submitted]], a.forms, h('p.muted', null, 'No forms yet.'))));
  });
  show('Analytics', null, h('div.filters', null, h('label', null, 'Form', form), h('label', null, 'Period', days)), out);
  await load();
}

// ── Invitations ───────────────────────────────────────────────
async function invite(contactId, formId) {
  const [contacts, forms] = await Promise.all([api('GET', 'contacts'), api('GET', 'forms')]);
  const ready = forms.filter(x => x.version && !x.archived);
  if (!ready.length) return toast('Publish a form first.', true);
  const contact = h('select', { name: 'contact', value: contactId ?? '', onchange: () => { fresh.hidden = !!contact.value; } }, h('option', { value: '' }, 'New contact'), contacts.filter(c => c.email.includes('@')).map(c => h('option', { value: c.id }, `${who(c)} (${c.email})`)));
  const kinds = Object.keys(TYPES).filter(k => ready.some(x => x.kind === k)), type = h('select', { value: ready.find(x => x.id === formId)?.kind ?? kinds[0], onchange: act(() => { fill(); return sectionsOf(); }) }, kinds.map(k => h('option', { value: k }, TYPES[k])));
  const form = h('select', { name: 'form', onchange: act(sectionsOf) }), fill = () => form.replaceChildren(...ready.filter(x => x.kind === type.value).map(x => h('option', { value: x.id }, x.title)));
  fill(); if (formId) form.value = formId;
  const what = h('legend', { style: 'font-weight:600;margin-bottom:6px' }), why = h('p.muted', { style: 'margin-bottom:10px' });
  const fresh = h('div.stack', { hidden: !!contactId }, h('div.grid2', null, f('Name', h('input', { name: 'name' })), f('Company', h('input', { name: 'company' }))), f('Email', h('input', { name: 'email', type: 'email' })));
  const list = h('div.stack'), boxes = () => [...list.querySelectorAll('input')];
  async function sectionsOf() {
    const { live } = await api('GET', 'forms/' + form.value);
    const course = type.value === 'guide';
    what.textContent = course ? 'Lessons to send' : 'Sections to send'; why.textContent = course ? 'Untick what this client does not need.' : 'Send only what this client needs. Shorter forms get finished.';
    list.replaceChildren(...course ? modules(live.sections).map(m => h('div.stack', null, m.name && h('strong', null, m.name), m.items.map(s => check(`${s.i + 1}. ${s.title}`, { value: s.id, checked: true })))) : live.sections.map((s, i) => check(`${letter(i)}. ${s.title}`, { value: s.id, checked: true })));
  }
  await sectionsOf();
  const box = h('form.stack', { id: 'invite', onsubmit: act(async () => {
    const v = Object.fromEntries(new FormData(box));
    const id = Number(v.contact) || (await api('POST', 'contacts', { name: v.name, email: v.email, company: v.company, source: 'sent' })).id;
    const r = await api('POST', 'responses', { contact_id: id, form_id: Number(v.form), sections: boxes().filter(b => b.checked).map(b => b.value) });
    const c = contacts.find(x => x.id === id) ?? v;
    d.close(); await route(); shareLink(r, c, ready.find(x => x.id === Number(v.form) && x.kind === 'guide')?.title);
  }) }, f('Client', contact), fresh, h('div.grid2', null, f('What to send', type), f('Which one', form)),
  h('fieldset', null, what, why,
    h('div.row', { style: 'margin-bottom:10px' }, btn('Select all', () => boxes().forEach(b => { b.checked = true; }), '.small'), btn('Clear all', () => boxes().forEach(b => { b.checked = false; }), '.small')), list));
  const d = dialog('Invite a client', box, [h('button.btn.primary', { form: 'invite' }, 'Create private link')]);
}
/** The same form to everyone who is ticked. */
async function inviteMany(ids) {
  const ready = (await api('GET', 'forms')).filter(x => x.version && !x.archived); if (!ready.length) return toast('Publish a form first.', true);
  const form = h('select', null, ready.map(x => h('option', { value: x.id }, `${x.title} (${TYPES[x.kind].toLowerCase()})`))), mail = check('Email the invitations now', { checked: true });
  const d = dialog(`Invite ${ids.length} ${ids.length === 1 ? 'contact' : 'contacts'}`, h('div.stack', null, f('What to send', form), settings.mailReady ? [mail, h('p.muted', null, 'They leave 20 a minute. A free Gmail account sends about 100 emails a day; the rest is tried again until the next day.')] : h('p.muted', null, 'Email is not connected yet, so you get a list of private links to send yourself.'), h('p.muted', null, 'Everyone gets the whole form and their own link. Whoever still has it open keeps the link they have.')),
    [btn('Create the invitations', async () => {
      const made = [], email = settings.mailReady && mail.querySelector('input').checked; let open = 0;
      try { for (let i = 0; i < ids.length; i += 100) { const x = await api('POST', 'responses/invite', { form_id: Number(form.value), contact_ids: ids.slice(i, i + 100), email }); made.push(...x.made); open += x.open; if (ids.length > 100) toast(`${Math.min(i + 100, ids.length)} of ${ids.length}`); } }
      catch (e) { if (!made.length) throw e; toast(`Stopped after ${made.length}: ${e.message} Press Invite them again for the rest; nobody gets it twice.`, true); }
      d.close(); await contacts();
      const list = made.map(x => `${x.email}\t${publicUrl('/r/' + x.token)}`).join('\n');
      const out = dialog(`${made.length} invited`, h('div.stack', null, open > 0 && h('p', null, `${open} already had it open and kept their link.`), made.length > 0 && f('Email and private link', h('textarea.code', { rows: 8, readonly: true, value: list, onfocus: e => e.target.select() }), 'Paste it into a spreadsheet: it falls into two columns.')), [made.length > 0 && btn('Copy the list', () => copy(list)), btn('Done', () => out.close(), '.primary')].filter(Boolean));
    }, '.primary')]);
}
const localOnly = url => /\/\/(localhost|127\.)/.test(url) && h('p', { style: 'color:var(--bad)' }, 'This link only works on this computer until the app is hosted online.');
/** guide: its title, when that is what the link opens. */
function shareLink({ id, token }, c, guide) {
  const url = publicUrl('/r/' + token), name = c.name?.split(' ')[0] || 'there';
  const [subject, body] = settings.templates[guide ? 'guide' : 'invite'].map(t => t.replaceAll('{{title}}', guide).replaceAll('{{name}}', name).replaceAll('{{link}}', url).replaceAll('{{agency}}', settings.agency));
  const from = fromPick(c.box);
  const d = dialog('Private link ready', h('div.stack', null, h('p', null, 'Anyone with this link can open it, so send it only to the client.'), f('Link', h('input', { value: url, readonly: true, onfocus: e => e.target.select() })), localOnly(url), settings.mailReady && from.many && f('Send from', from, 'Later emails to this client use the same address.')),
    [btn('Copy link', () => copy(url)), settings.smsReady && c.phone && btn('Text the link', async () => { await api('POST', `responses/${id}/text`, { kind: 'invite' }); toast(`Texted to ${c.phone}`); await route(); }), settings.mailReady ? btn('Email the invitation', async () => { await api('POST', `responses/${id}/email`, { kind: 'invite', from: from.value }); d.close(); toast(`Invitation sent to ${c.email}`); await route(); }, '.primary') : h('a.btn.primary', { href: `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` }, 'Write the email')].filter(Boolean));
}

// ── Submissions ───────────────────────────────────────────────
async function submissions(status = '') {
  const forms = await api('GET', 'forms'), out = h('div'), picked = new Set(), bulk = h('div.row.bulk', { hidden: true }), move = h('select', { 'aria-label': 'New status' }, h('option', { value: '' }, 'Set status to'), options(STATUS).filter(o => o.value !== 'changes'));
  picked.changed = () => { bulk.hidden = !picked.size; bulk.firstChild.textContent = `${picked.size} selected`; };
  bulk.append(h('strong', null), move, btn('Apply', async () => { await api('POST', 'responses/bulk', { ids: [...picked], status: move.value }); toast('Status updated'); picked.clear(); picked.changed(); await load(); }, '.small'),
    settings.mailReady && btn('Email a reminder', () => sure('Email a reminder?', `Everyone among the ${picked.size} selected who has not finished gets the reminder email with their link. Submitted ones are skipped.`, 'Send reminders', async () => { const r = await api('POST', 'responses/bulk', { ids: [...picked], action: 'remind' }); toast(`${r.n} on ${r.n === 1 ? 'its' : 'their'} way${r.kept ? `, ${r.kept} skipped` : ''}`); picked.clear(); picked.changed(); await load(); }), '.small'),
    btn('Delete', () => sure('Delete these submissions?', `${picked.size} submissions with their answers and files will be deleted for good. Any with a payment are kept.`, 'Delete for good', async () => { const r = await api('POST', 'responses/bulk', { ids: [...picked], action: 'delete' }); toast(`${r.n} deleted${r.kept ? `, ${r.kept} kept because of payments` : ''}`); picked.clear(); picked.changed(); await load(); }), '.small.danger'));
  const el = { q: h('input', { type: 'search', placeholder: 'Name, email, company or any answer' }), status: h('select', null, h('option', { value: '' }, 'Any status'), options(STATUS)), kind: h('select', null, options({ '': 'Any type', ...TYPES })), form: h('select', null, h('option', { value: '' }, 'Any form'), forms.map(x => h('option', { value: x.id }, x.title))), paid: h('select', null, options({ '': 'Any payment', yes: 'Paid', no: 'Payment due' })), from: h('input', { type: 'date' }), to: h('input', { type: 'date' }) };
  el.status.value = status;
  const fold = await folders('responses', () => submissions(), picked);
  let run = 0, timer, rows = [];
  const paint = () => out.replaceChildren(grid([['Client', r => [h('a', { href: '#/submission/' + r.id, ...dragRow(fold, r) }, who(r)), h('small', null, r.email)], who], ['Form', r => [r.form, r.kind !== 'form' && h('small', null, TYPES[r.kind])], r => r.form], ['Folder', r => r.folder, r => r.folder], ['Status', r => [tag(r.status), r.paid ? h('span.tag.live', null, 'Paid') : null], r => r.status], ['#Sections done', r => `${r.done} of ${r.total}`, r => r.done / r.total], ['Submitted', r => when(r.submitted), r => r.submitted], ['Last activity', r => when(r.updated), r => r.updated], ['', r => h('div.row', null, named(btn('Copy link', () => copy(publicUrl('/r/' + r.token)), '.small'), `${who(r)}, ${r.form}`), h('a.btn.small', { href: `/api/admin/responses/${r.id}/pdf` }, 'PDF'))]], fold.only(rows),
      empty(Object.values(el).some(i => i.value) ? 'Nothing matches these filters.' : 'No submissions yet. Invite your first client to get started.'), picked));
  fold.draw = paint;
  const load = act(async () => {
    const mine = ++run, found = await api('GET', 'responses?' + new URLSearchParams(Object.entries(el).map(([k, i]) => [k, i.value]).filter(x => x[1])));
    if (mine !== run) return; // a newer search already answered
    rows = fold.rows = found; fold.paint(); paint();
  });
  for (const i of Object.values(el)) i.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(load, 250); });
  const save = as => btn(`Export ${as === 'xlsx' ? 'Excel' : 'CSV, plain text'}`, () => { const id = el.form.value || (forms.length === 1 && forms[0].id); if (!id) throw new Error('Choose a form to export first.'); download(`/api/admin/export/responses?form=${id}&as=${as}`); });
  show('Submissions', [save('csv'), save('xlsx'), btn('Invite a client', () => invite(), '.primary')],
    h('div.filters', null, h('label', null, 'Search', el.q), h('label', null, 'Status', el.status), h('label', null, 'Type', el.kind), h('label', null, 'Form', el.form), h('label', null, 'Payment', el.paid), h('label', null, 'From', el.from), h('label', null, 'To', el.to)), fold.bar, bulk, out);
  await load();
}
const mailRows = mails => mails.length ? h('ul.feed', null, mails.map(m => h(['sent', 'waiting'].includes(m.status) ? 'li' : 'li.alert', null, h('small', null, `${{ sent: 'Sent', sending: 'Sending', waiting: 'Waits until email is set up', retrying: 'Will be tried again', failed: 'Failed' }[m.status]}, ${when(m.created)}`), m.subject, m.recipient && ` to ${m.recipient}`, m.error && h('small', null, m.error)))) : h('p.muted', null, 'No emails yet.');

async function submission(id) {
  const r = await api('GET', 'responses/' + id), c = r.contact, again = () => submission(id);
  const status = h('select', { value: r.status }, options(STATUS)), msg = h('textarea', { rows: 3, placeholder: 'The client sees this on their page' }), notes = h('textarea', { rows: 4, value: r.notes });
  const mailIt = () => {
    const to = h('input', { type: 'email', required: true, name: 'to' }), text = h('textarea', { rows: 4, name: 'text' });
    const form = h('form.stack', { id: 'mailit', onsubmit: act(async () => { await api('POST', `responses/${id}/send`, { to: to.value, text: text.value }); d.close(); toast('Sent'); await again(); }) }, f('Send to', to), f('Message', text, 'The answers are attached as a PDF.'));
    const d = dialog('Email these answers', form, [h('button.btn.primary', { form: 'mailit' }, 'Send')]);
  };
  show({ title: who(c), trail: [...inFolder('responses', 'submissions', r.folder), [r.def.title]] }, [!watchOnly(r.def) && h('a.btn', { href: `/api/admin/responses/${id}/pdf` }, 'Download PDF'), !watchOnly(r.def) && btn('Email answers', mailIt), btn('Print', () => print()), btn('Invitation', () => shareLink(r, c, watchOnly(r.def) && r.def.title)), !watchOnly(r.def) && h('a.btn', { href: `/r/${r.token}#edit`, target: '_blank' }, 'Edit answers'), h('a.btn', { href: '/r/' + r.token, target: '_blank' }, 'Open client view')],
    h('div.cols', null, h('div.onlyanswered', null, !watchOnly(r.def) && h('label.check.noprint', { style: 'margin-bottom:14px' }, h('input', { type: 'checkbox', onchange: e => e.target.closest('div').classList.toggle('onlyanswered', !e.target.checked) }), 'Show unanswered questions'),
      watchOnly(r.def) && lessonsPanel(r.def.sections.map(lessonOf), { done: r.done, open: () => {}, cover: coverOf(r.def.course, r.def.sections.map(lessonOf)) }),
      answers(r.def, r.data, r.files, c).map(s => h('section.panel.answers', null, h('h2', null, s.title), h('p.muted', null, `${s.rows.filter(x => x.answer).length} of ${s.rows.length} answered`),
        h('dl', null, s.rows.map((x, i) => [x.group && x.group !== s.rows[i - 1]?.group && h('h3.groupname', null, x.group), h(x.answer ? 'div' : 'div.unanswered', null, h('dt', null, x.label), x.answer ? h('dd', null, x.q.type === 'file' ? r.files.filter(y => r.data[x.name].includes(y.id)).map(y => h('div', null, h('a', { href: fileUrl(y.id, r.token), target: '_blank', rel: 'noopener' }, y.name), ` ${size(y.size)}`)) : x.answer) : h('dd.none', null, 'No answer'))]))))),
    h('div', null,
      h('section.panel.stack', null, h('div.row', null, tag(r.status), h('span.muted', null, `${r.done.length} of ${r.def.sections.length} ${watchOnly(r.def) ? 'lessons' : 'sections'} done`)), h('p', null, h('a', { href: '#/contact/' + c.id }, c.name || c.email), h('br'), c.email.includes('@') && h('a', { href: 'mailto:' + c.email }, c.email)), h('p', null, h('a', { href: '#/inbox/' + c.id }, 'Open the conversation')), h('p.muted', null, r.submitted ? `Submitted ${when(r.submitted)}` : `Started ${when(r.created)}`, r.submitted && r.opened && `, ${minutes((new Date(r.submitted) - new Date(r.opened)) / 60000)} after opening`), r.zone && r.zone !== dates.zone && h('p.muted', null, `Times in their answers are their own: ${zoneName(r.zone)}`),
        f('Status', status, 'Changes requested reopens the form for the client.'), f('Message to the client', msg),
        h('div.row', null, btn('Update status', async () => { await api('PATCH', 'responses/' + id, { status: status.value, message: msg.value }); toast('Status updated'); await again(); }, '.primary'), btn('Send message only', async () => { await api('POST', `responses/${id}/message`, { text: msg.value }); toast(settings.mailReady ? 'Message posted and emailed' : 'Posted to their page. Email is not set up, so let them know.'); await again(); }))),
      h('section.panel', null, h('div.row', { style: 'margin-bottom:12px' }, h('h2', { style: 'margin:0;font-size:inherit' }, 'Attached files'), h('span.grow'), btn('Attach files', () => shareFiles(c, [{ id: r.id, form: r.def.title }], r.id, again), '.small')), r.shared.length ? fileLibrary(r.shared, fromWho, takeBack(again)) : h('p.muted', null, 'Files you attach here show on their form and in their dashboard.')),
      (r.due || r.def.finish.payLabel) && h('section.panel.stack', null, h('h2', null, 'Payment'), h('p', null, r.due ? `${r.due.label}: ${r.due.text}` : r.def.finish.payLabel, ' ', h(r.paid ? 'span.tag.live' : 'span.tag', null, r.paid ? 'Paid' : 'Not paid')), r.payments.map(p => h('p.muted', null, `${p.text}, ${p.label}, ${p.status}, ${when(p.updated)}`)),
        h('div', null, btn(r.paid ? 'Mark as not paid' : 'Mark as paid', () => sure(r.paid ? 'Mark as not paid?' : 'Mark as paid?', r.paid ? 'The client will see the amount as due again.' : 'Do this only when the money has arrived. The client gets a receipt if email is set up.', r.paid ? 'Mark as not paid' : 'Mark as paid', async () => { await api('PATCH', 'responses/' + id, { paid: !r.paid }); toast('Payment updated'); await again(); })))),
      h('section.panel.stack', null, h('h2', null, 'Private notes'), h('label', null, h('span.vh', null, 'Private notes'), notes), h('div', null, btn('Save notes', async () => { await api('PATCH', 'responses/' + id, { notes: notes.value }); toast('Notes saved'); }))),
      h('section.panel', null, h('h2', null, 'Activity'), feed(r.events)), h('section.panel', null, h('h2', null, 'Emails'), mailRows(r.mails)),
      h('section.panel.stack', null, h('h2', null, 'More'), settings.mailReady && ['invited', 'draft', 'changes'].includes(r.status) && btn('Email the client a reminder', async () => { await api('POST', `responses/${id}/email`, { kind: 'reminder' }); toast('Reminder sent'); await again(); }),
        settings.smsReady && c.phone && ['invited', 'draft', 'changes'].includes(r.status) && btn('Text the client a reminder', async () => { try { await api('POST', `responses/${id}/text`, { kind: 'reminder' }); toast('Text sent'); } finally { await again(); } }),
        btn('Replace the private link', () => sure('Replace the private link?', 'The current link stops working at once. You will need to send the client the new one.', 'Replace link', async () => { const { token } = await api('POST', `responses/${id}/rotate`); await again(); shareLink({ id, token }, c); })),
        btn('Delete this submission', () => sure('Delete this submission?', `All answers and files from ${who(c)} for this form will be deleted for good.`, 'Delete for good', async () => { await api('DELETE', 'responses/' + id); location.hash = '#/submissions'; }), '.danger')))));
}

/** Sends files to one client: into their dashboard or onto one of their forms. With a message they also hear about it. */
function shareFiles(c, responses, response, done) {
  const input = h('input', { type: 'file', multiple: true, required: true }), where = h('select', { value: response ?? '' }, h('option', { value: '' }, 'Their dashboard, under Files'), responses.map(r => h('option', { value: r.id }, r.form))), text = h('textarea', { rows: 3, maxlength: 5000, placeholder: 'Optional' });
  const form = h('form.stack', { id: 'share', onsubmit: act(async () => {
    const ids = [], about = where.value; for (const x of input.files) ids.push((await api('POST', `contacts/${c.id}/files${about ? '?response=' + about : ''}`, null, x)).id);
    if (text.value.trim()) await api('POST', 'inbox/' + c.id, { text: text.value, files: ids, response: about || undefined });
    d.close(); toast(`${ids.length} shared`); await done();
  }) }, f('Files', input), f('Where the client finds them', where), f('Message', text, settings.mailReady ? 'With a message they get an email and see it in the conversation. Without one the files are just added.' : 'It shows in their conversation. Email is not connected.'));
  const d = dialog('Share files with ' + who(c), form, [h('button.btn.primary', { form: 'share' }, 'Share')]);
}
const fromWho = x => [x.who === 'agency' ? 'Shared by you' : x.who === 'client' ? 'Sent by the client' : 'Answer', x.form].filter(Boolean).join(', ');
const takeBack = again => x => x.who === 'agency' && named(btn('Remove', () => sure('Remove this file?', `${x.name} moves to the trash in File Manager, and the client no longer sees it.`, 'Remove', async () => { await api('PATCH', 'files/' + x.id, { trashed: true }); await again(); }), '.small'), x.name);

// ── Contacts ──────────────────────────────────────────────────
function editContact(c = { tags: [], fields: {} }, done) {
  const rows = h('div.stack'), row = (k = '', v = '') => rows.append(h('div.grid2.extra', null, h('input', { value: k, placeholder: 'Field name', 'aria-label': 'Field name' }), h('input', { value: v, placeholder: 'Value', 'aria-label': 'Value' })));
  Object.entries(c.fields).forEach(([k, v]) => row(k, v));
  const input = (name, label, type) => f(label, h('input', { name, type, value: c[name] ?? '', required: name === 'email' }));
  const form = h('form.stack', { id: 'contact', onsubmit: act(async () => {
    const v = Object.fromEntries(new FormData(form));
    const body = { ...v, tags: v.tags.split(','), fields: Object.fromEntries([...rows.querySelectorAll('.extra')].map(x => [...x.querySelectorAll('input')].map(i => i.value.trim())).filter(x => x[0])) };
    const { id } = await api(c.id ? 'PUT' : 'POST', 'contacts' + (c.id ? '/' + c.id : ''), body);
    d.close(); toast('Contact saved'); await done(c.id ?? id);
  }) }, h('div.grid2', null, input('name', 'Name'), input('company', 'Company'), input('email', 'Email', 'email'), input('phone', 'Phone', 'tel')), f('Tags', h('input', { name: 'tags', value: c.tags.join(', ') }), 'Separate with commas'), h('strong', null, 'Custom fields'), rows, h('div', null, btn('Add a field', () => row(), '.small')));
  const d = dialog(c.id ? 'Edit contact' : 'Add contact', form, [h('button.btn.primary', { form: 'contact' }, 'Save contact')]);
}
const importContacts = () => { const example = as => btn(`Download example (${as === 'xlsx' ? 'Excel' : 'CSV'})`, () => download('/api/admin/import/contacts/example?as=' + as)), d = dialog('Import contacts', h('div.stack', null, h('p', null, 'One contact per row, with an Email column. Name, Company, Phone and Tags are recognised, and any other column becomes a custom field. Contacts you already have are left as they are.'), h('div.row', null, example('xlsx'), example('csv'))),
  [btn('Choose a file', () => pickFile('.xlsx,.csv,text/csv', async ([file]) => { const r = await api('POST', 'import/contacts', null, file); d.close(); toast(`${r.added} added, ${r.existing} already there, ${r.invalid} without a valid email`); await contacts(); }), '.primary')]); };
export let cards = true;
/** own, key: where a page keeps its own choice, if it does not share the common one. */
export const layoutButton = (redraw, own, key) => { const on = () => own ? own[key] : cards, words = () => on() ? 'Show as list' : 'Show as grid', b = h('button.btn', { type: 'button', onclick: () => { if (own) own[key] = !own[key]; else cards = !cards; b.textContent = words(); redraw(); } }, words()); return b; };
async function contacts() {
  const all = await api('GET', 'contacts'), out = h('div'), tags = [...new Set(all.flatMap(c => c.tags))].sort(), picked = new Set(), tagged = h('input', { placeholder: 'Tag', 'aria-label': 'Tag to add', maxlength: 40, list: 'tagnames' }), inviteBtn = btn('Invite them', () => inviteMany([...picked]), '.small.primary'), many = h('div.row.many', { hidden: !all.length }, h('strong'), btn('Tick all shown', () => { rows.forEach(c => picked.add(c.id)); picked.changed(); draw(); }, '.small'), btn('Untick all', () => { picked.clear(); picked.changed(); draw(); }, '.small'), inviteBtn,
    h('span.row.onpicked', null, tagged, h('datalist', { id: 'tagnames' }, tags.map(x => h('option', { value: x }))), btn('Add tag', async () => { const { n } = await api('POST', 'contacts/bulk', { ids: [...picked], action: 'tag', tag: tagged.value }); toast(`Tag added to ${n}`); await contacts(); }, '.small'),
      btn('Delete them', () => sure('Delete these contacts?', `${picked.size} contacts will be deleted for good, with their bookings and messages. Anyone who has a form is kept.`, 'Delete for good', async () => { const r = await api('POST', 'contacts/bulk', { ids: [...picked], action: 'delete' }); toast(`${r.n} deleted${r.kept ? `, ${r.kept} kept because they have forms` : ''}`); await contacts(); }), '.small.danger')));
  let rows = [];
  picked.changed = () => { many.classList.toggle('bulk', !!picked.size); inviteBtn.disabled = !picked.size; many.querySelector('.onpicked').hidden = !picked.size; many.firstChild.textContent = picked.size ? `${picked.size} ticked` : 'Invite several people at once'; };
  const fold = await folders('contacts', contacts, picked);
  fold.rows = all; fold.draw = () => draw();
  const q = h('input', { type: 'search', placeholder: 'Name, email, company, phone or custom field', oninput: () => draw() }), t = h('select', { onchange: () => draw() }, h('option', { value: '' }, 'Any tag'), tags.map(x => h('option', null, x))), from = h('select', { onchange: () => draw() }, h('option', { value: '' }, 'Any source'), [...new Set(all.map(sourceOf))].sort().map(x => h('option', null, x)));
  function draw() {
    rows = fold.only(all).filter(c => (!t.value || c.tags.includes(t.value)) && (!from.value || sourceOf(c) === from.value) && JSON.stringify([c.name, c.email, c.company, c.phone, Object.values(c.fields)]).toLowerCase().includes(q.value.toLowerCase())); const none = empty(all.length ? 'No contact matches.' : 'No contacts yet. Add one, or import a CSV or Excel file.');
    out.replaceChildren(cards && rows.length ? cardList('div.people', rows, c => h('a', { href: '#/contact/' + c.id, ...dragRow(fold, c) }, fold.tick(c), h('span.avatar', null, (c.name || c.email).split(/\s+/).map(x => x[0]).slice(0, 2).join('').toUpperCase()), h('div', null, h('strong', null, c.name || c.email), h('small', null, [c.company, c.email].filter(Boolean).join(', ')), h('div.row', null, c.tags.map(x => h('span.tag', null, x)), h('small', null, `${c.onboardings} ${c.onboardings === 1 ? 'form' : 'forms'} · ${sourceOf(c)}`)))))
      : grid([['Contact', c => [h('a', { href: '#/contact/' + c.id }, c.name || c.email), h('small', null, c.email)], c => c.name || c.email], ['Company', c => c.company, c => c.company], ['Phone', c => c.phone], ['Tags', c => h('div.row', null, c.tags.map(x => h('span.tag', null, x)))], ['Source', sourceOf, sourceOf], ['Folder', c => c.folder, c => c.folder], ['Client login', c => c.login ? c.last_login ? `Signed in ${when(c.last_login)}` : 'Has a password' : 'Not set up', c => c.last_login ?? (c.login ? '1' : '')], ['#Forms', c => c.onboardings, c => c.onboardings], ['Added', c => when(c.created), c => c.created]], rows, none, fold.picked));
  }
  show('CRM / Contacts', [layoutButton(draw), btn('Import contacts', importContacts), exportBtns('contacts'), btn('Add contact', () => editContact(undefined, id => { location.hash = '#/contact/' + id; }), '.primary')],
    h('div.filters', null, h('label', null, 'Search', q), h('label', null, 'Tag', t), h('label', null, 'Source', from)), fold.bar, many, out);
  fold.paint(); draw();
}
async function contact(id) {
  const c = await api('GET', 'contacts/' + id), real = c.email.includes('@');
  const loginLink = async () => { const url = publicUrl((await api('POST', `contacts/${id}/login`)).path); dialog('Sign-in link', h('div.stack', null, h('p', null, `Send this only to ${c.email}. It lets them choose a password for the client portal, works once and lasts 3 days.`), f('Link', h('input', { value: url, readonly: true, onfocus: e => e.target.select() })), localOnly(url)), [btn('Copy link', () => copy(url)), settings.mailReady && btn('Email it to them', async () => { await api('POST', `contacts/${id}/login`, { email: true }); toast(`Sign-in link sent to ${c.email}. It lasts one hour.`); await contact(id); }, '.primary')].filter(Boolean)); };
  show({ title: c.name || c.email, trail: inFolder('contacts', 'contacts', c.folder) }, [btn('Delete', () => sure('Delete this contact?', `${c.email} will be deleted for good.`, 'Delete for good', async () => { await api('DELETE', 'contacts/' + id); location.hash = '#/contacts'; }), '.danger'), real && btn('Portal sign-in link', loginLink), h('a.btn', { href: '#/inbox/' + id }, 'Message'), real && btn('Edit', () => editContact(c, () => contact(id))), real && btn('Invite', () => invite(c.id), '.primary')],
    h('div.cols', null, h('div', null, h('section.panel', null, h('h2', null, 'Forms'), c.responses.length ? table(['Form', 'Status', 'Last activity'], c.responses.map(r => h('tr', null, h('td', null, h('a', { href: '#/submission/' + r.id }, r.form)), h('td', null, tag(r.status)), h('td', null, when(r.updated))))) : h('p.muted', null, 'Not invited to anything yet.')), h('section.panel', null, h('div.row', { style: 'margin-bottom:12px' }, h('h2', { style: 'margin:0;font-size:inherit' }, 'Bookings'), h('span.grow'), real && btn('Add booking', () => { bookFor = c.id; location.hash = '#/bookings'; }, '.small')), c.bookings.length ? table(['Booking', 'When', 'Status'], c.bookings.map(b => h('tr', null, h('td', null, b.title), h('td', null, bookingWhen(b.starts)), h('td', null, h(`span.tag.${BOOKTAG[b.status]}`, null, BOOKED[b.status]))))) : h('p.muted', null, 'No bookings yet.')),
      c.payments.length > 0 && h('section.panel', null, h('h2', null, 'Payments'), table(['Amount', 'How', 'Status', 'Date'], c.payments.map(p => h('tr', null, h('td', null, h('a', { href: '#/submission/' + p.response_id }, p.text)), h('td', null, p.label), h('td', null, p.status), h('td', null, when(p.updated)))))),
      h('section.panel', null, h('div.row', { style: 'margin-bottom:12px' }, h('h2', { style: 'margin:0;font-size:inherit' }, 'Files'), h('span.grow'), btn('Share files', () => shareFiles(c, c.responses, '', () => contact(id)), '.small')), c.files.length ? fileLibrary(c.files, fromWho, takeBack(() => contact(id))) : h('p.muted', null, 'Nothing yet. Files they upload in forms or send in messages land here, sorted by type.')),
      h('section.panel', null, h('h2', null, 'Activity'), feed(c.events))),
      h('div', null, h('section.panel.answers', null, h('h2', null, 'Details'), h('dl', null, [['Email', c.email], ['Company', c.company], ['Phone', c.phone], ['Tags', c.tags.join(', ')], ['Came from', sourceOf(c)], ['Added', when(c.created)], ['Client portal', c.login ? `Has a password${c.last_login ? `, last signed in ${when(c.last_login)}` : ''}` : 'No password yet'], ...Object.entries(c.fields)].filter(x => x[1]).map(([k, v]) => [h('dt', null, k), h('dd', null, v)]))), h('section.panel', null, h('h2', null, 'Emails sent'), mailRows(c.mails)))));
}

// ── Forms ─────────────────────────────────────────────────────
const asCards = { guide: true }; // visual onboards open as cards, forms and surveys as a list
async function forms(_, kind) {
  const everything = await api('GET', 'forms'), all = everything.filter(x => kind ? x.kind === kind : x.kind !== 'guide'), out = h('div'), noun = TYPES[kind ?? 'form'].toLowerCase(), fold = await folders('forms', () => forms(_, kind));
  fold.rows = all; fold.draw = () => draw();
  const q = h('input', { type: 'search', placeholder: `${noun[0].toUpperCase()}${noun.slice(1)} name` }), state = h('select', null, options({ '': 'Not archived', live: 'Published', draft: 'Draft', archived: 'Archived' })), sort = h('select', null, options({ updated: 'Last edited', title: 'Name', submitted: 'Most submissions' }));
  const again = () => forms(_, kind), patch = (x, body) => async () => { await api('PUT', 'forms/' + x.id, body); await again(); };
  const label = x => x.archived ? h('span.tag', null, 'Archived') : !x.version ? h('span.tag', null, 'Draft') : x.opens && new Date(x.opens) > new Date() ? h('span.tag.review', null, 'Scheduled') : x.closes && new Date(x.closes) < new Date() ? h('span.tag', null, 'Closed') : h('span.tag.live', null, 'Published');
  const tools = x => h('div.row', null, h('a.btn.small', { href: '#/form/' + x.id }, 'Edit'), kind === 'guide' && x.version > 0 && !x.archived && named(btn('Send to a client', () => invite(null, x.id), '.small.primary'), x.title), h('a.btn.small', { href: '#/stats/' + x.id }, 'Results'), x.version > 0 && !x.archived && named(btn('Share', () => shareForm(x, again), '.small'), x.title), named(btn('Duplicate', async () => { await api('POST', 'forms', { copy: x.id }); await again(); }, '.small'), x.title), named(btn(x.archived ? 'Restore' : 'Archive', patch(x, { archived: !x.archived }), '.small'), x.title),
    !x.started && named(btn('Delete', () => sure(`Delete this ${noun}?`, `"${x.title}" will be deleted for good.`, 'Delete for good', async () => { await api('DELETE', 'forms/' + x.id); await again(); }), '.small.danger'), x.title));
  function draw() {
    const rows = fold.only(all).filter(x => x.title.toLowerCase().includes(q.value.toLowerCase()) && (state.value === 'archived' ? x.archived : !x.archived && (!state.value || (state.value === 'live') === x.version > 0))).sort((a, b) => sort.value === 'title' ? a.title.localeCompare(b.title) : sort.value === 'submitted' ? b.submitted - a.submitted : b.updated.localeCompare(a.updated));
    out.replaceChildren(asCards[kind] ? h('div.formcards', null, rows.map(x => h('article', { style: `--accent:${/^#[0-9a-f]{6}$/i.test(x.colour) ? x.colour : '#dc2626'}`, ...dragRow(fold, x) }, kind === 'guide' && h('a.cardcover', { href: '#/form/' + x.id, tabindex: '-1', 'aria-hidden': 'true', style: safeUrl(x.cover) ? `background-image:url("${safeUrl(x.cover).replace(/["\\]/g, encodeURIComponent)}")` : null }), h('div.row', null, fold.tick(x), label(x), x.kind === 'survey' && h('span.tag', null, 'Survey'), x.folder && h('span.tag', null, x.folder)), h('h2', null, h('a', { href: '#/form/' + x.id }, x.title)), h('p.muted', null, openPath(x)), h('p', null, `${x.submitted} ${kind === 'guide' ? 'finished' : 'submitted'}, ${x.started} started, ${x.views} views`), h('small.muted', null, `${x.sections} ${kind === 'guide' ? 'lesson' : 'section'}${x.sections === 1 ? '' : 's'}, edited ${when(x.updated)}`), tools(x))), h('button.add', { type: 'button', onclick: () => createNew(kind ?? 'form') }, `Create a new ${noun}`))
      : grid([[TYPES[kind ?? 'form'], x => [h('a', { href: '#/form/' + x.id }, x.title), h('small', null, `${x.sections} ${kind === 'guide' ? 'lessons' : 'sections'}, edited ${when(x.updated)}`)], x => x.title], ['Status', label], ['Folder', x => x.folder, x => x.folder], ['#Views', x => x.views, x => x.views], ['#Started', x => x.started, x => x.started], ['#Submitted', x => x.submitted, x => x.submitted], ['', tools]], rows, empty(all.length ? `No ${noun} matches.` : `No ${noun}s yet.`, btn(`New ${noun}`, () => createNew(kind ?? 'form'), '.primary')), fold.picked));
  }
  for (const i of [q, state, sort]) i.addEventListener('input', draw);
  show({ survey: 'Survey Builder', guide: 'Visual Onboard' }[kind] ?? 'My Forms', [layoutButton(draw, asCards, kind), btn(kind === 'guide' ? 'From a sheet or JSON' : 'From a spreadsheet', () => sheetImport({ kind }, async list => {
    let id;
    for (const x of list) {
      const title = x.file.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' '), def = applySettings(kind === 'guide' ? guide(title, x.sections).def : { ...blank(title), sections: x.sections }, x.form);
      ({ id } = await api('POST', 'forms', { def: { ...def, startBlocks: x.startBlocks, finish: { ...def.finish, blocks: x.endBlocks } }, kind }));
    }
    if (list.length === 1) location.hash = '#/form/' + id; else await forms('', kind);
  })), btn('Import', () => pickFile('.json,application/json', async ([file]) => { let def; try { def = JSON.parse(await file.text()); } catch { throw new Error('That file is not a form export.'); } if (def?.lessons) throw new Error('That is a lesson template. Upload it with From a sheet or JSON.'); location.hash = '#/form/' + (await api('POST', 'forms', { def, kind })).id; })), btn(`New ${noun}`, () => createNew(kind ?? 'form'), '.primary')],
    kind && h('p.muted', { style: 'margin:-10px 0 20px' }, kind === 'guide' ? 'Video and picture lessons for your clients, grouped in modules and separate from your intake forms. Send one by private link, share its public link, or let clients find it in their portal, where they see your folders for it too.' : 'Steps that branch: show a section only when an earlier answer matches. Answers can be anonymous.'), h('div.filters', null, h('label', null, 'Search', q), h('label', null, 'Status', state), h('label', null, 'Sort by', sort)), fold.bar, out);
  fold.paint(); draw();
}
/** Forms from Excel, CSV or Google Sheets. form: the one being edited, which can take the sheet at its end or be replaced by it. done(results, replace) */
export function sheetImport({ form, kind }, done) {
  const guide = kind === 'guide', types = `.xlsx,.csv,text/csv${guide ? ',.json,application/json' : ''}`, example = as => download(`/api/admin/forms/sheet-template?kind=${guide ? 'guide' : 'form'}&as=${as}`), noun = kind === 'guide' ? 'lesson' : 'section', many = (n, x) => `${n} ${x}${n === 1 ? '' : 's'}`;
  let files = [], replace = null;
  const body = h('div.stack', { ondragover: e => e.preventDefault(), ondrop: act(e => { e.preventDefault(); return read([...e.dataTransfer.files]); }) }), choose = label => btn(label, () => pickFile(types, read, !form), '.primary');
  const d = dialog(form ? guide ? 'Upload lessons' : 'Upload a sheet into this form' : guide ? 'Visual onboards from a sheet or JSON' : 'Forms from a spreadsheet', body, [h('span')]), foot = d.querySelector('footer');
  const start = () => {
    body.replaceChildren(h('p', null, `${guide ? 'For everything, with questions and design: download' : 'Download'} the example, change it in Excel or Google Sheets, and upload it here. It has one ${kind === 'guide' ? 'of each kind of lesson, with videos and questions that have right answers' : 'row of every question and content type'}, and a Form tab for the title, colours, font, buttons and payment.`),
      h('div.row', null, btn('Download example (Excel)', () => example('xlsx')), btn('Download example (CSV, questions only)', () => example('csv'))),
      guide && h('section.stack', null, h('h3', null, 'Only titles, videos and chapters'), h('p', null, form ? 'The JSON file holds the module, title, description, player and chapters of every lesson in here. Upload it again and only those change: questions stay, lessons you leave out stay, and new ones are added.' : 'The JSON template holds the module, title, description, player and chapters of each lesson. Every file you upload becomes a new visual onboard.'), h('div.row', null, btn(form ? 'Download these lessons (JSON)' : 'Download template (JSON)', () => form ? download(`/api/admin/forms/${form}/sheet?as=json`) : example('json')))),
      h('ul.dotted', null, [`One row per question. Rows with the same Section become one ${noun}.`, 'Options go in one cell, separated by | or one per line.', 'The Preview tab shows how each question looks to clients. It is only for reading.', 'The Types tab lists every type and its settings.', 'In Google Sheets: File, Download, Microsoft Excel (.xlsx).', form ? 'To change all of it in Excel, press Export in the top bar first, then upload that file here.' : 'You can pick several files at once: each becomes its own form.'].map(x => h('li', null, x))));
    foot.replaceChildren(choose('Choose a file'));
  };
  const read = async picked => { if (!picked.length) return; files = picked.slice(0, form ? 1 : 30); replace = null; await show(); };
  const show = async () => {
    const list = await Promise.all(files.map(async file => { try { return { file, ...await api('POST', 'forms/sheet' + (form && (!replace || /\.json$/i.test(file.name)) ? '?form=' + form : ''), null, file) }; } catch (e) { return { file, failed: e.message }; } }));
    if (form && replace === null && list[0].form) { replace = true; return show(); } // a whole form came back from Excel
    const good = list.filter(x => !x.failed), merged = good[0]?.merged, wrong = list.some(x => x.failed || x.errors.length);
    body.replaceChildren(...list.map(x => h('section.sheetfile', null, h('h3', null, x.file.name), x.failed ? h('p.err', null, x.failed) : [
      h('p', null, [many(x.sections.length, noun), many(x.sections.flatMap(s => s.questions).filter(isInput).length, 'question'), many(x.sections.flatMap(s => s.questions).filter(q => !isInput(q) && q.type !== 'group').length, 'content block')].filter(y => !y.startsWith('0 ')).join(', '), x.merged ? ' after this upload. Questions and lessons that are not in the file stay.' : /\.json$/i.test(x.file.name) ? ', with your usual design.' : x.form ? ', with the design and texts of the Form tab.' : '. It has no Form tab, so your usual design is used.'),
      h('ol.sheetlist', null, x.sections.map(s => h('li', null, h('strong', null, s.title), h('small', null, s.questions.filter(q => q.type !== 'group').map(q => ({ ...INPUTS, ...BLOCKS })[q.type]).join(', ') || 'Empty')))),
      x.errors.length > 0 && h('div', null, h('p', null, h('strong', null, `${many(x.errors.length, 'row')} to check`)), h('ul.issues', null, x.errors.slice(0, 60).map(e => h('li', null, e))), x.errors.length > 60 && h('p.muted', null, `And ${x.errors.length - 60} more.`))])),
      ...form && good.length && !merged ? [h('fieldset.pickone', null, h('legend', null, 'What should happen?'), [[false, `Add its ${noun}s to the end`, 'Everything already in the form stays. The Form tab is not used.'], [true, 'Replace the form with the sheet', 'Questions, order, texts and design become what the sheet says. Undo brings the old form back.']].map(([v, label, text]) => h('label.check', null, h('input', { type: 'radio', name: 'how', checked: !!replace === v, onchange: act(() => { replace = v; return show(); }) }), h('span', null, label, h('small', null, text)))))] : []);
    foot.replaceChildren(btn('Choose another file', () => pickFile(types, read, !form)), good.length ? btn(merged ? 'Update the lessons' : form ? replace ? 'Replace the form' : `Add ${many(good[0].sections.length, noun)}` : `Create ${many(good.length, kind === 'guide' ? 'guide' : 'form')}${wrong ? ' anyway' : ''}`, async () => { await done(good, !!replace); d.close(); toast(merged ? 'Lessons updated. Publish to make it live.' : form ? replace ? 'The form is now what the sheet says' : 'Added' : `${many(good.length, kind === 'guide' ? 'guide' : 'form')} created`); }, '.primary') : '');
  };
  start();
}
const zone = () => dates.zone || 'UTC', localTime = iso => iso ? wallIn(iso, zone()) : '';
export function shareForm(x, done) {
  const url = publicUrl(openPath(x)), slug = h('input', { value: x.slug }), opens = h('input', { type: 'datetime-local', value: localTime(x.opens) }), closes = h('input', { type: 'datetime-local', value: localTime(x.closes) });
  const code = `<iframe src="${url}" title="${x.title.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}" style="width:100%;height:900px;border:0"></iframe>`, iso = i => i.value ? momentIn(i.value, zone()) : '';
  const d = dialog('Share and schedule', h('div.stack', null, f('Public link', h('input', { value: url, readonly: true, onfocus: e => e.target.select() }), 'Anyone with this link can start. For a named client, use Invite instead.'), localOnly(url), f('Embed code for your website', h('textarea.code', { rows: 3, readonly: true, value: code, onfocus: e => e.target.select() })),
    check('Let anyone start from the public link', { id: 'pub', checked: !!x.is_public }), check('Anonymous: do not ask for a name or email', { id: 'anon', checked: !!x.anonymous }), check('Clients can find and start it in their portal', { id: 'inportal', checked: x.portal !== 0 }), h('div.grid2', null, f('Opens', opens, `${zoneName(zone())} time. Empty means now`), f('Closes', closes, `${zoneName(zone())} time. Empty means never`), f('Link name', slug))),
  [btn('Copy link', () => copy(url)), btn('Save', async () => { await api('PUT', 'forms/' + x.id, { slug: slug.value, opens: iso(opens), closes: iso(closes), is_public: d.querySelector('#pub').checked, portal: d.querySelector('#inportal').checked, anonymous: d.querySelector('#anon').checked }); d.close(); toast('Saved'); await done?.(); }, '.primary')]);
}
async function stats(id) {
  const [s, form] = await Promise.all([api('GET', `forms/${id}/stats`), api('GET', 'forms/' + id)]), pct = percent(s.submitted, s.started);
  show({ title: `Results: ${form.draft.title}`, name: 'Results', list: listOf(form.kind), trail: [...inFolder('forms', listOf(form.kind), form.folder), [form.draft.title, '#/form/' + id]] }, [exportBtns('responses?form=' + id), h('a.btn', { href: '#/form/' + id }, 'Edit form')],
    h('div.figures', null, [[s.views, 'Public link views'], [s.started, 'Started or invited'], [s.submitted, 'Submitted'], [pct, 'Completion rate']].map(([v, l]) => stat(l, v))),
    h('section.panel', null, h('h2', null, 'Where unfinished clients stopped'), bars([{ label: 'Not opened yet', n: s.notStarted }, ...s.sections.map((x, i) => ({ label: `${letter(i)}. ${x.title}`, n: x.stuck }))])),
    h('section.panel', null, h('h2', null, 'Counted answers'), s.questions.length ? h('div.results', null, s.questions.map(x => h('div', null, h('h3', null, x.label), h('p.muted', null, `${x.answered} answered${x.average == null ? '' : `, average ${x.average.toFixed(1)}`}${x.score == null ? '' : `, Net Promoter Score ${x.score}`}`), bars(x.options, x.answered)))) : h('p.muted', null, 'Choice and rating questions are counted here once someone submits.')),
    h('section.panel', null, h('h2', null, 'Written answers'), s.written.length ? h('div.written', null, s.written.map(x => h('div', null, h('h3', null, x.label), h('p.muted', null, `${x.list.length} answered`), cardList('ul.said', x.list, a => h('li', null, h('p', null, a.text), h('a', { href: '#/submission/' + a.id }, `${a.by}, ${when(a.at)}`)), 5)))) : h('p.muted', null, 'What people write shows here once someone submits.')));
}

// ── Files ─────────────────────────────────────────────────────
async function files() {
  const inTrash = () => folder.value === '/trash', doAll = async action => { await api('POST', 'files/bulk', { ids: [...picked], action }); toast({ trash: 'Moved to trash', restore: 'Restored', delete: 'Deleted' }[action]); await files(); }, onAll = (action, label, cls = '') => btn(label, () => doAll(action), '.small' + cls);
  const all = await api('GET', 'files'), out = h('div'), picked = new Set(), bulk = h('div.row.bulk', { hidden: true }), fold = await folders('files', files, Object.assign(picked, { changed: () => { bulk.hidden = !picked.size; bulk.replaceChildren(h('strong', null, `${picked.size} ticked`), ...inTrash() ? [onAll('restore', 'Restore'), btn('Delete for good', () => sure('Delete these files?', `${picked.size} files will be deleted for good.`, 'Delete for good', () => doAll('delete')), '.small.danger')] : [onAll('trash', 'Move to trash', '.danger')]); } })), dirs = await api('GET', 'folders/files'), used = all.reduce((a, x) => a + x.size, 0), quota = settings.quotaMb * 1048576;
  const q = h('input', { type: 'search', placeholder: 'File or client name' }), kind = h('select', null, ['All types', ...FILE_KINDS].map(x => h('option', null, x))), folder = h('select', null, options({ '': 'Files', '/trash': 'Trash' })), sort = h('select', null, options({ created: 'Newest', name: 'Name', size: 'Largest' }));
  const open = x => {
    const name = h('input', { value: x.name }), dir = h('select', { value: x.folder }, h('option', { value: '' }, 'No folder'), dirs.map(y => h('option', null, y))), src = fileUrl(x.id, x.token), k = kindOf(x.name);
    const save = async body => { await api('PATCH', 'files/' + x.id, body); d.close(); await files(); };
    const d = dialog(x.name, h('div.stack', null, k === 'Images' ? h('img', { src, alt: '', style: 'max-width:100%;max-height:340px;justify-self:center' }) : k === 'Videos' ? h('video', { src, controls: true, style: 'width:100%' }) : k === 'Audio' ? h('audio', { src, controls: true, style: 'width:100%' }) : /\.pdf$/i.test(x.name) ? h('iframe.preview', { src, title: x.name }) : null,
      h('p.muted', null, `${size(x.size)}, added ${when(x.created)}${x.client_id ? `, ${x.who === 'agency' ? 'shared with' : 'from'} ${x.company || x.client}. Private to you and this client.` : '. Anyone with its link can view it.'}`), h('div.grid2', null, f('Name', name), f('Folder', dir))),
    x.trashed ? [btn('Delete for good', () => sure('Delete this file?', `${x.name} will be deleted for good.`, 'Delete for good', async () => { await api('DELETE', 'files/' + x.id); d.close(); await files(); }), '.danger'), btn('Restore', () => save({ trashed: false }), '.primary')]
      : [btn('Move to trash', () => save({ trashed: true }), '.danger'), h('a.btn', { href: src, download: x.name }, 'Download'), !x.client_id && btn('Copy link', () => copy(publicUrl(src))), btn('Save', () => save({ name: name.value, folder: dir.value }), '.primary')].filter(Boolean));
  };
  function draw() {
    const trash = folder.value === '/trash', rows = (trash ? all : fold.only(all)).filter(x => !!x.trashed === trash && (kind.value === 'All types' || kindOf(x.name) === kind.value) && `${x.name} ${x.client ?? ''} ${x.company ?? ''}`.toLowerCase().includes(q.value.toLowerCase())).sort((a, b) => sort.value === 'size' ? b.size - a.size : sort.value === 'name' ? a.name.localeCompare(b.name) : b.created.localeCompare(a.created));
    const none = empty(trash ? 'Trash is empty.' : all.length ? 'No file matches.' : 'No files yet. Client uploads appear here too.');
    out.replaceChildren(cards && rows.length ? cardList('div.filegrid', rows, x => h('button', { type: 'button', onclick: () => open(x), ...dragRow(fold, x) }, fold.tick(x), h('div.thumb', null, kindOf(x.name) === 'Images' ? h('img', { src: fileUrl(x.id, x.token), alt: '', loading: 'lazy' }) : x.name.split('.').pop().slice(0, 5).toUpperCase()), h('span', null, x.name, h('small', null, `${x.company || x.client || 'Library'}, ${size(x.size)}`))))
      : grid([['Name', x => h('button.clear', { type: 'button', onclick: () => open(x) }, x.name), x => x.name], ['From', x => x.company || x.client || 'Library'], ['Folder', x => x.folder], ['#Size', x => size(x.size), x => x.size], ['Added', x => when(x.created), x => x.created]], rows, none, fold.picked));
  }
  fold.rows = all.filter(x => !x.trashed); fold.draw = draw;
  for (const i of [q, kind, folder, sort]) i.addEventListener('input', draw);
  folder.addEventListener('input', () => { picked.clear(); picked.changed(); draw(); });
  const send = act(async list => { const into = openFolder.files && openFolder.files !== '/none' ? openFolder.files : ''; for (const x of list) { const id = await sendUp(x); if (into) await api('PATCH', 'files/' + id, { folder: into }); } toast(`${list.length} uploaded`); await files(); });
  show('File Manager', [layoutButton(draw), btn('Upload', () => pickFile('', send, true), '.primary')],
    h('div.storage', null, h('span', null, quota > 0 ? `${size(used)} of ${size(quota)} used` : `${size(used)} used`), quota > 0 && h('progress', { value: used, max: quota, 'aria-label': 'Storage used' })),
    h('div.filters', null, h('label', null, 'Search', q), h('label', null, 'Type', kind), h('label', null, 'Show', folder), h('label', null, 'Sort by', sort)), fold.bar, bulk, h('div', { ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); if (e.dataTransfer.files.length) send([...e.dataTransfer.files]); } }, out, h('p.muted', { style: 'margin-top:14px' }, 'You can also drop files here. Drag a file onto a folder to move it.')));
  fold.paint(); draw();
}

// ── Bookings ──────────────────────────────────────────────────
const BOOKED = { requested: 'Requested', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled', done: 'Done' }, BOOKTAG = { requested: 'submitted', confirmed: 'live', declined: 'changes', cancelled: 'changes', done: '' };
/** Booking times are your own wall-clock time, so they are shown as written, never shifted by time zone. */
const bookingWhen = s => new Date(s + 'Z').toLocaleString(undefined, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** The same moment on the client's clock, when it differs from yours. */
const theirs = (b, starts = b.starts) => { const at = b.zone && starts ? wallIn(momentIn(starts, zone()), b.zone) : starts; return at === starts ? '' : `${bookingWhen(at)} in ${zoneName(b.zone)}`; };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: dates.zone || undefined }); // your own day, not the one in London
let month, asCalendar = true, bookFor = null; // bookFor: the contact whose page asked for a new booking
async function bookings() {
  month ??= today().slice(0, 7);
  const [{ bookings: all }, people] = await Promise.all([api('GET', 'bookings'), api('GET', 'contacts')]), fold = await folders('bookings', bookings), out = h('div');
  const editBooking = (b = { contact_id: bookFor ?? '', title: '', starts: today() + 'T10:00', minutes: 60, status: 'confirmed', notes: '' }) => {
    const v = { ...b }, input = (k, label, x) => f(label, h('input', { value: v[k] ?? '', oninput: e => { v[k] = e.target.value; }, ...x }));
    const tell = check('Email the client about this', {}), also = h('p.muted'), clock = () => { const x = theirs(b, v.starts); also.textContent = x && `For the client: ${x}`; also.hidden = !x; }; clock();
    const d = dialog(b.id ? 'Booking' : 'New booking', h('div.stack', null,
      b.id ? h('p', null, h('strong', null, who(b)), ' ', h('small.muted', null, b.email)) : f('Client', h('select', { required: true, value: v.contact_id, onchange: e => { v.contact_id = Number(e.target.value); } }, h('option', { value: '' }, 'Choose a contact'), people.filter(c => c.email.includes('@')).map(c => h('option', { value: c.id }, `${c.name || c.email}${c.company ? ', ' + c.company : ''}`)))),
      input('title', 'What it is', { placeholder: 'Kick-off call' }), h('div.grid2', null, f(`Date and time, ${zoneName(zone())}`, h('input', { type: 'datetime-local', value: v.starts, required: true, onchange: e => { v.starts = e.target.value; clock(); } })), input('minutes', 'Length in minutes', { type: 'number', min: 5 })),
      also, f('Status', h('select', { value: v.status, onchange: e => { v.status = e.target.value; } }, options(BOOKED)), settings.mailReady ? 'Confirm or decline to tell the client.' : 'Email is not set up, so tell the client yourself.'), f('Notes', h('textarea', { rows: 3, value: v.notes, oninput: e => { v.notes = e.target.value; } })), settings.mailReady && tell,
      b.response_id && h('a', { href: '#/submission/' + b.response_id }, 'Open the form it came from')),
    [b.id && btn('Delete', () => sure('Delete this booking?', 'It will be deleted for good. The client is not told.', 'Delete for good', async () => { await api('DELETE', 'bookings/' + b.id); d.close(); await bookings(); }), '.danger'),
      btn('Save', async () => { const r = await api(b.id ? 'PUT' : 'POST', 'bookings' + (b.id ? '/' + b.id : ''), { ...v, minutes: Number(v.minutes), tell: tell.querySelector('input').checked }); d.close(); toast(r.clashes?.length ? `Saved. It overlaps with ${r.clashes.map(x => x.title).join(', ')}.` : r.told ? 'Booking saved, client emailed' : 'Booking saved', r.clashes?.length > 0); await bookings(); }, '.primary')].filter(Boolean));
  };
  const chipOf = b => h('button.booking', { type: 'button', class: 'booking ' + b.status, title: theirs(b) || null, onclick: () => editBooking(b), ...dragRow(fold, b) }, h('b', null, b.starts.slice(11, 16)), ' ', who(b));
  function draw() {
    const rows = fold.only(all);
    if (!asCalendar) return out.replaceChildren(grid([['Client', b => h('button.clear', { type: 'button', onclick: () => editBooking(b) }, who(b)), who], ['Booking', b => b.title, b => b.title], ['When', b => [bookingWhen(b.starts), theirs(b) && h('small', null, theirs(b))], b => b.starts], ['#Minutes', b => b.minutes, b => b.minutes], ['Status', b => h(`span.tag.${BOOKTAG[b.status]}`, null, BOOKED[b.status]), b => b.status], ['Folder', b => b.folder, b => b.folder]], rows, empty('No bookings yet. Add one, or set a date question under Finish in a form.'), fold.picked));
    const first = new Date(month + '-01T00:00Z'), pad = (first.getUTCDay() + 6) % 7, days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate(), now = today();
    const shift = n => { const d = new Date(first); d.setUTCMonth(d.getUTCMonth() + n); month = d.toISOString().slice(0, 7); draw(); };
    out.replaceChildren(h('div.row', { style: 'margin-bottom:10px' }, btn('Previous', () => shift(-1), '.small'), h('h2', { style: 'margin:0' }, first.toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })), btn('Next', () => shift(1), '.small'), btn('Today', () => { month = now.slice(0, 7); draw(); }, '.small.quiet')),
      h('div.cal', null, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => h('b.dow', null, x)), Array.from({ length: pad }, () => h('div.day.off')),
        Array.from({ length: days }, (_, i) => { const day = `${month}-${String(i + 1).padStart(2, '0')}`; return h(day === now ? 'div.day.today' : 'div.day', null, h('span.num', null, i + 1), rows.filter(b => b.starts.startsWith(day)).sort((a, b) => a.starts.localeCompare(b.starts)).map(chipOf)); })));
  }
  fold.rows = all; fold.draw = draw;
  const waiting = all.filter(b => b.status === 'requested').length;
  show('Bookings', [h('button.btn', { type: 'button', onclick: e => { asCalendar = !asCalendar; e.target.textContent = asCalendar ? 'Show as list' : 'Show as calendar'; draw(); } }, asCalendar ? 'Show as list' : 'Show as calendar'), exportBtns('bookings'), btn('New booking', () => editBooking(), '.primary')],
    waiting > 0 && h('p.notice', null, `${waiting} ${waiting === 1 ? 'request waits' : 'requests wait'} for you to confirm or decline.`), fold.bar, out);
  fold.paint(); draw(); if (bookFor) { editBooking(); bookFor = null; }
}

// ── Router ────────────────────────────────────────────────────
const lastForm = async (kind = 'form') => { const [latest] = (await api('GET', 'forms')).filter(x => x.kind === kind && !x.archived); if (latest) location.replace('#/form/' + latest.id); else { await forms('', kind === 'form' ? undefined : kind); createNew(kind); } };
const VIEWS = { '': dashboard, inbox, submissions, submission, contacts, contact, bookings, sync, forms: () => forms(), surveys: () => forms('', 'survey'), guides: () => forms('', 'guide'), builder: () => lastForm(), visual: () => lastForm('guide'), stats, files, analytics, payments,
  portals, headers, footers, widgets, pages, scripts, email: emailSettings, integrations, workflows, team, profile, settings: general, form: id => builder(app, id), logo: () => logoEditor(show) };
let drawing = Promise.resolve(), turn = 0;
/** One screen at a time: a slow one that is left halfway must not land on top of the next. */
export function route() {
  const mine = ++turn;
  return drawing = drawing.then(async () => {
    if (mine !== turn) return;
    const [page, id] = location.hash.slice(2).split('/');
    try { await (VIEWS[page] ?? dashboard)(id); }
    catch (e) { if (e.status !== 401) show('This screen did not load', btn('Try again', route), h('p', null, e.message)); }
  });
}
async function boot() {
  app.replaceChildren(h('p.loading', { role: 'status' }, 'Loading'));
  const reset = /^#reset=([\w-]+)/.exec(location.hash)?.[1];
  if (reset) { history.replaceState(null, '', location.pathname + '#/'); return choosePassword(reset); }
  const token = /^#signin=([\w-]+)/.exec(location.hash)?.[1]; // a sign-in link: used once, then gone from the address
  if (token) { history.replaceState(null, '', location.pathname + '#/'); try { await call('POST', '/api/login/token', { token }); } catch (e) { return signIn(e.message); } }
  try { await refresh(); } catch (e) { if (e.status === 401) return; app.replaceChildren(h('div.loading', null, h('p', null, e.message), h('p', null, btn('Try again', boot, '.primary')))); return; }
  await route();
}
addEventListener('hashchange', () => { document.querySelectorAll('dialog').forEach(d => d.close()); if (settings.me && !/^#(reset|signin)=/.test(location.hash)) route(); else boot(); });
addEventListener('click', e => document.querySelectorAll('details.user[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('a')) d.open = false; }));
boot();
