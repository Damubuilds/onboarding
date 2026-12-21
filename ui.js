// DOM helpers and the one question renderer used by both the client portal and the builder.
import { INPUTS, fill, otherKey, answered } from './rules.js';
import { widgetBox, embedUrl } from './parts.js';
import { t } from './lang.js';
import { API, page } from './site.js';

/** h('button.btn', { onclick }, 'Save'): text is always inserted as text, never as HTML. */
export function h(tag, props, ...kids) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name);
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(x => x != null && x !== false && x !== ''));
  if (props?.value != null && name === 'select') el.value = props.value;
  return el;
}

const kept = k => { try { return localStorage.getItem(k); } catch { return null; } };
const keep = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode: signed in for this visit only */ } };
/** Your sign-in, sent by the page itself. The admin's and a client's are kept apart. */
export const signedIn = () => Object.fromEntries([['x-session', kept('session')], ['x-client', kept('client')]].filter(x => x[1]));
export async function api(method, url, body, file) {
  const res = await fetch(API + url, {
    method,
    headers: { ...(file ? { 'x-file-name': encodeURIComponent(file.name) } : { 'Content-Type': 'application/json' }), ...signedIn() },
    body: file ?? (method === 'GET' ? undefined : JSON.stringify(body ?? {})),
  });
  const out = await res.json().catch(() => ({}));
  if (url === '/api/logout' || (res.status === 401 && !url.startsWith('/api/portal'))) keep('session');
  if (url === '/api/portal/logout' || (res.status === 401 && url.startsWith('/api/portal'))) keep('client');
  if (!res.ok) throw Object.assign(new Error(out.error ?? 'The server did not answer properly.'), { status: res.status, ...out });
  if (out.session) keep('session', out.session);
  if (out.client) keep('client', out.client);
  return out;
}

export function toast(text, bad) {
  let box = document.getElementById('toasts');
  if (!box) document.body.append(box = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }));
  (document.querySelector('dialog[open]') ?? document.body).append(box); // stay above an open dialog
  const note = h(bad ? 'div.toast.bad' : 'div.toast', null, text);
  box.append(note);
  setTimeout(() => note.remove(), bad ? 7000 : 3500);
}

export function dialog(title, body, actions = []) {
  const d = h('dialog', { 'aria-label': title, onclose: () => d.remove() },
    h('header', null, h('h2', null, title), h('button.btn.quiet', { type: 'button', onclick: () => d.close() }, t('Close'))),
    h('div.body', null, body), actions.length ? h('footer', null, actions) : null);
  document.body.append(d);
  d.showModal();
  return d;
}

export const confirmBox = (title, text, label) => new Promise(done => {
  const d = dialog(title, h('p', null, text), [h('button.btn.danger', { type: 'button', onclick: () => { done(true); d.close(); } }, label)]);
  d.addEventListener('close', () => done(false));
});

export async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast(t('Link copied')); }
  catch { dialog(t('Copy this link'), h('input', { value: text, readonly: true, 'aria-label': t('Link'), onfocus: e => e.target.select() })); }
}

export const size = n => n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`;
/** The admin sets its time zone and date style here; clients see their own device's. */
export const dates = { zone: undefined, style: '' };
const ORDER = { 'MM/DD/YYYY': 'en-US', 'DD/MM/YYYY': 'en-GB', 'YYYY-MM-DD': 'en-CA' };
export function when(iso) {
  if (!iso) return '';
  const d = new Date(iso), timeZone = dates.zone || undefined;
  return ORDER[dates.style] ? `${d.toLocaleDateString(ORDER[dates.style], { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })}, ${d.toLocaleTimeString(undefined, { timeZone, timeStyle: 'short' })}` : d.toLocaleString(undefined, { timeZone, dateStyle: 'medium', timeStyle: 'short' });
}

export const FONTS = ['Inter', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Poppins', 'Raleway', 'Work Sans', 'Source Serif 4'];
export function theme(el, design) {
  const hex = /^#[0-9a-f]{6}$/i.test(design.primary) ? design.primary : '#dc2626';
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  el.style.setProperty('--primary', hex);
  el.style.setProperty('--on-primary', 1.05 / (lum + 0.05) >= 4.5 ? '#fff' : '#161616');
  if (/^#[0-9a-f]{6}$/i.test(design.background)) el.style.setProperty('--page', design.background);
  const image = safeUrl(design.backgroundImage);
  el.style.setProperty('--pageimage', image ? `url("${image.replace(/["\\]/g, encodeURIComponent)}")` : 'none');
  const font = FONTS.includes(design.font) ? design.font : 'Inter';
  el.style.setProperty('--font', `'${font}', system-ui, sans-serif`);
  el.style.setProperty('--width', `${Math.min(1200, Math.max(480, Number(design.width) || 760))}px`);
  if (!document.querySelector(`link[data-font="${font}"]`)) document.head.append(h('link', { rel: 'stylesheet', 'data-font': font, href: `https://fonts.googleapis.com/css2?family=${font.replaceAll(' ', '+')}:wght@400;500;600;700&display=swap` }));
}

/** Links people type or upload: https only, or files and pages of this site. */
export const safeUrl = u => /^https:\/\/\S+$/.test(u ?? '') ? u : /^\/files\/[\w-]+$/.test(u ?? '') ? API + u : /^\/p\/[\w-]+$/.test(u ?? '') ? page('p', u.slice(3)) : '';
export const fileUrl = (id, token) => `${API}/files/${id}${token ? '?t=' + token : ''}`;

function block(q, ctx) {
  const url = safeUrl(q.url), title = q.label || 'Content';
  const frame = (src, sandbox) => h('iframe', { src, title, loading: 'lazy', sandbox, allow: 'fullscreen; encrypted-media; picture-in-picture', style: `height:${Math.min(1500, Number(q.height) || 380)}px` });
  let body;
  if (q.type === 'group') return h('div.q.grouphead', { 'data-name': q.name }, h('h3', null, ctx.label ?? fill(q.label, ctx.data, ctx.client)), q.text && h('p.notetext', null, fill(q.text, ctx.data, ctx.client)));
  if (q.type === 'note') body = h('p.notetext', null, fill(q.text, ctx.data, ctx.client));
  else if (q.type === 'widget') { const w = ctx.widgets?.[q.widget]; body = w ? widgetBox(w, q.widget, title) : ctx.builder ? h('p.placeholder', null, 'Choose a saved widget in the panel on the right.') : null; }
  else if (!url) body = ctx.builder ? h('p.placeholder', null, 'Add a link or pick a file in the panel on the right.') : null;
  else if (q.type === 'image') body = h('img', { src: url, alt: q.help ?? '' });
  else if (q.type === 'video') body = embedUrl(url) ? frame(embedUrl(url)) : h('video', { src: url, controls: true, preload: 'metadata' });
  else if (q.type === 'audio') body = h('audio', { src: url, controls: true, preload: 'metadata' });
  else if (q.type === 'pdf') body = h('div', null, frame(url), h('a', { href: url, target: '_blank', rel: 'noopener' }, t('Open the PDF in a new tab')));
  else if (q.type === 'embed') body = frame(embedUrl(url) || url, q.url.startsWith('/') ? 'allow-scripts allow-forms' : 'allow-scripts allow-same-origin allow-forms allow-popups');
  return body && h('div.q.block', { 'data-name': q.name }, q.label ? h('h3', null, ctx.label ?? fill(q.label, ctx.data, ctx.client)) : ctx.label, h('div.control', null, body));
}

/** ctx: { data, client, files, token, label?, builder?, change(name, value), upload(q, fileList), removeFile(q, id) } */
export function field(q, ctx) {
  if (!Object.hasOwn(INPUTS, q.type)) return block(q, ctx);
  const id = 'q-' + q.name, { data } = ctx, v = data[q.name], group = ['radio', 'checkbox', 'rating'].includes(q.type);
  const desc = [q.help && id + '-help', id + '-err'].filter(Boolean).join(' ');
  const set = value => ctx.change?.(q.name, value);
  const attrs = { id, name: q.name, 'aria-describedby': desc, 'aria-required': q.required ? 'true' : null, placeholder: q.placeholder || null };
  let control;

  if (group) {
    const scale = q.type === 'rating', options = scale ? Array.from({ length: Math.min(10, q.max ?? 5) }, (_, i) => String(i + 1)) : q.options ?? [];
    const type = q.type === 'checkbox' ? 'checkbox' : 'radio';
    const other = !scale && options.includes('Other') && h('input.other', {
      type: 'text', value: data[otherKey(q.name)] ?? '', placeholder: t('Please describe'), 'aria-label': `${q.label}: ${t('Please describe')}`, oninput: e => ctx.change?.(otherKey(q.name), e.target.value) });
    const picked = () => [...control.querySelectorAll(`input[type=${type}]:checked`)].map(i => i.value);
    const sync = () => { if (other) other.hidden = !picked().includes('Other'); };
    control = h(scale ? 'div.scale' : 'div.choices', null,
      options.map(o => h('label.choice', null, h('input', { type, name: q.name, value: o, checked: type === 'checkbox' ? Array.isArray(v) && v.includes(o) : v === o,
        'aria-describedby': desc, onchange: () => { set(type === 'checkbox' ? picked() : picked()[0] ?? ''); sync(); } }), h('span', null, o))),
      other,
      type === 'radio' && !q.required && h('button.clear', { type: 'button', onclick: () => { control.querySelectorAll('input:checked').forEach(i => { i.checked = false; }); set(''); sync(); } }, t('Clear answer')));
    sync();
  } else if (q.type === 'textarea') {
    const grow = e => { e.style.height = 'auto'; e.style.height = e.scrollHeight + 2 + 'px'; };
    control = h('textarea', { ...attrs, rows: 3, maxlength: 20000, value: v ?? '', oninput: e => { grow(e.target); set(e.target.value); } });
    requestAnimationFrame(() => control.scrollHeight && grow(control));
  } else if (q.type === 'select') {
    const other = (q.options ?? []).includes('Other') && h('input.other', { type: 'text', value: data[otherKey(q.name)] ?? '', hidden: v !== 'Other', placeholder: t('Please describe'), 'aria-label': `${q.label}: ${t('Please describe')}`, oninput: e => ctx.change?.(otherKey(q.name), e.target.value) });
    control = h('div', null, h('select', { ...attrs, value: v ?? '', onchange: e => { if (other) other.hidden = e.target.value !== 'Other'; set(e.target.value); } },
      h('option', { value: '' }, t('Choose one')), (q.options ?? []).map(o => h('option', { value: o }, o))), other);
  } else if (q.type === 'slider') {
    const out = h('output', { for: id }, answered(v) ? v : t('Not set'));
    control = h('div.slider', null, h('input', { ...attrs, type: 'range', min: q.min ?? 0, max: q.max ?? 10, value: answered(v) ? v : q.min ?? 0, oninput: e => { out.value = e.target.value; set(e.target.value); } }), out);
  } else if (q.type === 'file') {
    const list = h('ul.files', null, (ctx.files ?? []).filter(f => v?.includes(f.id)).map(f => h('li', null,
      h('a', { href: fileUrl(f.id, ctx.token), target: '_blank', rel: 'noopener' }, f.name), h('span', null, size(f.size)),
      h('button.clear', { type: 'button', 'aria-label': `${t('Remove')} ${f.name}`, onclick: () => ctx.removeFile?.(q, f.id) }, t('Remove')))));
    control = h('div', null, h('div.drop', { ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); ctx.upload?.(q, e.dataTransfer.files); } },
      h('input', { ...attrs, type: 'file', multiple: true, onchange: e => { ctx.upload?.(q, e.target.files); e.target.value = ''; } }), h('span', null, t('or drop files here'))), list);
  } else {
    const type = q.type === 'text' ? 'text' : q.type;
    control = h('input', { ...attrs, type, min: q.min, max: q.max, step: type === 'number' ? 'any' : null, maxlength: type === 'number' ? null : 2000,
      autocomplete: { email: 'email', tel: 'tel', url: 'url' }[type] ?? null, value: v ?? '', oninput: e => set(e.target.value) });
  }

  const label = [ctx.label ?? fill(q.label, data, ctx.client), q.required && h('span.req', null, t(' Required'))];
  return h(group ? 'fieldset.q' : 'div.q', { 'data-name': q.name },
    group ? h('legend', null, label) : h('label', { for: id }, label),
    q.help && h('p.help', { id: id + '-help' }, q.help), h('div.control', null, control), h('p.err', { id: id + '-err' }));
}
