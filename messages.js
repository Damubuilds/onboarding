// Messages between a client and the agency, drawn the same on the form, in the portal and on pages.
import { h, api, toast, when, field, textOn, inLines, icon, dialog, size, fileUrl, tool, trying, nudge, alertsOn } from './ui.js';
import { linesOf, zoneName } from './rules.js';
import { t } from './lang.js';
import { page } from './site.js';

const chip = f => h('a.filechip', { href: fileUrl(f.id, f.token), target: '_blank', rel: 'noopener' }, icon('clip'), h('span', null, f.name), h('small', null, size(f.size)));
export const thread = (list, us) => {
  if (!list.length) return h('p.notetext', { style: 'margin-bottom:18px' }, t('No messages yet. Ask us anything.'));
  const many = new Set(list.map(m => m.form)).size > 1; // which form it is about only matters when there are several
  const seen = list.findLast(m => m.kind === 'client'), told = seen?.read && seen;
  return h('ul.msgs', null, list.map(m => h(m.kind === 'client' ? 'li.me' : 'li', null, h('small', null, [m.kind === 'client' ? t('You') : us || t('Us'), when(m.at), many && m.form].filter(Boolean).join(', '), (m.fresh || m.wasNew) && h('b.newtag', null, t('New'))), m.text, m.files?.length > 0 && h('div.filechips', null, m.files.map(chip)), m === told && h('small', null, t('Seen')))));
};

/** send(text, file ids) saves it; the box is only emptied once that worked. attach(file) uploads one and gives back { id, name }. */
export function composer(send, attach, max) {
  const text = h('textarea', { id: 'msg', rows: 3, maxlength: 5000, onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.target.form.requestSubmit(); } }), list = h('div.filechips'), files = [];
  const draw = () => list.replaceChildren(...files.map(f => h('span.filechip', null, icon('clip'), h('span', null, f.name), h('button', { type: 'button', 'aria-label': `${t('Remove')} ${f.name}`, onclick: () => { files.splice(files.indexOf(f), 1); draw(); } }, '×'))));
  const pick = attach && h('input.vh', { type: 'file', id: 'msgfile', multiple: true, onchange: async () => {
    for (const file of [...pick.files]) {
      if (max && file.size > max) { toast(t('{file} is larger than {n} MB.', { file: file.name, n: Math.round(max / 1048576) }), true); continue; }
      const note = toast(t('Uploading {file}', { file: file.name }), false, true);
      try { files.push(await attach(file)); draw(); } catch (e) { toast(t('{file} did not upload. {why}', { file: file.name, why: e.message }), true); } finally { note.remove(); }
    }
    pick.value = '';
  } });
  return h('form.composer', { onsubmit: async e => {
    e.preventDefault();
    if (!text.value.trim() && !files.length) return text.focus();
    const b = e.target.querySelector('.primary'); b.disabled = true;
    try { await send(text.value, files.map(f => f.id)); text.value = ''; files.length = 0; draw(); toast(t('Message sent')); } catch (x) { toast(x.message, true); } finally { b.disabled = false; }
  } }, h('div.q', null, h('label', { for: 'msg' }, t('Write to us')), text, list), h('div.go', null, pick && h('span', null, pick, h('label.btn', { for: 'msgfile' }, icon('clip'), t('Attach files'))), h('button.btn.primary', null, t('Send message'))));
}

/** The conversation, kept up to date while the page is open. base: /api/r/TOKEN or /api/portal, which answer the same addresses. */
export function live(base, list, us, max) {
  let watchers = [], timer, stopped;
  const tell = () => { watchers = watchers.filter(w => w.el.isConnected); for (const w of watchers) w.fn(); document.title = (L.unread ? `(${L.unread}) ` : '') + document.title.replace(/^\(\d+\) /, ''); };
  const read = async () => {
    if (!L.unread || document.hidden || trying) return;
    const last = L.list.at(-1).id; for (const m of L.list) if (m.fresh) { m.fresh = false; m.wasNew = true; }
    tell(); await api('POST', base + '/read', { last }).catch(() => {}); // not recorded: it shows as new again next time
  };
  const L = {
    list, max, get unread() { return L.list.filter(m => m.fresh).length; },
    /** Runs fn now and whenever the conversation changes, as long as el is on the page. */
    watch(el, fn) { watchers.push({ el, fn }); fn(); return el; },
    async refresh() {
      const { messages } = await api('GET', base + '/messages'), added = messages.filter(m => m.fresh && !L.list.some(x => x.id === m.id)), old = new Set(L.list.filter(m => m.wasNew).map(m => m.id));
      const reads = list => list.filter(m => m.read).length; if (messages.length === L.list.length && !added.length && reads(messages) === reads(L.list)) return;
      L.list = messages.map(m => ({ ...m, wasNew: old.has(m.id) })); tell();
      if (added.length && ![...document.querySelectorAll('.convo')].some(x => x.checkVisibility())) toast(`${us || t('Us')}: ${added.at(-1).text.slice(0, 120)}`);
      if (added.length) { nudge(us || t('Us'), added.at(-1).text.slice(0, 160)); L.onnew?.(); }
    },
    /** The messages and the box to answer in. Seeing it marks them read. */
    box(before = text => text) {
      const talk = h('div', { 'aria-live': 'polite' }), out = h('div.convo', null, talk, composer(async (text, files) => { await api('POST', base + '/message', { text: before(text), files }); await L.refresh(); }, file => api('POST', base + '/attach', null, file), max));
      const eye = new IntersectionObserver(x => { if (x.some(y => y.isIntersecting)) read(); }); eye.observe(talk);
      return L.watch(out, () => { talk.replaceChildren(thread(L.list, us)); const ul = talk.querySelector('.msgs'); if (ul) requestAnimationFrame(() => { ul.scrollTop = ul.scrollHeight; }); if (out.isConnected && talk.checkVisibility()) read(); });
    },
    /** The button in the top bar, with how many are new. */
    button(open) { const b = tool('chat', t('Message us'), open); return L.watch(b, () => { b.querySelector('.bubble')?.remove(); if (L.unread) b.append(h('b.bubble', null, L.unread)); b.setAttribute('aria-label', L.unread ? `${t('Message us')}, ${t('{n} new', { n: L.unread })}` : t('Message us')); }); },
    stop() { stopped = true; clearTimeout(timer); },
  };
  const poll = async () => {
    clearTimeout(timer); if (stopped) return;
    try { if (!document.hidden || alertsOn()) await L.refresh(); } catch (e) { if ([401, 404].includes(e.status)) return; }
    if (!stopped) timer = setTimeout(poll, 15000);
  };
  if (!trying) { timer = setTimeout(poll, 15000); document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); }); }
  return L;
}

/** Asks for a time. visitor: nobody is signed in, so it also asks who they are. old: the booking to move. */
export function askTime(url, visitor, done, old) {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, now = new Date(), today = new Date(now - now.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), err = h('p.err', { role: 'alert' });
  const input = (label, name, type, extra) => h('div.q', null, h('label', { for: 'bk-' + name }, label), h('input', { id: 'bk-' + name, name, type, ...extra }));
  const box = h('form', { id: 'askTime', onsubmit: async e => {
    e.preventDefault(); const b = d.querySelector('.primary'); b.disabled = true; err.textContent = '';
    try { await api(old ? 'PUT' : 'POST', url, { ...Object.fromEntries(new FormData(box)), zone, page: document.title }); d.close(); toast(t('Request sent. We will confirm the time.')); await done?.(); }
    catch (x) { err.textContent = x.message; b.disabled = false; }
  } }, visitor && h('div.two', null, input(t('Your name'), 'name', 'text', { autocomplete: 'name', required: true }), input(t('Email'), 'email', 'email', { autocomplete: 'email', required: true })), visitor && h('input.vh', { name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' }),
  h('div.two', null, input(t('Date'), 'date', 'date', { min: today, required: true }), input(t('Time'), 'time', 'time', { required: true }), h('div.q', null, h('label', { for: 'bk-minutes' }, t('Length')), h('select', { id: 'bk-minutes', name: 'minutes', value: String(old?.minutes ?? 30) }, [15, 30, 45, 60, 90].map(n => h('option', { value: n }, t('{n} min', { n })))))),
  h('p.help', { style: 'margin-top:8px' }, t('Your own time, {zone}.', { zone: zoneName(zone) })), !old && input(t('What is it about?'), 'title', 'text', { maxlength: 120 }), h('div.q', null, h('label', { for: 'bk-notes' }, t('Anything we should prepare?')), h('textarea', { id: 'bk-notes', name: 'notes', rows: 3, maxlength: 2000 })), err);
  const d = dialog(old ? `${t('Move')}: ${old.title}` : t('Book a time'), box, [h('button.btn.primary', { form: 'askTime' }, t('Ask for this time'))]);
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
export const content = (list, ctx) => inLines(list, q => q.type === 'contact' ? h('div.q.block', null, contactForm(q)) : q.type === 'form' ? formBlock(q) : field(q, { data: {}, client: {}, ...ctx }));
const FILL = { tint: ['color-mix(in srgb, var(--primary) 9%, #fff)', '#1b1b1a'], main: ['var(--primary)', 'var(--on-primary)'], dark: ['#1b1b1a', '#fff'] };
/** The blocks of a custom page: each line its own band across the screen, which looks as its first block says. */
export function bands(list, ctx) {
  const out = [];
  for (const line of linesOf(list)) {
    const els = line.flatMap(q => content([q], ctx)), [b] = line; if (!els.length) continue;
    const own = /^#[0-9a-f]{6}$/i.test(b.fillColour ?? '') ? b.fillColour : '#f4f4f2', [back, ink] = (b.fill === 'own' ? [own, textOn(own)] : FILL[b.fill]) ?? [], inner = h(els.length > 1 ? 'div.bandin.line' : 'div.bandin', null, els);
    out.push(h(`section.band${b.wide === 'full' ? '.full' : ''}${['none', 'large'].includes(b.space) ? '.' + b.space : ''}${back ? '.fill' : ''}${b.fill === 'tint' ? '.tint' : ''}`, { style: back && `--band:${back};--ink:${ink};--muted:color-mix(in srgb,${ink} 78%,${back})` }, inner));
  }
  return out;
}
/** A link to one of your forms, or the form itself. */
export const formBlock = q => q.slug && h('div.q.block', null, q.label && h('h3', null, q.label), q.text && h('p.notetext', { style: 'margin-bottom:14px' }, q.text),
  q.inside ? h('iframe', { src: page('f', q.slug), title: q.label || t('Form'), style: 'height:900px' }) : h('a.btn.primary', { href: page('f', q.slug) }, q.buttonLabel || t('Start')));
