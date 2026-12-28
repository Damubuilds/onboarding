// DOM helpers and the one question renderer used by both the client portal and the builder.
import { INPUTS, fill, otherKey, answered, linesOf, chaptersOf } from './rules.js';
import { widgetBox, embedUrl, links } from './parts.js';
import { t } from './lang.js';
import { FONTS } from './blocks.js';
import { API, page, key } from './site.js';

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

/** Draws a list in its lines: items on one line stand side by side, and under each other on a phone. */
export const inLines = (list, draw) => linesOf(list).flatMap(l => { const els = l.map(draw).filter(Boolean); return els.length > 1 ? h('div.line', null, els) : els; });

/** Where you are: [name, address or function] from the top down; the last one is this page. */
export const crumbs = list => { list = list.filter(Boolean); return list.length > 1 && h('nav.crumbs', { 'aria-label': t('You are here') }, list.map(([name, to], i) => i === list.length - 1 ? name instanceof Node ? name : h('span', { 'aria-current': 'page' }, name)
  : typeof to === 'function' ? h('button', { type: 'button', onclick: to }, name) : to ? h('a', { href: to }, name) : h('span', null, name))); };

export const kept = k => { try { return localStorage.getItem(k); } catch { return null; } };
export const keep = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode: signed in for this visit only */ } };
/** Your sign-in, sent by the page itself. The admin's and a client's are kept apart. */
export const signedIn = () => Object.fromEntries([['x-session', kept('session')], ['x-client', kept('client')]].filter(x => x[1]));
/** Set when this page is the preview inside a builder: the builder answers instead of the server. */
export const trying = (() => { try { return key() === 'try' && window.parent !== window && !!window.parent.tryApi; } catch { return false; } })();
/** True when another website shows this page inside itself. It could lay something over a button and steal the click, so pages with a sign-in do not open there. Forms may be shown on your own site. */
export const framed = (() => { try { return window.top !== window.self && !window.top.document; } catch { return true; } })();
export const outOfFrame = () => document.getElementById('app').replaceChildren(h('main', null, h('p', null, h('a', { href: location.href, target: '_blank', rel: 'noopener' }, t('Open this page in its own window')))));
export async function api(method, url, body, file) {
  if (trying) return window.parent.tryApi(method, url, body, file);
  let res;
  // Reading is tried three times: a server that was asleep, or a dropped connection, should not show as an outage
  for (let tries = method === 'GET' ? 3 : 1; tries--;) {
    res = await fetch(API + url, {
      method,
      headers: { ...(file ? { 'x-file-name': encodeURIComponent(file.name) } : method !== 'GET' && { 'Content-Type': 'application/json' }), ...signedIn() }, // on a GET it would cost an extra trip to ask permission first
      body: file ?? (method === 'GET' ? undefined : JSON.stringify(body ?? {})),
    }).catch(() => null);
    if (res && res.status < 500) break;
    if (tries) await new Promise(r => setTimeout(r, 2500 - tries * 1000));
  }
  if (!res) throw new Error(t('We could not reach the server. Check your connection and try again.'));
  const out = await res.json().catch(() => ({}));
  if (url === '/api/logout' || (res.status === 401 && !url.startsWith('/api/portal'))) keep('session');
  if (url === '/api/portal/logout' || (res.status === 401 && url.startsWith('/api/portal'))) keep('client');
  if (!res.ok) throw Object.assign(new Error(out.error ?? 'The server did not answer properly.'), { status: res.status, ...out });
  if (out.session) keep('session', out.session);
  if (typeof out.client === 'string') keep('client', out.client); // a form's own answer carries the client's details under the same name
  return out;
}

/** stay: the caller removes it, for work that takes a while. */
export function toast(text, bad, stay) {
  let box = document.getElementById('toasts');
  if (!box) document.body.append(box = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }));
  ([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append(box); // stay above an open dialog
  const note = h(bad ? 'div.toast.bad' : 'div.toast', null, text);
  box.append(note);
  if (!stay) setTimeout(() => note.remove(), bad ? 7000 : 3500);
  return note;
}

export function dialog(title, body, actions = []) {
  const d = h('dialog', { 'aria-label': title, onclose: () => d.remove() },
    h('header', null, h('h2', null, title), h('button.btn.quiet', { type: 'button', onclick: () => d.close() }, t('Close'))),
    h('div.body', null, body), actions.length ? h('footer', null, actions) : null);
  document.body.append(d);
  d.showModal();
  return d;
}

/** One record beside the page it is in. spec: { key, title, sub, badge, tone, page, tiles: [[label, value]], step: { text, prev, next }, tabs: [[name, draw, count]], foot }.
 *  A tab's draw may take a while. Drag the tabs into the order you like; it is remembered for every record of this kind. */
export function panel(first) {
  let tab, run = 0;
  const leave = () => { document.activeElement?.blur?.(); d.close(); }, saved = h('small.savednote', { role: 'status' }), d = h('dialog.peek', { onclose: () => d.remove(), oncancel: e => { if (e.target === d) document.activeElement?.blur?.(); }, onpointerdown: e => { if (e.target === d) leave(); } }); // leaving a field saves it
  d.saved = () => { saved.textContent = t('Saved'); };
  d.paint = (spec, stay) => {
    const place = 'tabs-' + spec.key, order = (kept(place) ?? '').split('|'), at = x => { const i = order.indexOf(x[0]); return i < 0 ? 99 : i; }, tabs = spec.tabs.toSorted((a, b) => at(a) - at(b)), body = h('div.body', { role: 'tabpanel', tabindex: -1 }), top = stay ? d.querySelector('.body')?.scrollTop : 0;
    if (!tabs.some(x => x[0] === tab)) tab = tabs[0][0];
    const open = async (name, y = 0) => {
      const mine = ++run; tab = name; for (const b of bar.children) b.setAttribute('aria-selected', String(b.dataset.tab === name));
      let kids; try { const got = tabs.find(x => x[0] === name)[1](); if (got instanceof Promise) body.replaceChildren(h('p.muted', { role: 'status' }, t('Loading'))); kids = await got; } catch (e) { kids = h('p.err', { role: 'alert' }, e.message); }
      if (mine !== run) return; body.replaceChildren(...[kids].flat(Infinity).filter(Boolean)); body.scrollTop = y;
    };
    const bar = h('div.peektabs', { role: 'tablist' }, tabs.map(([name, , n]) => h('button', { type: 'button', role: 'tab', 'data-tab': name, draggable: 'true', onclick: () => open(name), ondragstart: e => e.dataTransfer.setData('text/tab', name), ondragover: e => { if (e.dataTransfer.types.includes('text/tab')) e.preventDefault(); },
      ondrop: e => { const from = e.dataTransfer.getData('text/tab'); if (!from || from === name) return; e.preventDefault(); const list = [...bar.children], a = list.find(x => x.dataset.tab === from); list.indexOf(a) < list.indexOf(e.currentTarget) ? e.currentTarget.after(a) : e.currentTarget.before(a); keep(place, [...bar.children].map(x => x.dataset.tab).join('|')); } }, t(name), n > 0 && h('small', null, n))));
    const step = (fn, name, label) => h('button.btn.icon', { type: 'button', 'aria-label': label, title: label, disabled: !fn, onclick: fn || null }, icon(name)), foot = (spec.foot ?? []).filter(Boolean);
    saved.textContent = ''; d.setAttribute('aria-label', spec.title); d.style.setProperty('--tone', /^#[0-9a-f]{6}$/i.test(spec.tone) ? spec.tone : 'var(--primary)');
    d.replaceChildren(h('header', null, h('div.peekbar', null, spec.step && [step(spec.step.prev, 'back', t('Previous')), step(spec.step.next, 'next', t('Next')), h('small', null, spec.step.text)], saved, h('span', { style: 'flex:1' }), spec.page && h('a.btn.quiet', { href: spec.page }, t('Open full page')), h('button.btn.quiet', { type: 'button', onclick: leave }, t('Close'))),
      h('div.peekhead', null, h('h2', { tabindex: -1, autofocus: true }, spec.title), spec.badge), spec.sub && h('p', null, spec.sub)),
      ...[spec.tiles?.length && h('dl.peektiles', null, spec.tiles.map(([label, value]) => h('div', null, h('dt', null, label), h('dd', null, value)))), tabs.length > 1 && bar, body, foot.length && h('footer', null, foot)].filter(Boolean));
    open(tab, top ?? 0);
  };
  document.body.append(d); d.paint(first); d.showModal(); return d;
}

/** A notice from the browser itself, for when this tab is in the background. It needs their yes, and an open tab. */
export const alertsOn = () => !trying && globalThis.Notification?.permission === 'granted';
export function nudge(title, text, go) {
  if (!alertsOn() || !document.hidden) return;
  try { const n = new Notification(title, { body: text }); n.onclick = () => { focus(); go?.(); n.close(); }; } catch { /* Android only allows these from an installed app */ }
}
export const alertsButton = () => !trying && globalThis.Notification?.permission === 'default' && h('button.btn.alerts', { type: 'button', onclick: async e => { const b = e.currentTarget; if (await Notification.requestPermission() === 'granted') toast(t('Alerts are on while this page stays open.')); b.remove(); } }, icon('bell'), t('Alert me on this device'));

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
  return written(iso).replace(/[ \u202f]/g, '\u00a0').replace(/,\u00a0(?=[^,]*$)/, ', '); // a date and a time never break in the middle
}
function written(iso) {
  const d = new Date(iso), timeZone = dates.zone || undefined;
  return ORDER[dates.style] ? `${d.toLocaleDateString(ORDER[dates.style], { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })}, ${d.toLocaleTimeString(undefined, { timeZone, timeStyle: 'short' })}` : d.toLocaleString(undefined, { timeZone, dateStyle: 'medium', timeStyle: 'short' });
}

/** Icons are drawn in course.css, in the colour of the text around them. */
export const icon = name => h(`i.ic.i-${name}`, { 'aria-hidden': 'true' });

/** A button of the top bar: an icon, with its words beside it where there is room. to: an address or a function. */
export const tool = (name, label, to, more = '') => h((typeof to === 'string' ? 'a.btn.tool' : 'button.btn.tool') + more, { ...(typeof to === 'string' ? { href: to } : { type: 'button', onclick: to }), title: label, 'aria-label': label }, icon(name), h('span', null, label));

const KINDS = { Images: /\.(png|jpe?g|gif|webp|svg|avif|heic|bmp|tiff?)$/i, Documents: /\.(pdf|docx?|xlsx?|pptx?|csv|txt|md|rtf|odt|ods|odp|pages|numbers|key)$/i, Videos: /\.(mp4|mov|webm|m4v|avi|mkv)$/i, Audio: /\.(mp3|wav|m4a|ogg|aac|flac)$/i };
export const FILE_KINDS = [...Object.keys(KINDS), 'Other files'];
export const kindOf = name => FILE_KINDS.find(k => KINDS[k]?.test(name)) ?? 'Other files';
/** One client's files by type. note(f): where it came from. tools(f): buttons beside it. row(f): more for its line, such as dragging. */
export function fileLibrary(files, note, tools = () => null, kind = '', row = () => null) {
  const box = h('div.filelib'), n = k => files.filter(f => kindOf(f.name) === k).length;
  const draw = () => box.replaceChildren(h('div.chips', null, ['', ...FILE_KINDS.filter(n)].map(k => h('button.chip', { type: 'button', 'aria-pressed': String(k === kind), onclick: () => { kind = k; draw(); } }, t(k || 'All'), h('small', null, k ? n(k) : files.length)))),
    h('ul.filerows', null, files.filter(f => !kind || kindOf(f.name) === kind).map(f => h('li', row(f), h('span.filepic', { 'aria-hidden': 'true' }, kindOf(f.name) === 'Images' ? h('img', { src: fileUrl(f.id, f.token), alt: '', loading: 'lazy' }) : f.name.split('.').pop().slice(0, 4).toUpperCase()),
      h('span', null, h('a', { href: fileUrl(f.id, f.token), target: '_blank', rel: 'noopener' }, f.name), h('small', null, [note(f), size(f.size), when(f.created)].filter(Boolean).join(' · '))), tools(f)))));
  if (files.length) draw(); return box;
}

/** Light or dark: what the design insists on, else what this visitor chose, else what their device uses. */
const night = matchMedia('(prefers-color-scheme: dark)'), SIDES = ['light', 'dark'];
export const modeOf = design => [design?.mode, kept('mode')].find(m => SIDES.includes(m)) ?? (night.matches ? 'dark' : 'light');
const worn = new Map(); // what wears which design, to dress it again when light and dark change
const redress = () => { for (const [el, design] of worn) if (el.isConnected) theme(el, design); else worn.delete(el); };
night.addEventListener('change', redress);
addEventListener('storage', e => { if (e.key === 'mode') redress(); }); // a preview inside the admin, or another tab
/** Switches between light and dark. Not there when the design allows only one. */
export function modeButton(design) {
  if (SIDES.includes(design.mode)) return null;
  const label = () => { const dark = modeOf(design) === 'dark'; b.replaceChildren(icon(dark ? 'sun' : 'moon')); b.setAttribute('aria-label', t(dark ? 'Use light colours' : 'Use dark colours')); b.title = b.getAttribute('aria-label'); };
  const b = h('button.btn.icon', { type: 'button', onclick: () => { const to = modeOf(design) === 'dark' ? 'light' : 'dark'; keep('mode', to !== (night.matches ? 'dark' : 'light') && to); redress(); label(); } });
  label(); return b;
}
// The first one is the house font. Inter was the old default, so designs that still say so follow the house font
export { FONTS };
/** White or near-black, whichever reads best on this colour. */
export const textOn = hex => 1.05 / (light(hex) + 0.05) >= 4.5 ? '#fff' : '#161616';
function light(hex) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** A brand colour, darker or lighter only as far as small text in it needs to read well on this page. */
export function readable(hex, page, ratio = 5) {
  const end = textOn(page) === '#fff' ? 255 : 0, mix = p => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - p) + end * p).toString(16).padStart(2, '0')).join('');
  const fits = c => { const [a, b] = [light(c), light(page)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05) >= ratio; };
  let p = 0; while (p < 1 && !fits(mix(p))) p = Math.min(1, p + 0.05);
  return mix(p);
}
/** Added by script, so a slow font server never holds the page up. */
export const useFont = name => document.querySelector(`link[data-font="${name}"]`) || document.head.append(h('link', { rel: 'stylesheet', 'data-font': name, href: `https://fonts.googleapis.com/css2?family=${name.replaceAll(' ', '+')}:wght@${name === 'Space Mono' ? '700' : '400;500;600;700'}&display=swap` }));
const UNPICKED = ['#f4f4f2', '#0a0c0b']; // what new forms and visual onboards are saved with
export function theme(el, design) {
  const dark = modeOf(design) === 'dark'; worn.set(el, design);
  el.dataset.look = design.look === 'course' ? 'course' : ''; el.dataset.mode = dark ? 'dark' : 'light';
  const hex = /^#[0-9a-f]{6}$/i.test(design.primary) ? design.primary : '#dc2626';
  el.style.setProperty('--primary', hex);
  el.style.setProperty('--on-primary', textOn(hex));
  // A dark background only suits dark colours and a light one only light, so the other side gets its own
  const own = !UNPICKED.includes(design.background?.toLowerCase()) && /^#[0-9a-f]{6}$/i.test(design.background) && (textOn(design.background) === '#fff') === dark && design.background.toLowerCase(), back = own || (dark ? '#0c0c0c' : '#f4f4f2');
  el.style.setProperty('--page', back);
  el.style.setProperty('--primary-text', readable(hex, back, dark ? 6 : 5)); // in the dark it also stands on tinted, lighter patches
  const image = safeUrl(design.backgroundImage);
  if (image) el.style.setProperty('--pageimage', `url("${image.replace(/["\\]/g, encodeURIComponent)}") center / cover fixed`); else el.style.removeProperty('--pageimage'); // without one the glow shows
  const font = FONTS.includes(design.font) ? design.font : FONTS[0];
  el.style.setProperty('--font', `'${font}', system-ui, sans-serif`);
  el.style.setProperty('--width', `${Math.min(1200, Math.max(480, Number(design.width) || 760))}px`);
  ['Orbitron', font, 'Space Mono'].forEach(useFont);
}

/** Links people type or upload: https only, or files and pages of this site. */
export const safeUrl = u => /^https:\/\/\S+$/.test(u ?? '') ? u : /^\/files\/[\w-]+$/.test(u ?? '') ? API + u : /^\/[pfc]\/[\w-]+$/.test(u ?? '') ? page(u[1], u.slice(3)) : '';
export const fileUrl = (id, token) => `${API}/files/${id}${token ? '?t=' + token : ''}`;

/** Text with **bold**, [links](https://...) and plain web addresses. Everything else stays text. */
export const rich = text => String(text ?? '').split(/(\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^)\s]+\)|https:\/\/[^\s<>()]+[^\s<>().,;:!?])/).map((x, i) => {
  if (i % 2 === 0) return x;
  if (x.startsWith('**')) return h('strong', null, x.slice(2, -2));
  const [, label, to] = /^\[(.+)\]\((.+)\)$/.exec(x) ?? [, x, x];
  return links([{ label, url: to }])[0] ?? label;
});
const RATIO = ['16/9', '9/16', '1/1', '4/3'];
function player(q, url, frame) {
  const embed = embedUrl(url), ratio = RATIO.includes(q.ratio) ? q.ratio : RATIO[0];
  if (!embed) { const v = h('video', { src: url, controls: !q.plain, autoplay: q.autoplay, loop: q.loop, playsinline: true, preload: 'metadata', poster: safeUrl(q.poster) || null, style: q.ratio ? `aspect-ratio:${ratio}` : null }); v.muted = !!q.autoplay; return v; }
  const yt = embed.includes('youtube'), p = new URLSearchParams(Object.entries({ autoplay: q.autoplay, [yt ? 'mute' : 'muted']: q.autoplay, loop: q.loop }).filter(x => x[1]).map(([k]) => [k, 1]));
  if (q.loop && yt) p.set('playlist', embed.split('/').at(-1));
  if (q.plain) p.set('controls', 0);
  const f = frame(p.size ? `${embed}?${p}` : embed); if (!q.height) f.style.cssText = `aspect-ratio:${ratio}`; return f;
}
/** Chapters under a player. An uploaded file jumps at once; YouTube, Vimeo and Loom open again at that moment; other players only show the list. */
function withChapters(q, media) {
  const list = chaptersOf(q.chapters); if (!list.length) return media;
  const own = !media.src || /^(VIDEO|AUDIO)$/.test(media.tagName), host = own ? '' : new URL(media.src).hostname, canJump = own || /youtube|vimeo|loom/.test(host);
  const jump = at => {
    if (own) { media.currentTime = at; media.play()?.catch?.(() => {}); return; }
    const u = new URL(media.src); u.searchParams.set('autoplay', 1); if (host.includes('vimeo')) u.hash = `t=${at}s`; else u.searchParams.set(host.includes('loom') ? 't' : 'start', at); media.src = u;
  };
  const items = list.map(c => { const inner = [h('span', null, c.time), c.title]; return h('li', null, canJump ? h('button', { type: 'button', onclick: () => jump(c.at) }, inner) : h('div', null, inner)); });
  if (own) media.addEventListener('timeupdate', () => { const now = list.findLastIndex(c => c.at <= media.currentTime + 0.3); items.forEach((li, i) => i === now ? li.firstChild.setAttribute('aria-current', 'true') : li.firstChild.removeAttribute('aria-current')); });
  return h('div', null, media, h('ol.chapters', { 'aria-label': t('Chapters') }, items));
}
function banner(q, ctx, heading) {
  const own = /^#[0-9a-f]{6}$/i.test(q.background ?? '') ? q.background : '#1b1b1a', tone = { dark: '#1b1b1a', light: '#ffffff', own }[q.tone], image = safeUrl(q.image), [button] = links([{ label: q.buttonLabel, url: q.buttonUrl }]);
  button?.classList.add('btn');
  // A picture gets a veil in the banner's colour, so the text stays readable on any photo
  return h(`div.banner${q.align === 'center' ? '.center' : ''}${['slim', 'tall'].includes(q.height) ? '.' + q.height : ''}`, { style: `--tone:${tone ?? 'var(--primary)'};--ontone:${tone ? textOn(tone) : 'var(--on-primary)'};${image ? `background-image:linear-gradient(color-mix(in srgb,var(--tone) 72%,transparent) 0 0),url("${image.replace(/["\\]/g, encodeURIComponent)}")` : ''}` },
    heading && h('h3', null, heading), h('div.control', null, q.text && h('p', null, rich(fill(q.text, ctx.data, ctx.client))), button));
}
function block(q, ctx) {
  const link = q.type === 'embed' ? /<iframe[^>]*\ssrc=["']([^"']+)/i.exec(q.url ?? '')?.[1].replaceAll('&amp;', '&') ?? q.url : q.url, url = safeUrl(link), title = q.label || 'Content', heading = ctx.label ?? (q.label && fill(q.label, ctx.data, ctx.client));
  const frame = (src, sandbox) => h('iframe', { src, title, loading: 'lazy', sandbox, referrerpolicy: 'strict-origin', allow: 'fullscreen; autoplay; encrypted-media; picture-in-picture', style: `height:${Math.min(3000, Number(q.height) || 480)}px` });
  let body;
  if (q.type === 'banner') return h('div.q.block', { 'data-name': q.name }, banner(q, ctx, heading));
  if (q.type === 'group') return h('div.q.grouphead', { 'data-name': q.name }, h('h3', null, ctx.label ?? fill(q.label, ctx.data, ctx.client)), q.text && h('p.notetext', null, fill(q.text, ctx.data, ctx.client)));
  if (q.type === 'note') body = h('p.notetext', null, rich(fill(q.text, ctx.data, ctx.client)));
  else if (q.type === 'html') body = q.html || q.js ? widgetBox({ ...q, kind: 'html' }, q.name, title) : ctx.builder ? h('p.placeholder', null, 'Paste your code in the settings of this block.') : null;
  else if (q.type === 'widget') { const w = ctx.widgets?.[q.widget]; body = w ? widgetBox(w, q.widget, title) : ctx.builder ? h('p.placeholder', null, 'Choose a saved widget in the settings of this block.') : null; }
  else if (!url) body = ctx.builder ? h('p.placeholder', null, 'Add a link or pick a file in the settings of this block.') : null;
  else if (q.type === 'image') { const img = h('img', { src: url, alt: q.help ?? '' }), [a] = links([{ label: q.help || q.label || 'Open', url: q.link }]); a?.replaceChildren(img); body = a ?? img; }
  else if (q.type === 'video') body = withChapters(q, player(q, url, frame));
  else if (q.type === 'audio') body = withChapters(q, h('audio', { src: url, controls: true, preload: 'metadata' }));
  else if (q.type === 'pdf') body = h('div', null, frame(url), h('a', { href: url, target: '_blank', rel: 'noopener' }, t('Open the PDF in a new tab')));
  // Your own pages and forms are drawn by this app, so they need no sandbox; an uploaded file never gets this site's rights
  else if (q.type === 'embed') body = h('div', null, frame(embedUrl(url) || url, /^\/[pfc]\//.test(link) ? null : link.startsWith('/') ? 'allow-scripts allow-forms' : 'allow-scripts allow-same-origin allow-forms allow-popups'), h('p.openlink', null, h('a', { href: url, target: '_blank', rel: 'noopener' }, t('Open in a new tab'))));
  return body && h(`div.q.block${['medium', 'small'].includes(q.size) ? '.' + q.size : ''}${['center', 'right'].includes(q.align) ? '.' + q.align : ''}`, { 'data-name': q.name }, q.label ? h('h3', null, heading) : ctx.label, h('div.control', null, body));
}

/** ctx: { data, client, files, token, label?, builder?, change(name, value), upload(q, fileList), removeFile(q, id) } */
export function field(q, ctx) {
  if (!Object.hasOwn(INPUTS, q.type)) return block(q, ctx);
  const id = 'q-' + q.name, { data } = ctx, v = data[q.name], group = ['radio', 'checkbox', 'rating', 'matrix', 'rank'].includes(q.type);
  const desc = [q.help && id + '-help', id + '-err'].filter(Boolean).join(' ');
  const set = value => ctx.change?.(q.name, value);
  const attrs = { id, name: q.name, 'aria-describedby': desc, 'aria-required': q.required ? 'true' : null, placeholder: q.placeholder || null };
  let control;

  if (q.type === 'matrix') {
    const got = new Set(v ?? []), columns = q.columns ?? [], pick = (row, at) => { for (const c of columns) got.delete(`${row}: ${c}`); got.add(at); set([...got]); };
    control = h('table.gridq', null, h('thead', null, h('tr', null, h('td'), columns.map(c => h('th', { scope: 'col' }, c)))),
      h('tbody', null, (q.options ?? []).map((row, i) => h('tr', null, h('th', { scope: 'row' }, row), columns.map(c => { const at = `${row}: ${c}`; return h('td', null, h('label', null, h('input', { type: 'radio', name: `${q.name}-${i}`, checked: got.has(at), 'aria-label': at, 'aria-describedby': desc, onchange: () => pick(row, at) }), h('span', { 'aria-hidden': 'true' }, c))); })))));
  } else if (q.type === 'rank') {
    let order = [...v ?? [], ...(q.options ?? []).filter(o => !v?.includes(o))], from = null, set1 = v?.length > 0;
    control = h('div.rankq');
    const put = (a, b, focus) => { order.splice(b, 0, ...order.splice(a, 1)); set1 = true; set([...order]); draw(); const li = focus && control.querySelectorAll('li')[b]; if (li) (li.querySelector(`button:not([disabled])${focus}`) ?? li.querySelector('button:not([disabled])')).focus(); };
    const draw = () => control.replaceChildren(h('ol', null, order.map((o, i) => h('li', { draggable: 'true', ondragstart: e => { from = i; e.dataTransfer.setData('text/plain', o); }, ondragover: e => from !== null && e.preventDefault(), ondrop: e => { if (from === null) return; e.preventDefault(); e.stopPropagation(); put(from, i); from = null; } },
      h('b', null, set1 ? i + 1 : ''), h('span', null, o), h('button.clear', { type: 'button', disabled: i === 0, 'aria-label': `${t('Move up')}: ${o}`, onclick: () => put(i, i - 1, ':first-of-type') }, t('Up')), h('button.clear', { type: 'button', disabled: i === order.length - 1, 'aria-label': `${t('Move down')}: ${o}`, onclick: () => put(i, i + 1, ':last-of-type') }, t('Down'))))),
      set1 ? '' : h('button.btn', { type: 'button', onclick: () => put(0, 0) }, t('This order is right')));
    draw();
  } else if (group) {
    const scale = q.type === 'rating', options = scale ? Array.from({ length: Math.max(1, Math.min(10, q.max ?? 5) - (q.min === 0 ? 0 : 1) + 1) }, (_, i) => String(i + (q.min === 0 ? 0 : 1))) : q.options ?? [];
    const type = q.type === 'checkbox' ? 'checkbox' : 'radio';
    const other = !scale && options.includes('Other') && h('input.other', {
      type: 'text', value: data[otherKey(q.name)] ?? '', placeholder: t('Please describe'), 'aria-label': `${q.label}: ${t('Please describe')}`, oninput: e => ctx.change?.(otherKey(q.name), e.target.value) });
    const picked = () => [...control.querySelectorAll(`input[type=${type}]:checked`)].map(i => i.value);
    const sync = () => { if (other) other.hidden = !picked().includes('Other'); };
    control = h(scale ? 'div.scale' : 'div.choices', null,
      options.map(o => h('label.choice', null, h('input', { type, name: q.name, value: o, checked: type === 'checkbox' ? Array.isArray(v) && v.includes(o) : v === o,
        'aria-describedby': desc, onchange: () => { set(type === 'checkbox' ? picked() : picked()[0] ?? ''); sync(); } }), h('span', null, o))),
      other,
      type === 'radio' && !q.required && h('button.clear', { type: 'button', onclick: () => { control.querySelectorAll('input:checked').forEach(i => { i.checked = false; }); set(''); sync(); } }, t('Clear answer')), scale && (q.low || q.high) && h('p.ends', null, h('span', null, q.low), h('span', null, q.high)));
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
    const type = q.type === 'sign' ? 'text' : q.type;
    control = h(q.type === 'sign' ? 'input.sign' : 'input', { ...attrs, placeholder: q.placeholder || (q.type === 'sign' ? t('Type your full name to sign') : null), type, min: q.min, max: q.max, step: type === 'number' ? 'any' : null, maxlength: type === 'number' ? null : 2000,
      autocomplete: { email: 'email', tel: 'tel', url: 'url', sign: 'name' }[q.type] ?? null, value: v ?? '', oninput: e => set(e.target.value) });
  }

  const label = [ctx.label ?? fill(q.label, data, ctx.client), q.required && h('span.req', null, t(' Required'))];
  return h(group ? 'fieldset.q' : 'div.q', { 'data-name': q.name },
    group ? h('legend', null, label) : h('label', { for: id }, label),
    q.help && h('p.help', { id: id + '-help' }, q.help), h('div.control', null, control), h('p.err', { id: id + '-err' }));
}
