// Messages between a client and the agency, drawn the same on the form, in the portal and on pages.
import { h, api, toast, when, field, textOn } from './ui.js';
import { t } from './lang.js';
import { page } from './site.js';

export const thread = (list, us) => list.length ? h('ul.msgs', null, list.map(m => h(m.kind === 'client' ? 'li.me' : 'li', null, h('small', null, `${m.kind === 'client' ? t('You') : us || t('Us')}, ${when(m.at)}`), m.text)))
  : h('p.notetext', { style: 'margin-bottom:18px' }, t('No messages yet. Ask us anything.'));

/** send(text) saves it; the box is only emptied once that worked. */
export function composer(send) {
  const text = h('textarea', { id: 'msg', rows: 3, maxlength: 5000, required: true });
  return h('form', { onsubmit: async e => {
    e.preventDefault();
    const b = e.target.querySelector('.primary'); b.disabled = true;
    try { await send(text.value); text.value = ''; toast(t('Message sent')); } catch (x) { toast(x.message, true); } finally { b.disabled = false; }
  } }, h('div.q', null, h('label', { for: 'msg' }, t('Write to us')), text), h('div.go', null, h('button.btn.primary', null, t('Send message'))));
}

/** For visitors who are not signed in. What they send lands in the inbox as a new conversation. */
let made = 0; // a page can hold several of these, and each box needs its own id
export function contactForm(q) {
  const id = `c${++made}-`;
  const input = (label, name, type, auto, required) => h('div.q', null, h('label', { for: id + name }, label), h('input', { id: id + name, name, type, autocomplete: auto, required })), err = h('p.err', { role: 'alert' });
  const box = h('form.contactform', { onsubmit: async e => {
    e.preventDefault();
    const b = box.querySelector('.primary'); b.disabled = true; err.textContent = '';
    try { await api('POST', '/api/message', { ...Object.fromEntries(new FormData(box)), page: document.title }); box.replaceChildren(h('p', { role: 'status' }, t('Thank you. We have your message and will reply by email.'))); }
    catch (x) { err.textContent = x.message; b.disabled = false; }
  } }, q.label && h('h3', null, q.label), q.text && h('p.notetext', null, q.text), input(t('Your name'), 'name', 'text', 'name', true), input(t('Email'), 'email', 'email', 'email', true),
  h('div.q', null, h('label', { for: id + 'text' }, t('Your message')), h('textarea', { id: id + 'text', name: 'text', rows: 5, maxlength: 5000, required: true })),
  h('input.vh', { name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' }), // people never see this; bots fill it in
  err, h('div.go', null, h('button.btn.primary', null, t('Send message'))));
  return box;
}
/** Any content block of a page, a portal, or the start and end of a form. */
export const content = (list, ctx) => (list ?? []).map(q => q.type === 'contact' ? h('div.q.block', null, contactForm(q)) : q.type === 'form' ? formBlock(q) : field(q, { data: {}, client: {}, ...ctx }));
const FILL = { tint: ['color-mix(in srgb, var(--primary) 9%, #fff)', '#1b1b1a'], main: ['var(--primary)', 'var(--on-primary)'], dark: ['#1b1b1a', '#fff'] };
/** The blocks of a custom page: each its own band across the screen, two half-width ones side by side. */
export function bands(list, ctx) {
  const out = []; let beside = null;
  for (const b of list ?? []) {
    const [el] = content([b], ctx); if (!el) continue;
    if (beside && b.half) { beside.append(el); beside = null; continue; }
    const own = /^#[0-9a-f]{6}$/i.test(b.fillColour ?? '') ? b.fillColour : '#f4f4f2', [back, ink] = (b.fill === 'own' ? [own, textOn(own)] : FILL[b.fill]) ?? [], inner = h(b.half ? 'div.bandin.pair' : 'div.bandin', null, el);
    out.push(h(`section.band${b.wide === 'full' ? '.full' : ''}${['none', 'large'].includes(b.space) ? '.' + b.space : ''}${back ? '.fill' : ''}${b.fill === 'tint' ? '.tint' : ''}`, { style: back && `--band:${back};--ink:${ink};--muted:color-mix(in srgb,${ink} 78%,${back})` }, inner));
    beside = b.half ? inner : null;
  }
  return out;
}
/** A link to one of your forms, or the form itself. */
export const formBlock = q => q.slug && h('div.q.block', null, q.label && h('h3', null, q.label), q.text && h('p.notetext', { style: 'margin-bottom:14px' }, q.text),
  q.inside ? h('iframe', { src: page('f', q.slug), title: q.label || t('Form'), style: 'height:900px' }) : h('a.btn.primary', { href: page('f', q.slug) }, q.buttonLabel || t('Start')));
