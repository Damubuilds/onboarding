// The client's own area: sign in, forms, payments, files and details.
import { h, api, toast, theme, size, when, fileUrl } from './ui.js';
import { STATUS, EDITABLE } from './rules.js';
import { headerBar, footerBar, widgetBox, brand } from './parts.js';
import { t, setLang, lang } from './lang.js';
import { key } from './site.js';

const app = document.getElementById('app');
let C; // how this portal looks and what it shows

const field = (label, name, type = 'text', auto, value, extra) => h('div.q', null, h('label', { for: name }, label), extra?.help && h('p.help', null, extra.help), h('input', { id: name, name, type, autocomplete: auto, value, required: extra?.required, minlength: extra?.min }));
const title = text => h('header', null, h('h1', { tabindex: -1 }, text));
function render(actions, ...body) {
  const p = C.parts;
  app.replaceChildren(...[p.header && headerBar(p.header), (!p.header || actions) && h('div.top', null, !p.header && h('div.brand', null, brand(C.def.design)), h('span.grow'), actions), h('main', null, h('div.page', null, body)), p.footer && footerBar(p.footer)].filter(Boolean));
  app.querySelector('h1')?.focus({ preventScroll: true });
}
function form(heading, fields, label, send, ...more) {
  const err = h('p.err', { role: 'alert' });
  render(null, title(heading), h('form.card.q', { onsubmit: async e => {
    e.preventDefault();
    const b = e.target.querySelector('.primary'); b.disabled = true; err.textContent = '';
    try { await send(Object.fromEntries(new FormData(e.target))); } catch (x) { err.textContent = x.message; } finally { b.disabled = false; }
  } }, fields, err, h('div.go', null, more, h('button.btn.primary', null, label))), C.support && h('p.help', { style: 'margin-top:18px' }, h('a', { href: 'mailto:' + C.support }, C.support)));
}
const quiet = (label, fn) => h('button.clear', { type: 'button', onclick: fn }, label);

const signIn = () => form(t('Sign in'), [field(t('Email'), 'email', 'email', 'username', '', { required: true }), field(t('Password'), 'password', 'password', 'current-password', '', { required: true })], t('Sign in'),
  async v => { await api('POST', '/api/portal/login', v); await home(); }, C.canEmail && quiet(t('Forgot your password?'), () => ask(false)), C.canEmail && C.register && quiet(t('Create an account'), () => ask(true)));
const ask = isNew => form(t(isNew ? 'Create an account' : 'Forgot your password?'), [isNew && field(t('Name'), 'name', 'text', 'name', '', { required: true }), field(t('Email'), 'email', 'email', 'email', '', { required: true }), isNew && field(t('Company'), 'company', 'text', 'organization')], t('Email me a link'),
  async v => { await api('POST', '/api/portal/link', v); toast(t('Check your email. If the address is right, a link is on its way.')); signIn(); }, quiet(t('Back to sign in'), signIn));
const choose = token => form(t('Choose a password'), [field(t('New password'), 'password', 'password', 'new-password', '', { required: true, min: 10, help: t('At least 10 characters') })], t('Save password'),
  async v => { await api('POST', '/api/portal/password', { token, ...v }); history.replaceState(null, '', location.pathname + location.search); await home(); }, quiet(t('Back to sign in'), signIn));

async function home() {
  let me;
  try { me = await api('GET', '/api/portal/me'); } catch (e) { if (e.status === 401) return signIn(); throw e; }
  const card = (heading, rows, none) => h('section.card', null, h('h2', null, heading), rows.length ? h('ul.rows', null, rows) : h('p', null, none));
  const details = h('form', { onsubmit: async e => { e.preventDefault(); try { await api('PUT', '/api/portal/me', Object.fromEntries(new FormData(details))); toast(t('Details saved')); await home(); } catch (x) { toast(x.message, true); } } },
    h('div.two', null, field(t('Name'), 'name', 'text', 'name', me.name, { required: true }), field(t('Company'), 'company', 'text', 'organization', me.company), field(t('Phone'), 'phone', 'tel', 'tel', me.phone)),
    h('p.help', { style: 'margin:24px 0 12px' }, t('Leave the password empty to keep the current one.')), h('div.two', null, field(t('Current password'), 'current', 'password', 'current-password'), field(t('New password'), 'password', 'password', 'new-password', '', { min: 10 })), h('div.go', null, h('button.btn.primary', null, t('Save details'))));
  const BLOCKS = {
    forms: () => card(t('Your forms'), me.forms.map(f => h('li', null, h('span', null, f.title, h('small', null, when(f.updated))), h('span', null, t(STATUS[f.status])), h('span', null, `${f.done}/${f.total}`), h(EDITABLE.includes(f.status) ? 'a.btn.primary' : 'a.btn', { href: '/r/' + f.token }, t(EDITABLE.includes(f.status) ? 'Continue' : 'Open')))), t('Nothing to fill in right now.')),
    payments: () => card(t('Your payments'), me.payments.map(p => h('li', null, h('span', null, p.amount, h('small', null, when(p.at))), h('span', null, t(p.status)))), t('No payments yet.')),
    files: () => card(t('Your files'), me.files.map(f => h('li', null, h('a', { href: fileUrl(f.id, f.token), target: '_blank', rel: 'noopener' }, f.name), h('span', null, size(f.size)))), t('No files yet.')),
    profile: () => h('section.card', null, h('h2', null, t('Your details')), h('p', { style: 'margin-bottom:16px' }, me.email), details),
  };
  render(h('button.btn', { type: 'button', onclick: async () => { try { await api('POST', '/api/portal/logout'); } catch { /* already signed out */ } signIn(); } }, t('Sign out')),
    title(C.def.title === 'Welcome, {name}' ? t('Welcome, {name}', { name: me.name.split(' ')[0] || me.email }) : C.def.title.replace('{name}', me.name.split(' ')[0] || me.email)), C.def.welcome && h('p.lead', { style: 'margin:-20px 0 30px;white-space:pre-line' }, C.def.welcome),
    (C.def.show ?? []).map(k => BLOCKS[k]?.()), (C.def.widgets ?? []).map(id => C.parts.widgets[id] && h('section.card', null, widgetBox(C.parts.widgets[id], id))));
}

try {
  const slug = key();
  C = await api('GET', '/api/portal/config' + (slug ? '?portal=' + encodeURIComponent(slug) : ''));
  setLang(C.language); document.documentElement.lang = lang();
  theme(document.documentElement, C.def.design);
  document.title = C.def.design.brand;
  const token = /^#set=([\w-]+)/.exec(location.hash)?.[1];
  token ? choose(token) : await home();
} catch (e) { app.replaceChildren(h('main', null, h('div.page', null, h('h1', null, e.status ? e.message : t('Check your connection, then reload the page.'))))); }
