// The sign-in window: where Claude, ChatGPT or Codex sends you to allow it, and where Airtable and Google send you back to.
import { h, api, theme, kept, keep, framed, outOfFrame } from './ui.js';
import { t, setLang, lang } from './lang.js';
import { brand } from './parts.js';
import { page } from './site.js';

const app = document.getElementById('app'), q = Object.fromEntries(new URLSearchParams(location.search));
let C = { def: { design: {} } };
const draw = (...content) => app.replaceChildren(h('main.connect', null, h('div.brand', null, brand(C.def.design)), h('section.card.stack', null, content)));
const quiet = (label, fn) => h('button.clear', { type: 'button', onclick: fn }, label);
const say = (title, text) => draw(h('h1', null, title), h('p', { role: 'status' }, text));

/** Back from Airtable or Google: tells the admin window, then closes. */
function back() {
  const name = { airtable: 'Airtable', google: 'Google Sheets' }[q.done];
  new BroadcastChannel('signin').postMessage(name ? { done: q.done } : { error: q.error });
  if (name) { say(`${name} is connected`, 'You can close this window.'); setTimeout(() => window.close(), 1200); } else say('Not connected', q.error);
}
function signIn(wish, as, note) {
  const err = h('p.err', { role: 'alert' }, note), field = (id, label, type, auto) => h('div.q', null, h('label', { for: id }, label), h('input', { id, name: id, type, autocomplete: auto, required: true }));
  draw(h('h1', null, t('Sign in')), h('p', null, t('{name} wants to help with your forms. Sign in to go on.').replace('{name}', wish.name)), h('form.stack', { onsubmit: async e => {
    e.preventDefault(); const b = e.target.querySelector('.primary'); b.disabled = true; err.textContent = '';
    try { await api('POST', as === 'team' ? '/api/login' : '/api/portal/login', Object.fromEntries(new FormData(e.target))); await ask(wish, as); } catch (x) { err.textContent = x.message; } finally { b.disabled = false; }
  } }, field('email', t('Email'), as === 'team' ? 'text' : 'email', 'username'), field('password', t('Password'), 'password', 'current-password'), err, h('button.btn.primary', null, t('Sign in'))),
  h('div.row', null, quiet(t(as === 'team' ? 'I am a client' : 'I work here'), () => ask(wish, as === 'team' ? 'client' : 'team')), as !== 'team' && h('a', { href: page('portal'), target: '_blank', rel: 'noopener' }, t('No password yet? Open the portal'))));
}
async function ask(wish, as) {
  if (!kept(as === 'team' ? 'session' : 'client')) return signIn(wish, as);
  let me; try { me = await api('GET', '/api/assistants?as=' + as); } catch (e) { if (e.status !== 401) throw e; keep(as === 'team' ? 'session' : 'client'); return signIn(wish, as); }
  const answer = yes => async e => { e.target.disabled = true; try { location.replace((await api('POST', '/api/oauth/allow', { ...q, as, allow: yes })).to); } catch (x) { say(t('That did not work'), x.message); } };
  const li = x => h('li', null, x);
  draw(h('h1', null, t('Allow {name}?').replace('{name}', wish.name)), h('p', null, t('You are signed in as'), ' ', h('strong', null, me.email), '.'), h('p', null, t('The key goes to'), ' ', h('strong', null, wish.where), '.'),
    h('div', null, h('h3', null, t('It can')), h('ul', null, li(t(as === 'team' ? 'Read the forms clients still have open, with their answers' : 'Read your open forms and the answers in them')), li(t('Fill in answers that are still empty')), as === 'team' && me.admin && li('Make draft forms, and import answers and contacts')), h('h3', null, t('It cannot')), h('ul', null, li(t('Change what you wrote, agree to anything, sign, or send a form in')), li(t('See your password'))), h('p.muted', null, t('You can end this at any time where you connected it.'))),
    h('div.go', null, h('button.btn', { type: 'button', onclick: answer(false) }, t('Do not allow')), h('button.btn.primary', { type: 'button', onclick: answer(true) }, t('Allow'))),
    h('div.row', null, quiet(t('Use another account'), () => signIn(wish, as)), quiet(t(as === 'team' ? 'I am a client' : 'I work here'), () => ask(wish, as === 'team' ? 'client' : 'team'))));
}
async function start() {
  C = await api('GET', '/api/portal/config'); setLang(C.language); document.documentElement.lang = lang(); theme(document.documentElement, C.def.design);
  if (q.done || (q.error && !q.client_id)) return back();
  if (!q.client_id) return say(t('Nothing to connect'), t('Open this window from Claude, ChatGPT or Codex.'));
  const wish = await api('POST', '/api/oauth/check', q);
  await ask(wish, kept('session') && !kept('client') ? 'team' : 'client');
}
// Never inside another site: a page laid over it could steal the click on Allow
if (framed) outOfFrame(); else start().catch(e => say(t('That did not work'), e.message));
