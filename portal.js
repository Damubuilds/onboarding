// The client's own area: sign in, forms, payments, files and details.
import { h, api, framed, outOfFrame, toast, theme, size, when, fileUrl, trying, crumbs, inLines, icon, tool, modeOf, modeButton, dialog, fileLibrary, confirmBox, alertsButton, panel, kindOf } from './ui.js';
import { live, content } from './messages.js';
import { askTime, booking, placeOf, calendarLinks } from './book.js';
import { DETAILS } from './blocks.js';
import { shelves } from './shelf.js';
import { ring } from './charts.js';
import { assistantsPanel } from './assistants.js';
import { headerBar, footerBar, brand } from './parts.js';
import { t, setLang, lang } from './lang.js';
import { API, key, page } from './site.js';
import { STATUS } from './rules.js';
import { catalogue, itemPage, length, guideCards, formTable } from './course.js';

const app = document.getElementById('app');
let C; // how this portal looks
let L; // the conversation, kept up to date
let keptBox = ''; // the folder of files that was open, also after the page was drawn again
const slug = key(), query = slug ? '?portal=' + encodeURIComponent(slug) : '';

const field = (label, name, type = 'text', auto, value, extra) => h('div.q', null, h('label', { for: name }, label), extra?.help && h('p.help', null, extra.help), h('input', { id: name, name, type, autocomplete: auto, value, required: extra?.required, minlength: extra?.min }), extra?.show && h('label.showpw', null, h('input', { type: 'checkbox', onchange: e => { document.getElementById(name).type = e.target.checked ? 'text' : 'password'; } }), t('Show password')));
const title = text => h('header', null, h('h1', { tabindex: -1 }, text));
/** nav: the menu beside the page, once they are signed in. */
function render(nav, actions, ...body) {
  const p = C.parts, menu = nav && h('button.btn.menu.tool', { type: 'button', 'aria-label': t('Menu'), 'aria-controls': 'pages', 'aria-expanded': 'false', onclick: () => menu.setAttribute('aria-expanded', nav.classList.toggle('open')) }, icon('menu'));
  const main = h('main', null, h('div.page', null, body));
  app.replaceChildren(...[p.header && headerBar(p.header, { widgets: p.widgets }), h('div.top', null, menu, !p.header && h('div.brand', null, brand(C.def.design)), h('span.grow'), h('div.tools', null, actions, modeButton(C.def.design))), nav ? h('div.shell.dash', null, nav, main) : main, p.footer && footerBar(p.footer, { widgets: p.widgets }), nav?.bar].filter(Boolean));
  if (!trying) app.querySelector('h1')?.focus({ preventScroll: true }); // the builder keeps the cursor while you type
}
function form(heading, fields, label, send, ...more) {
  const lead = C.def.signIn && h('p.lead', { style: 'margin:-20px 0 30px;white-space:pre-line' }, C.def.signIn);
  const err = h('p.err', { role: 'alert' });
  render(null, null, title(heading), lead, h('form.card.q', { onsubmit: async e => {
    e.preventDefault();
    const b = e.target.querySelector('.primary'); b.disabled = true; err.textContent = '';
    try { await send(Object.fromEntries(new FormData(e.target))); } catch (x) { err.textContent = x.message; } finally { b.disabled = false; }
  } }, fields, err, h('div.go', null, more, h('button.btn.primary', null, label))), C.support && h('p.help', { style: 'margin-top:18px' }, h('a', { href: 'mailto:' + C.support }, C.support)));
}
const quiet = (label, fn) => h('button.clear', { type: 'button', onclick: fn }, label);

const signIn = sent => form(t('Sign in'), [sent && h('p.notetext', { role: 'status' }, sent), field(t('Email'), 'email', 'email', 'username', '', { required: true }), field(t('Password'), 'password', 'password', 'current-password', '', { required: true, show: true })], t('Sign in'),
  async v => { try { await api('POST', '/api/portal/login', v); } catch (e) { throw e.status === 401 && C.canEmail ? new Error(`${e.message} ${t('No password yet, or not sure? Press "Forgot your password?" and we email you a link.')}`) : e; } await home(); }, C.canEmail && quiet(t('Forgot your password?'), () => ask(false)), C.canEmail && C.register && quiet(t('Create an account'), () => ask(true)));
const ask = isNew => form(t(isNew ? 'Create an account' : 'Forgot your password?'), [isNew && field(t('Name'), 'name', 'text', 'name', '', { required: true }), field(t('Email'), 'email', 'email', 'email', '', { required: true }), isNew && field(t('Company'), 'company', 'text', 'organization')], t('Email me a link'),
  async v => { await api('POST', '/api/portal/link', v); signIn(t('Check your email. If the address is right, a link is on its way.')); }, quiet(t('Back to sign in'), () => signIn()));
const choose = token => form(t('Choose a password'), [field(t('New password'), 'password', 'password', 'new-password', '', { required: true, min: 10, help: t('At least 10 characters'), show: true })], t('Save password'),
  async v => { await api('POST', '/api/portal/password', { token, ...v }); history.replaceState(null, '', location.pathname + location.search); await home(); }, quiet(t('Back to sign in'), () => signIn()));

async function home(quietly) {
  let me;
  try { me = await api('GET', '/api/portal/me' + query); } catch (e) { if (e.status === 401) return signIn(); throw e; }
  try { const next = !trying && sessionStorage.getItem('next'); if (next) { sessionStorage.removeItem('next'); const [, kind, name] = /^([pfcr])\/([\w%.-]+)$/.exec(next) ?? []; if (kind) return location.replace(page(kind, name)); } } catch { /* private mode */ }
  if (L) L.list = me.messages; else L = live('/api/portal', me.messages, C.def.design.brand, me.maxUpload);
  L.onnew = async () => { if (!document.querySelector('dialog[open]') && ![...app.querySelectorAll('main input, main textarea')].some(x => x.value && x.type !== 'hidden' && x.value !== x.defaultValue)) await home(true); }; // a reply can also mean a confirmed booking or a new file
  const card = (heading, rows, none) => h('section.card', null, h('h2', null, heading), rows.length ? h('ul.rows', null, rows) : h('p.notetext', null, none));
  const about = me.about ?? {}, filled = [me.name, me.company, me.phone, ...DETAILS.map(([k]) => about[k])].filter(Boolean).length, mineZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const more1 = ([k, label, type, auto]) => { const id = 'about-' + k.toLowerCase().replace(/\W+/g, '-'), value = about[k] || (k === 'Time zone' ? mineZone : ''); return h('div.q', null, h('label', { for: id }, t(label)), Array.isArray(type) ? h('select', { id, 'data-about': k, value }, h('option', { value: '' }, t('Choose one')), type.map(x => h('option', { value: x }, t(x)))) : h('input', { id, 'data-about': k, type: 'text', inputmode: type === 'url' ? 'url' : null, autocomplete: auto, value, maxlength: 300 })); };
  const saveMe = async (form, extra, done) => { const b = form.querySelector('.primary'); b.disabled = true; try { await api('PUT', '/api/portal/me', extra); toast(done); await home(); } catch (x) { toast(x.message, true); b.disabled = false; } };
  const details = () => { const form = h('form.card', { onsubmit: e => { e.preventDefault(); const v = Object.fromEntries(new FormData(form)); saveMe(form, { ...v, about: Object.fromEntries([...form.querySelectorAll('[data-about]')].map(x => [x.dataset.about, x.value])) }, t('Details saved')); } },
    h('h2', null, t('About you')), h('div.two', null, field(t('Name'), 'name', 'text', 'name', me.name, { required: true }), more1(DETAILS[0]), field(t('Company'), 'company', 'text', 'organization', me.company), more1(DETAILS[2]), more1(DETAILS[1])),
    h('h2', null, t('How to reach you')), h('div.two', null, h('div.q', null, h('label', { for: 'myemail' }, t('Email')), h('input', { id: 'myemail', type: 'email', value: me.email, readonly: true, autocomplete: 'off' }), h('p.help', { style: 'margin:6px 0 0' }, t('You sign in with this. Write to us to change it.'))), field(t('Phone'), 'phone', 'tel', 'tel', me.phone), more1(DETAILS[8]), more1(DETAILS[9]), more1(DETAILS[10]), more1(DETAILS[11])),
    h('h2', null, t('Address')), h('div.two', null, DETAILS.slice(3, 8).map(more1)), h('div.go', null, h('button.btn.primary', null, t('Save details')))); return form; };
  // A form of its own: next to a password, browsers put the email into whatever box stands before it, such as the phone number
  const password = () => { const form = h('form.card', { onsubmit: e => { e.preventDefault(); const v = Object.fromEntries(new FormData(form)); saveMe(form, { name: me.name, company: me.company, phone: me.phone, current: v.current, password: v.password }, t('Password changed')); } }, h('h2', null, t('Password')), h('input.vh', { type: 'email', name: 'username', 'aria-label': t('Email'), autocomplete: 'username', value: me.email, tabindex: -1, readonly: true, 'aria-hidden': 'true' }), h('div.two', null, field(t('Current password'), 'current', 'password', 'current-password', '', { required: true }), field(t('New password'), 'password', 'password', 'new-password', '', { min: 10, required: true })), h('p.help', { style: 'margin:12px 0 0' }, t('At least 10 characters')), h('div.go', null, h('button.btn.primary', null, t('Change password')))); return form; };
  const first = me.name.split(' ')[0] || me.email, { title: hello, welcome, pages, widgets } = me.portal, greeting = hello === 'Welcome, {name}' ? t('Welcome, {name}', { name: first }) : hello.replace('{name}', first);
  const has = type => pages.some(p => p.blocks.some(b => b.type === type)), guides = me.library.filter(g => g.kind === 'guide'), forms = me.library.filter(g => g.kind !== 'guide'), shown = pages.filter(p => (p.id !== 'guides' || guides.length) && (p.id !== 'payments' || me.payments.length));
  const shelf = g => shown.find(p => p.blocks.some(b => ['library', g.kind === 'guide' ? 'guides' : 'forms'].includes(b.type))) ?? shown.find(p => p.blocks.some(b => b.type === 'forms')) ?? shown[0]; // the page that lists this item
  const act = { link: g => '#open/' + (g.token ?? g.slug), async start(g, lesson) { try {
    if (trying) throw new Error('This is a preview. In the real portal this opens it.');
    const token = g.token ?? (!g.anonymous && (await api('POST', '/api/portal/start', { slug: g.slug })).token);
    try { sessionStorage.setItem('library', JSON.stringify({ key: token || g.slug, href: `${location.href.split('#')[0]}#`, list: shelf(g).id, name: t(shelf(g).title), folder: g.folder })); } catch { /* private mode: no way back in the trail */ }
    location.href = token ? page('r', token) + (lesson >= 0 ? '#s=' + encodeURIComponent(g.sections[lesson].id) : '') : page(g.kind === 'guide' ? 'c' : 'f', g.slug);
  } catch (e) { toast(e.message, true); } } };
  let dir = '', box1 = keptBox, redrawFiles = () => {}; // box1: the folder of files that is open
  const shelf0 = me.shelf ?? {}, saveShelf = all => trying ? Promise.resolve() : api('PUT', '/api/portal/shelf', all), FS = shelves('files', shelf0, saveShelf, () => { keptBox = box1; redrawFiles(); });
  Object.assign(act, { shelf: shelves('library', shelf0, saveShelf, () => act.redraw?.()), pdf: g => `${API}/api/r/${g.token}/pdf` });
  const shelfOf = (heading, items) => h('section', null, h('h2', { style: 'margin-bottom:16px' }, heading), items.length ? catalogue(items, act, dir) : h('p.notetext', null, t('Nothing here yet.')));
  const pageOf = type => { const p = shown.find(p => p.blocks.some(b => b.type === type)) ?? (['guides', 'forms'].includes(type) && shown.find(p => p.blocks.some(b => b.type === 'library'))); return p && '#' + p.id; };
  const more = type => pageOf(type) && h('a.more', { href: pageOf(type) }, t('See all')), head = (text, extra) => h('div.sechead', null, h('h2', null, text), extra);
  const coming = me.bookings.filter(b => ['requested', 'confirmed'].includes(b.state) && new Date(b.starts) > new Date()).sort((a, b) => a.starts.localeCompare(b.starts)), late = me.bookings.filter(b => !coming.includes(b));
  const bookTool = extra => h('button.btn' + (extra ?? ''), { type: 'button', onclick: () => askTime('/api/portal/book', false, () => home(true)) }, icon('cal'), t('Book a time'));
  const payState = p => h('span', { class: `st ${{ paid: 'done', pending: 'requested' }[p.status] ?? ''}` }, t({ paid: 'Paid', pending: 'We are checking it', refunded: 'Refunded' }[p.status] ?? p.status));
  const row = (label, value) => value && h('div.prop', null, h('span', null, t(label)), h('div', null, value));
  /** One booking, payment or file beside the page, with arrows to the next one. */
  const details1 = {
    bookings: b => ({ key: 'client-booking', title: b.title, badge: h(`span.st.${b.state}`, null, t(b.status)), tiles: [[t('Date'), new Date(b.starts).toLocaleDateString(lang(), { weekday: 'short', day: 'numeric', month: 'short' })], [t('Time'), new Date(b.starts).toLocaleTimeString(lang(), { timeStyle: 'short' })], [t('Length'), t('{n} min', { n: b.minutes })]],
      tabs: [['Details', () => [row('Status', t(b.status)), row('Where', b.place && placeOf(b.place)), b.state === 'requested' && h('p.notetext', null, t('We will confirm this time or suggest another.')), b.state === 'confirmed' && coming.includes(b) && [h('h3', null, t('Add to your calendar')), calendarLinks(b)]]]], foot: coming.includes(b) ? [change(b)] : [bookTool('.primary')] }),
    payments: p => ({ key: 'client-payment', title: p.amount, sub: p.form, badge: payState(p), tiles: [[t('Amount'), p.amount], [t('Date'), when(p.at)]], tabs: [['Details', () => [row('Form', p.form), row('Started', when(p.created)), row('Last activity', when(p.at)), h('p.notetext', null, t('A question about this payment? Write to us under Messages.'))]]], foot: pageOf('messages') ? [h('a.btn', { href: pageOf('messages'), onclick: e => e.target.closest('dialog').close() }, icon('chat'), t('Write to us'))] : [] }),
    files: f => { const src = fileUrl(f.id, f.token), k = kindOf(f.name); return { key: 'client-file', title: f.name, sub: from(f), tiles: [[t('Type'), t(k)], [t('Size'), size(f.size)], [t('Date'), when(f.created)]], tabs: [['Details', () => k === 'Images' ? h('img', { src, alt: '' }) : k === 'Videos' ? h('video', { src, controls: true }) : k === 'Audio' ? h('audio', { src, controls: true }) : /\.pdf$/i.test(f.name) ? h('iframe.preview', { src, title: f.name }) : h('p.notetext', null, t('Download this file to open it.'))]], foot: [h('a.btn.primary', { href: src, download: f.name, target: '_blank', rel: 'noopener' }, icon('down'), t('Download'))] }; },
  };
  const peek = (kind, list, x) => { let d; const go = n => { const spec = { ...details1[kind](list[n]), step: list.length > 1 && { text: t('{n} of {all}', { n: n + 1, all: list.length }), prev: n > 0 && (() => go(n - 1)), next: n < list.length - 1 && (() => go(n + 1)) } }; if (d) d.paint(spec); else d = panel(spec); }; go(list.indexOf(x)); };
  const opens = (kind, list, x, text) => h('button.clear.opens', { type: 'button', onclick: () => peek(kind, list, x) }, text);
  const change = b => { const url = '/api/portal/bookings/' + b.id; return h('span.changes2', null, h('button.btn', { type: 'button', 'aria-label': `${t('Move')}: ${b.title}`, onclick: () => { const d = askTime(url, false, () => home(true), b); d.addEventListener('close', () => document.querySelector('.peek')?.close()); } }, t('Move')),
    h('button.btn', { type: 'button', 'aria-label': `${t('Cancel booking')}: ${b.title}`, onclick: async () => { if (await confirmBox(t('Cancel this booking?'), `${b.title}, ${when(b.starts)}. ${t('We will be told. You can ask for another time whenever you like.')}`, t('Cancel booking'))) try { await api('PUT', url, { cancel: true }); document.querySelector('.peek')?.close(); toast(t('Booking cancelled')); await home(true); } catch (e) { toast(e.message, true); } } }, t('Cancel booking'))); };
  const bookingRow = (b, buttons) => h('li', null, h('span.day', { 'aria-hidden': 'true' }, h('b', null, new Date(b.starts).getDate()), new Date(b.starts).toLocaleDateString(lang(), { month: 'short' })), h('span', null, opens('bookings', [...coming, ...late], b, b.title), h('small', null, [when(b.starts), length(b.minutes)].filter(Boolean).join(', '))), h(`span.st.${b.state}`, null, t(b.status)), buttons === true && change(b));
  const from = f => [f.who === 'agency' ? t('From us') : t('From you'), f.form].filter(Boolean).join(', ');
  /** What waits for them, most pressing first. */
  const news = () => [L.unread > 0 && { name: 'chat', hot: true, title: L.unread === 1 ? t('1 new message') : t('{n} new messages', { n: L.unread }), text: L.list.findLast(m => m.fresh).text, href: pageOf('messages'), label: 'Read' },
    ...me.library.filter(g => g.status === 'changes').map(g => ({ name: 'form', hot: true, title: g.title, text: t('We asked for a few changes'), go: () => act.start(g), label: 'Open' })),
    ...me.library.filter(g => ['invited', 'draft'].includes(g.status)).map(g => ({ name: g.kind === 'guide' ? 'play' : 'form', title: g.title, text: g.status === 'invited' ? t('Sent to you, not started yet') : t('{done} of {n} parts done', { done: g.done.length, n: g.sections.length }), go: () => act.start(g), label: g.status === 'invited' ? 'Start' : 'Continue' })),
    ...coming.slice(0, 2).map(b => ({ name: 'cal', title: b.title, text: `${when(b.starts)}, ${t(b.status)}`, href: pageOf('bookings'), label: 'Open' }))].filter(Boolean);
  /** What happened lately, from both sides, newest first. */
  const lately = () => [...L.list.map(m => ({ name: 'chat', at: m.at, title: m.kind === 'client' ? t('You wrote') : t('We wrote'), text: m.text, href: pageOf('messages') })), ...me.files.map(f => ({ name: 'clip', at: f.created, title: f.name, text: from(f), href: pageOf('files') })), ...me.payments.map(p => ({ name: 'card', at: p.at, title: p.amount, text: t(p.status), href: pageOf('payments') })),
    ...me.library.filter(g => g.submitted).map(g => ({ name: g.kind === 'guide' ? 'play' : 'form', at: g.submitted, title: g.title, text: t(g.kind === 'guide' ? 'Finished' : 'Submitted'), href: act.link(g) }))].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
  const newsList = (list, after) => h('ul.news', null, list.map(x => h(x.hot ? 'li.hot' : 'li', null, icon(x.name), h('span', null, h('strong', null, x.title), h('small', null, x.text)), x.go ? h('button.btn', { type: 'button', 'aria-label': `${t(x.label)}: ${x.title}`, onclick: () => { after?.(); x.go(); } }, t(x.label)) : x.href && h('a.btn', { href: x.href, 'aria-label': `${t(x.label)}: ${x.title}`, onclick: after }, t(x.label)))));
  /** Everything that happened, by day, for the picture of the last two weeks. */
  const happened = () => [...L.list.map(m => m.at), ...me.files.map(f => f.created), ...me.payments.map(p => p.at), ...me.library.flatMap(g => [g.submitted, g.token && g.updated])].filter(Boolean).map(at => new Date(at).toDateString());
  const dashboard = () => {
    const box = h('div.dashboard'), open = g => g.token && !g.finished, mine = me.library.filter(g => g.token), share = g => g.finished ? 100 : Math.round(g.done.length / (g.sections.length || 1) * 100), parts = mine.reduce((a, g) => a + (g.sections.length || 1), 0), ready = mine.reduce((a, g) => a + (g.finished ? g.sections.length || 1 : g.done.length), 0), pct = parts ? Math.round(ready / parts * 100) : 0;
    const next = mine.filter(open).sort((a, b) => (b.status === 'changes') - (a.status === 'changes') || String(b.updated).localeCompare(String(a.updated)))[0] ?? me.library.find(g => !g.token), week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return d; });
    return L.watch(box, () => {
      const todo = news(), last = L.list.at(-1), days = happened(), past = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 13 + i); return { d, n: days.filter(x => x === d.toDateString()).length }; }), top = Math.max(1, ...past.map(x => x.n));
      box.replaceChildren(...[
      h('section.hello', null, h('div', null, h('h1', { tabindex: -1 }, greeting), h('p', null, welcome || (todo.length ? t(todo.length === 1 ? 'One thing is waiting for you.' : '{n} things are waiting for you.', { n: todo.length }) : t('You are all caught up.'))),
        next && h('div.nextstep', null, next.cover && h('span.cover', { 'aria-hidden': 'true', style: `background-image:url("${next.cover.replace(/["\\]/g, encodeURIComponent)}")` }), h('div', null, h('small', null, t(next.token && next.status !== 'invited' ? 'Continue where you left off' : 'Up next')), h('strong', null, next.title)), h('button.btn.primary', { type: 'button', 'aria-label': `${t(next.token && next.status !== 'invited' ? 'Continue' : 'Start')}: ${next.title}`, onclick: () => act.start(next) }, t(next.token && next.status !== 'invited' ? 'Continue' : 'Start')))),
        mine.length > 0 && h('div.overall', null, ring(pct), h('p', null, h('strong', null, t('Your onboarding')), t('{done} of {n} parts done', { done: ready, n: parts })))),
      mine.length > 0 && h('section.card', null, head(t('Your path')), h('ol.path', null, [...mine].reverse().map(g => h('li', { class: g.finished ? 'ok' : g === next ? 'now' : null }, h('a', { href: act.link(g) }, ring(share(g), 58, 5), h('span', null, h('strong', null, g.title), h('small', null, t(g.finished ? STATUS[g.status] : g.status === 'invited' ? 'Not started' : 'In progress')))))))),
      h('div.dashcols', null, h('div', null, h('section.card', null, head(t('Needs your attention')), todo.length ? newsList(todo) : h('p.notetext', null, t('You are all caught up.'))),
        guides.length > 0 && h('section', null, head(t('Your visual onboarding'), more('guides')), guideCards([...guides].sort((a, b) => !!open(b) - !!open(a)).slice(0, 2), { ...act, shelf: null })),
        forms.length > 0 && h('section', null, head(t('Your forms'), more('forms')), formTable([...forms].sort((a, b) => !!open(b) - !!open(a)).slice(0, 5), { ...act, shelf: null })), !me.library.length && h('section.card', null, h('p.notetext', null, t('Nothing here yet.')))),
      h('div', null, h('section.card', null, head(t('Your week'), more('bookings')), h('div.weekstrip', null, week.map((d, i) => { const here = coming.filter(b => new Date(b.starts).toDateString() === d.toDateString()); return h('div', { class: [i === 0 && 'today', here.length && 'has'].filter(Boolean).join(' ') || null, title: here.map(b => `${b.title}, ${when(b.starts)}`).join('\n') || null }, h('small', null, d.toLocaleDateString(lang(), { weekday: 'short' })), h('b', null, d.getDate()), h('i', { 'aria-hidden': 'true' })); })), coming.length ? h('ul.rows', null, coming.slice(0, 3).map(b => bookingRow(b))) : h('p.notetext', null, t('Nothing planned.')), bookTool()),
        h('section.card', null, head(t('Messages'), more('messages')), last ? h('a.lastmsg', { href: pageOf('messages') }, h('small', null, `${last.kind === 'client' ? t('You') : C.def.design.brand || t('Us')}, ${when(last.at)}`), last.text) : h('p.notetext', null, t('No messages yet. Ask us anything.')), pageOf('messages') && h('a.btn', { href: pageOf('messages') }, icon('chat'), t(last?.kind === 'agency' ? 'Answer' : 'Write to us'))),
        h('section.card', null, head(t('Your files'), more('files')), me.files.length ? h('ul.rows', null, me.files.slice(0, 4).map(f => h('li', null, h('span', null, opens('files', me.files, f, f.name), h('small', null, from(f)))))) : h('p.notetext', null, t('No files yet.'))),
        lately().length > 0 && h('section.card', null, head(t('Recent activity')), h('div.pulse', { role: 'img', 'aria-label': t('{n} things happened in the last two weeks', { n: past.reduce((a, x) => a + x.n, 0) }) }, past.map(x => h('i', { style: `height:${x.n ? 18 + x.n / top * 82 : 6}%`, class: x.n ? null : 'none', title: `${x.d.toLocaleDateString(lang(), { day: 'numeric', month: 'short' })}: ${x.n}` }))), h('ul.news.lately', null, lately().map(x => h('li', null, icon(x.name), h('span', null, x.href ? h('a', { href: x.href }, x.title) : h('strong', null, x.title), h('small', null, x.text)), h('time', { datetime: x.at }, when(x.at))))))))].filter(Boolean));
    });
  };
  const upload = async (list, folder) => {
    for (const file of [...list]) {
      if (file.size > me.maxUpload) { toast(t('{file} is larger than {n} MB.', { file: file.name, n: Math.round(me.maxUpload / 1048576) }), true); continue; }
      const note = toast(t('Uploading {file}', { file: file.name }), false, true);
      try { const f = await api('POST', '/api/portal/attach', null, file); if (folder) FS.put('f:' + f.id, folder); toast(t('{file} uploaded', { file: file.name })); } catch (e) { toast(t('{file} did not upload. {why}', { file: file.name, why: e.message }), true); } finally { note.remove(); }
    }
    await home(true);
  };
  const send = h('input.vh', { type: 'file', id: 'sendfile', multiple: true, onchange: async () => { const list = [...send.files]; send.value = ''; await upload(list, box1); } });
  /** Their files by folder and type. Files from the computer can be dropped anywhere on it, also straight onto a folder. */
  const fileShelf = () => {
    const out = h('div.fileshelf', { ondragover: e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); out.classList.add('over'); } }, ondragleave: e => { if (!out.contains(e.relatedTarget)) out.classList.remove('over'); }, ondrop: e => { if (!e.dataTransfer.files.length) return; e.preventDefault(); out.classList.remove('over'); upload(e.dataTransfer.files, e.target.closest('[data-folder]')?.dataset.folder ?? box1); } });
    redrawFiles = () => {
      if (box1 && !FS.folders.includes(box1)) box1 = '';
      const here = me.files.filter(f => FS.of('f:' + f.id) === box1), go = x => { box1 = x; redrawFiles(); };
      out.replaceChildren(...[box1 ? [crumbs([[t('Files'), () => go('')], [box1]]), h('div.foldertools', null, h('span.muted', null, t('Your own folder. Only you see it.')), h('button.btn', { type: 'button', onclick: () => FS.rename(box1, x => { box1 = x; }) }, t('Rename')), h('button.btn', { type: 'button', onclick: () => FS.remove(box1, () => { box1 = ''; }) }, t('Delete folder')))]
        : h('div.dirgrid', null, FS.folders.map(x => { const n = me.files.filter(f => FS.of('f:' + f.id) === x).length; return h('button.dir.own', { type: 'button', 'data-folder': x, onclick: () => go(x), ...FS.drop(x) }, h('strong', null, icon('folder'), x), h('small', null, n ? t(n === 1 ? '1 file' : '{n} files', { n }) : t('Empty. Drag something here.'))); }), h('button.dir.add', { type: 'button', onclick: () => FS.add() }, h('strong', null, icon('plus'), t('New folder')))),
        here.length ? fileLibrary(here, from, f => h('span.filetools', null, h('button.btn.small', { type: 'button', 'aria-label': `${t('Details')}: ${f.name}`, onclick: () => peek('files', here, f) }, t('Details')), FS.move('f:' + f.id, f.name)), '', f => FS.drag('f:' + f.id)) : h('p.notetext.dropnote', null, icon('up'), t(me.files.length ? 'Nothing here. Drop files here, or move some in.' : 'No files yet. Drop them here, or press Send us files.'))].flat().filter(Boolean));
    };
    redrawFiles(); return out;
  };
  const BLOCKS = {
    dashboard,
    library: x => shelfOf(x || t('Library'), me.library),
    guides: x => shelfOf(x || t('Your visual onboarding'), guides),
    forms: x => shelfOf(x || t('Your forms'), has('guides') ? forms : me.library),
    messages: x => h('section.card', null, h('h2', null, x || t('Messages')), L.box()),
    bookings: x => h('div.bookpage', null, h('section.card', null, h('h2', null, t('Pick a time')), booking({ url: '/api/portal/book', mine: coming, done: async () => { toast(t('Sent. You see it in the calendar.')); await home(true); } })), h('section.card', null, head(x || t('Your bookings')), coming.length ? h('ul.rows', null, coming.map(b => bookingRow(b, true))) : h('p.notetext', null, t('Nothing planned.')), late.length > 0 && [h('h3', { style: 'margin-top:26px' }, t('Earlier')), h('ul.rows', null, late.map(b => bookingRow(b)))])),
    payments: x => card(x || t('Your payments'), me.payments.map(p => h('li', null, h('span', null, opens('payments', me.payments, p, p.amount), h('small', null, [p.form, when(p.at)].filter(Boolean).join(', '))), payState(p))), t('No payments yet.')),
    files: x => h('section.card', null, head(x || t('Your files'), h('span', null, send, h('label.btn.primary', { for: 'sendfile' }, icon('up'), t('Send us files')))), fileShelf()),
    profile: x => h('div.mydetails', null, h('section.card.idcard', null, h('span.initials', { 'aria-hidden': 'true' }, (me.name || me.email).slice(0, 2).toUpperCase()), h('div', null, h('h2', null, me.name || x || t('Your details')), h('p.muted', null, [about['Job title'], me.company].filter(Boolean).join(', ') || me.email)), h('div.complete', null, ring(Math.round(filled / (DETAILS.length + 3) * 100), 74, 6), h('small', null, t('Details filled in')))), details(), password(), assistantsPanel('client')),
  };
  const ICONS = { dashboard: 'home', library: 'list', guides: 'play', forms: 'form', messages: 'chat', bookings: 'cal', payments: 'card', files: 'clip', profile: 'user' };
  const bye = async () => { try { await api('POST', '/api/portal/logout'); } catch { /* already signed out */ } L.stop(); L = null; onhashchange = null; document.title = C.def.design.brand; signIn(); };
  const draw = stay => {
    const [, what, rest] = /^(open|in)\/(.+)$/.exec(decodeURIComponent(location.hash.slice(1))) ?? [], item = what === 'open' && me.library.find(g => (g.token ?? g.slug) === rest);
    const now = item ? shelf(item) : what === 'in' && shown.find(p => p.id === rest.split('/')[0]) || (shown.find(p => p.id === location.hash.slice(1)) ?? shown[0]), client = { name: first, company: me.company };
    dir = what === 'in' ? rest.slice(rest.indexOf('/') + 1) : '';
    const link = (p, name) => h('a', { href: '#' + p.id, 'aria-current': p === now ? 'page' : null }, icon(name), h('span', null, t(p.title)));
    const nav = h('nav.side', { id: 'pages', 'aria-label': t('Pages'), onclick: e => { if (e.target.closest('a')) nav.classList.remove('open'); } }, h('p.whoami', null, h('span.initials', { 'aria-hidden': 'true' }, (me.name || me.email).slice(0, 2).toUpperCase()), h('span', null, h('strong', null, me.name || me.email), h('small', null, me.company || me.email))),
      h('div.sidenav', null, shown.map(p => { const type = p.blocks.find(b => ICONS[b.type])?.type, a = link(p, ICONS[type] ?? 'text'); return type === 'messages' ? L.watch(a, () => { a.querySelector('.bubble')?.remove(); if (L.unread) a.append(h('b.bubble', null, L.unread)); }) : a; }), me.menu.map(p => h('a', { href: page('p', p.slug) }, icon('text'), h('span', null, p.title))), h('button', { type: 'button', onclick: bye }, icon('out'), h('span', null, t('Sign out')))));
    const primary = [shown[0], ...['guides', 'library', 'forms', 'messages', 'bookings'].map(k => shown.find(p => p.blocks.some(b => b.type === k)))].filter((p, i, a) => p && a.indexOf(p) === i).slice(0, 4), short = p => { const type = p.blocks.find(b => ICONS[b.type])?.type, a = link(p, ICONS[type] ?? 'text'); if (type === 'dashboard') a.querySelector('span').textContent = t('Home'); if (type === 'guides') a.querySelector('span').textContent = t('Lessons'); a.title = t(p.title); return a; };
    nav.bar = h('nav.tabbar', { 'aria-label': t('Pages') }, primary.map(p => { const a = short(p); return p.blocks.some(b => b.type === 'messages') ? L.watch(a, () => { a.querySelector('.bubble')?.remove(); if (L.unread) a.append(h('b.bubble', null, L.unread)); }) : a; }), h('button', { type: 'button', 'aria-controls': 'pages', 'aria-expanded': 'false', onclick: e => e.currentTarget.setAttribute('aria-expanded', String(nav.classList.toggle('open'))) }, icon('more'), h('span', null, t('More'))));
    nav.addEventListener('keydown', e => { if (e.key === 'Escape') { nav.classList.remove('open'); nav.bar.lastChild.setAttribute('aria-expanded', 'false'); nav.bar.lastChild.focus(); } });
    nav.bar.addEventListener('click', e => { if (e.target.closest('a')) { nav.classList.remove('open'); nav.bar.lastChild.setAttribute('aria-expanded', 'false'); } });
    const bell = tool('bell', t('Notifications'), () => { const list = news(), d = dialog(t('Notifications'), list.length ? newsList(list, () => d.close()) : h('p.notetext', null, t('You are all caught up.')), [alertsButton()].filter(Boolean)); });
    L.watch(bell, () => { const n = news().filter(x => x.hot).length; bell.querySelector('.bubble')?.remove(); if (n) bell.append(h('b.bubble', null, n)); bell.setAttribute('aria-label', n ? `${t('Notifications')}, ${t('{n} new', { n })}` : t('Notifications')); });
    const tools = [bell, tool('cal', t('Book a time'), () => askTime('/api/portal/book', false, () => home(true)))], top = scrollY, home0 = [t(shown[0].title), '#' + shown[0].id];
    if (item) { scrollTo(0, 0); return render(nav, tools, crumbs([home0, now !== shown[0] && [t(now.title), '#' + now.id], ...(item.folder ? item.folder.split('/') : []).map((x, i, a) => [x, `#in/${now.id}/${encodeURIComponent(a.slice(0, i + 1).join('/'))}`]), [item.title]]), itemPage(item, act)); }
    render(nav, tools, now !== shown[0] && crumbs([home0, [t(now.title)]]),
      now.blocks.some(b => b.type === 'dashboard') ? null : now === shown[0] ? [title(greeting), welcome && h('p.lead', { style: 'margin:-20px 0 30px;white-space:pre-line' }, welcome)] : title(t(now.title)),
      inLines(now.blocks, b => { if (BLOCKS[b.type]) return BLOCKS[b.type](b.label); const [el] = content([b], { client, widgets }); return el && (b.type === 'banner' ? el : h('section.card', null, el)); }));
    app.querySelector('.page').classList.toggle('solo', now !== shown[0] && now.blocks.length === 1); // the page's title already says it
    if (stay === true) scrollTo(0, top);
  };
  onhashchange = () => { draw(); scrollTo(0, 0); }; draw(quietly);
}

async function start() { try {
  document.documentElement.dataset.mode ||= modeOf(); // the waiting picture is already light or dark
  C = await api('GET', '/api/portal/config' + query);
  setLang(C.language); document.documentElement.lang = lang();
  theme(document.documentElement, C.def.design);
  document.title = C.def.design.brand;
  addEventListener('hashchange', () => { if (/^#set=/.test(location.hash)) location.reload(); }); // a password link opened while the portal is already open
  const token = /^#set=([\w-]+)/.exec(location.hash)?.[1];
  token ? choose(token) : await home();
} catch (e) { app.replaceChildren(h('main', null, h('div.page', null, h('h1', null, e.message), h('div.go', null, h('button.btn.primary', { type: 'button', onclick: () => location.reload() }, t('Try again')))))); } }
if (trying) window.tryAgain = start; // called after every change in the Portal Builder
if (framed) outOfFrame(); else await start();
