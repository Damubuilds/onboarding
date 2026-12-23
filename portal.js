// The client's own area: sign in, forms, payments, files and details.
import { h, api, toast, theme, size, when, fileUrl, trying, crumbs, inLines } from './ui.js';
import { thread, composer, content } from './messages.js';
import { headerBar, footerBar, brand } from './parts.js';
import { t, setLang, lang } from './lang.js';
import { key, page } from './site.js';
import { catalogue, itemPage, length } from './course.js';

const app = document.getElementById('app');
let C; // how this portal looks
const slug = key(), query = slug ? '?portal=' + encodeURIComponent(slug) : '';

const field = (label, name, type = 'text', auto, value, extra) => h('div.q', null, h('label', { for: name }, label), extra?.help && h('p.help', null, extra.help), h('input', { id: name, name, type, autocomplete: auto, value, required: extra?.required, minlength: extra?.min }));
const title = text => h('header', null, h('h1', { tabindex: -1 }, text));
function render(actions, ...body) {
  const p = C.parts;
  app.replaceChildren(...[p.header && headerBar(p.header), (!p.header || actions) && h('div.top', null, !p.header && h('div.brand', null, brand(C.def.design)), h('span.grow'), actions), h('main', null, h('div.page', null, body)), p.footer && footerBar(p.footer)].filter(Boolean));
  if (!trying) app.querySelector('h1')?.focus({ preventScroll: true }); // the builder keeps the cursor while you type
}
function form(heading, fields, label, send, ...more) {
  const lead = C.def.signIn && h('p.lead', { style: 'margin:-20px 0 30px;white-space:pre-line' }, C.def.signIn);
  const err = h('p.err', { role: 'alert' });
  render(null, title(heading), lead, h('form.card.q', { onsubmit: async e => {
    e.preventDefault();
    const b = e.target.querySelector('.primary'); b.disabled = true; err.textContent = '';
    try { await send(Object.fromEntries(new FormData(e.target))); } catch (x) { err.textContent = x.message; } finally { b.disabled = false; }
  } }, fields, err, h('div.go', null, more, h('button.btn.primary', null, label))), C.support && h('p.help', { style: 'margin-top:18px' }, h('a', { href: 'mailto:' + C.support }, C.support)));
}
const quiet = (label, fn) => h('button.clear', { type: 'button', onclick: fn }, label);

const signIn = sent => form(t('Sign in'), [sent && h('p.notetext', { role: 'status' }, sent), field(t('Email'), 'email', 'email', 'username', '', { required: true }), field(t('Password'), 'password', 'password', 'current-password', '', { required: true })], t('Sign in'),
  async v => { await api('POST', '/api/portal/login', v); await home(); }, C.canEmail && quiet(t('Forgot your password?'), () => ask(false)), C.canEmail && C.register && quiet(t('Create an account'), () => ask(true)));
const ask = isNew => form(t(isNew ? 'Create an account' : 'Forgot your password?'), [isNew && field(t('Name'), 'name', 'text', 'name', '', { required: true }), field(t('Email'), 'email', 'email', 'email', '', { required: true }), isNew && field(t('Company'), 'company', 'text', 'organization')], t('Email me a link'),
  async v => { await api('POST', '/api/portal/link', v); signIn(t('Check your email. If the address is right, a link is on its way.')); }, quiet(t('Back to sign in'), () => signIn()));
const choose = token => form(t('Choose a password'), [field(t('New password'), 'password', 'password', 'new-password', '', { required: true, min: 10, help: t('At least 10 characters') })], t('Save password'),
  async v => { await api('POST', '/api/portal/password', { token, ...v }); history.replaceState(null, '', location.pathname + location.search); await home(); }, quiet(t('Back to sign in'), () => signIn()));

async function home() {
  let me;
  try { me = await api('GET', '/api/portal/me' + query); } catch (e) { if (e.status === 401) return signIn(); throw e; }
  try { const next = !trying && sessionStorage.getItem('next'); if (next) { sessionStorage.removeItem('next'); return location.replace(page('p', next)); } } catch { /* private mode */ }
  const card = (heading, rows, none) => h('section.card', null, h('h2', null, heading), rows.length ? h('ul.rows', null, rows) : h('p.notetext', null, none));
  const details = h('form', { onsubmit: async e => { e.preventDefault(); try { await api('PUT', '/api/portal/me', Object.fromEntries(new FormData(details))); toast(t('Details saved')); await home(); } catch (x) { toast(x.message, true); } } },
    h('div.two', null, field(t('Name'), 'name', 'text', 'name', me.name, { required: true }), field(t('Company'), 'company', 'text', 'organization', me.company), field(t('Phone'), 'phone', 'tel', 'tel', me.phone)),
    h('p.help', { style: 'margin:24px 0 12px' }, t('Leave the password empty to keep the current one.')), h('div.two', null, field(t('Current password'), 'current', 'password', 'current-password'), field(t('New password'), 'password', 'password', 'new-password', '', { min: 10 })), h('div.go', null, h('button.btn.primary', null, t('Save details'))));
  const first = me.name.split(' ')[0] || me.email, { title: hello, welcome, pages, widgets } = me.portal;
  const has = type => pages.some(p => p.blocks.some(b => b.type === type)), guides = me.library.filter(g => g.kind === 'guide'), shown = pages.filter(p => p.id !== 'guides' || guides.length);
  const shelf = g => shown.find(p => p.blocks.some(b => ['library', g.kind === 'guide' ? 'guides' : 'forms'].includes(b.type))) ?? shown.find(p => p.blocks.some(b => b.type === 'forms')) ?? shown[0]; // the page that lists this item
  const act = { link: g => '#open/' + (g.token ?? g.slug), async start(g) { try {
    if (trying) throw new Error('This is a preview. In the real portal this opens it.');
    const token = g.token ?? (!g.anonymous && (await api('POST', '/api/portal/start', { slug: g.slug })).token);
    try { sessionStorage.setItem('library', JSON.stringify({ key: token || g.slug, href: `${location.href.split('#')[0]}#`, list: shelf(g).id, folder: g.folder })); } catch { /* private mode: no way back in the trail */ }
    location.href = token ? page('r', token) : page(g.kind === 'guide' ? 'c' : 'f', g.slug);
  } catch (e) { toast(e.message, true); } } };
  let dir = '';
  const shelfOf = (heading, items) => h('section', null, h('h2', { style: 'margin-bottom:16px' }, heading), items.length ? catalogue(items, act, dir) : h('p.notetext', null, t('Nothing here yet.')));
  const BLOCKS = {
    library: x => shelfOf(x || t('Library'), me.library),
    guides: x => shelfOf(x || t('Your visual onboarding'), guides),
    forms: x => shelfOf(x || t('Your forms'), has('guides') ? me.library.filter(g => g.kind !== 'guide') : me.library),
    messages: x => h('section.card', null, h('h2', null, x || t('Messages')), thread(me.messages, C.def.design.brand), composer(async text => { await api('POST', '/api/portal/message', { text }); await home(); })),
    bookings: x => me.bookings.length > 0 && card(x || t('Your bookings'), me.bookings.map(b => h('li', null, h('span', null, b.title, h('small', null, [when(b.starts), length(b.minutes)].filter(Boolean).join(', '))), h('span', null, t(b.status))))),
    payments: x => card(x || t('Your payments'), me.payments.map(p => h('li', null, h('span', null, p.amount, h('small', null, when(p.at))), h('span', null, t(p.status)))), t('No payments yet.')),
    files: x => card(x || t('Your files'), me.files.map(f => h('li', null, h('a', { href: fileUrl(f.id, f.token), target: '_blank', rel: 'noopener' }, f.name), h('span', null, size(f.size)))), t('No files yet.')),
    profile: x => h('section.card', null, h('h2', null, x || t('Your details')), h('p', { style: 'margin-bottom:16px' }, me.email), details),
  };
  const draw = () => {
    const [, what, rest] = /^(open|in)\/(.+)$/.exec(decodeURIComponent(location.hash.slice(1))) ?? [], item = what === 'open' && me.library.find(g => (g.token ?? g.slug) === rest);
    const now = item ? shelf(item) : what === 'in' && shown.find(p => p.id === rest.split('/')[0]) || (shown.find(p => p.id === location.hash.slice(1)) ?? shown[0]), client = { name: first, company: me.company }, nav = shown.length + me.menu.length > 1 && h('nav.portalnav', { 'aria-label': t('Pages') }, shown.map(p => h('a', { href: '#' + p.id, 'aria-current': p === now ? 'page' : null }, t(p.title))), me.menu.map(p => h('a', { href: page('p', p.slug) }, p.title)));
    dir = what === 'in' ? rest.slice(rest.indexOf('/') + 1) : '';
    const out = h('button.btn', { type: 'button', onclick: async () => { try { await api('POST', '/api/portal/logout'); } catch { /* already signed out */ } onhashchange = null; signIn(); } }, t('Sign out'));
    if (item) { scrollTo(0, 0); return render(out, nav, crumbs([[t('Library'), '#' + now.id], ...(item.folder ? item.folder.split('/') : []).map((x, i, a) => [x, `#in/${now.id}/${encodeURIComponent(a.slice(0, i + 1).join('/'))}`]), [item.title]]), itemPage(item, act)); }
    render(out, now !== shown[0] && crumbs([[t(shown[0].title), '#' + shown[0].id], [t(now.title)]]),
      now === shown[0] ? [title(hello === 'Welcome, {name}' ? t('Welcome, {name}', { name: first }) : hello.replace('{name}', first)), welcome && h('p.lead', { style: 'margin:-20px 0 30px;white-space:pre-line' }, welcome)] : title(t(now.title)),
      nav, inLines(now.blocks, b => { if (BLOCKS[b.type]) return BLOCKS[b.type](b.label); const [el] = content([b], { client, widgets }); return el && (b.type === 'banner' ? el : h('section.card', null, el)); }));
  };
  onhashchange = draw; draw();
}

async function start() { try {
  C = await api('GET', '/api/portal/config' + query);
  setLang(C.language); document.documentElement.lang = lang();
  theme(document.documentElement, C.def.design);
  document.title = C.def.design.brand;
  addEventListener('hashchange', () => { if (/^#set=/.test(location.hash)) location.reload(); }); // a password link opened while the portal is already open
  const token = /^#set=([\w-]+)/.exec(location.hash)?.[1];
  token ? choose(token) : await home();
} catch (e) { app.replaceChildren(h('main', null, h('div.page', null, h('h1', null, e.message), h('div.go', null, h('button.btn.primary', { type: 'button', onclick: () => location.reload() }, t('Try again')))))); } }
if (trying) window.tryAgain = start; // called after every change in the Portal Builder
await start();
