// Saved headers, footers and widgets, drawn the same way in forms, pages, portals and the builders.
import { h, safeUrl } from './ui.js';
import { t } from './lang.js';
import { page, sandbox } from './site.js';
import { bands } from './messages.js';

export const SOCIAL = ['Instagram', 'Facebook', 'X', 'LinkedIn', 'YouTube', 'TikTok', 'Pinterest', 'WhatsApp'];
/** /p/name, /f/name, /c/name and /portal are this site's own pages; anything else must be https, mail or phone. */
const own = u => /^\/(p|f|c|portal)(?:\/([\w-]*))?\/?$/.exec(u ?? '');
const okLink = u => /^(https:|mailto:|tel:)/.test(u ?? '') || !!own(u);
export const go = u => { const m = own(u); return m ? page(m[1], m[2] ?? '') : u; };
export const links = list => (list ?? []).filter(l => l.label && okLink(l.url)).map(l => h('a', { href: go(l.url), target: '_blank', rel: 'noopener' }, l.label));
export const brand = d => safeUrl(d.logo) ? h('img', { src: safeUrl(d.logo), alt: d.brand || 'Logo' }) : d.brand;
const hex = c => /^#[0-9a-f]{6}$/i.test(c ?? '') ? c : '';

export const SLOTS = ['left', 'center', 'right'];
export const ITEMS = { logo: 'Logo', menu: 'Menu', button: 'Button' };
/** A header or footer that is a banner: your own blocks, across the screen. ctx: { widgets, builder }. */
function bannerBar(tag, d, ctx) {
  if (globalThis.frameElement?.closest('.sitebanner')) return null; // a page of yours shown inside a banner does not show that banner again
  const ink = hex(d.colour) || (tag === 'header' ? '#1b1b1a' : '#ffffff'), back = hex(d.background) || (tag === 'header' ? '#ffffff' : '#1b1b1a'), picture = safeUrl(d.picture);
  return h(`${tag}.sitebanner`, { style: `--band:${back};--ink:${ink};--muted:color-mix(in srgb,${ink} 78%,${back});min-height:${Math.min(900, Math.max(0, Number(d.tall) || 0))}px${picture ? `;background-image:linear-gradient(color-mix(in srgb,${back} 55%,transparent) 0 0),url("${picture.replace(/["\\]/g, encodeURIComponent)}")` : ''}` }, bands(d.blocks ?? [], ctx));
}
export function headerBar(d, ctx = {}, wrap = (_, el) => el) {
  if (d.style === 'banner') return bannerBar('header', d, ctx);
  const item = {
    logo: () => h('div.brand', { style: `--logo:${Math.min(160, Math.max(20, Number(d.logoHeight) || 44))}px` }, brand(d)),
    menu: () => { const l = links(d.links); return l.length > 0 && h('nav', { 'aria-label': d.brand || 'Site' }, l); },
    button: () => d.buttonLabel && okLink(d.buttonUrl) && h('a.btn.primary', { href: go(d.buttonUrl), target: '_blank', rel: 'noopener' }, d.buttonLabel),
  };
  const at = { logo: 'left', menu: 'right', button: 'right', ...d.slots };
  return h('header.sitehead', { style: `background:${hex(d.background) || '#ffffff'};color:${hex(d.colour) || '#1b1b1a'};min-height:${Math.min(300, Math.max(40, Number(d.height) || 72))}px` },
    SLOTS.map(slot => h(`div.slot.${slot}`, { 'data-slot': slot }, Object.keys(ITEMS).filter(k => at[k] === slot).map(k => wrap(k, item[k]() || null)))));
}
export function footerBar(d, ctx = {}) {
  if (d.style === 'banner') return bannerBar('footer', d, ctx);
  const c = d.contact ?? {}, social = links(SOCIAL.map(s => ({ label: s, url: d.social?.[s] })));
  return h('footer.sitefoot', { style: `background:${hex(d.background) || '#1b1b1a'};color:${hex(d.colour) || '#ffffff'}` },
    h('div.columns', null, (d.columns ?? []).map(x => h('div', null, x.title && h('h3', null, x.title), x.text && h('p', null, x.text), links(x.links).map(a => h('p', null, a)))),
      (c.address || c.phone || c.email) && h('div', null, c.title && h('h3', null, c.title), c.address && h('p', { style: 'white-space:pre-line' }, c.address), c.phone && h('p', null, h('a', { href: 'tel:' + c.phone.replace(/[^+\d]/g, '') }, c.phone)), c.email && h('p', null, h('a', { href: 'mailto:' + c.email }, c.email)))),
    (d.copyright || social.length > 0) && h('div.last', null, h('span', null, (d.copyright ?? '').replace('{year}', new Date().getFullYear())), h('nav', { 'aria-label': 'Social' }, social)));
}

/** Turns a normal sharing link into the address its player can be embedded from. */
export function embedUrl(u = '') {
  const yt = /(?:youtube\.com\/(?:watch\?.*?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/.exec(u), vm = /vimeo\.com\/(?:video\/)?(\d+)/.exec(u), sp = /open\.spotify\.com\/(?:intl-\w+\/)?(?:embed\/)?(track|album|playlist|episode|show|artist)\/(\w+)/.exec(u),
    lm = /loom\.com\/(?:share|embed)\/(\w+)/.exec(u), gd = /drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]+)/.exec(u);
  return yt ? `https://www.youtube-nocookie.com/embed/${yt[1]}` : vm ? `https://player.vimeo.com/video/${vm[1]}` : sp ? `https://open.spotify.com/embed/${sp[1]}/${sp[2]}` : lm ? `https://www.loom.com/embed/${lm[1]}` : gd ? `https://drive.google.com/file/d/${gd[1]}/preview`
    : /^https:\/\/(www\.)?soundcloud\.com\//.test(u) ? `https://w.soundcloud.com/player/?url=${encodeURIComponent(u)}` : '';
}
// Players such as YouTube refuse to run unless they see which site they are on; strict-origin tells them that and never the private link
const HEIGHT = { youtube: 420, vimeo: 420, spotify: 352, soundcloud: 166, pdf: 700, calendar: 650, map: 400, iframe: 500 };
export function widgetBox(d, id, title = 'Widget') {
  const w = Number(d.width), ht = Number(d.height), style = `width:${w ? w + 'px' : '100%'};max-width:100%;`;
  const frame = (src, sandbox, grow) => h('iframe', { src, title, sandbox, loading: 'lazy', referrerpolicy: 'strict-origin', 'data-grow': grow, scrolling: d.scroll === false ? 'no' : null, allow: 'fullscreen; encrypted-media; picture-in-picture', style: `${style}height:${ht || HEIGHT[d.kind] || (grow ? 40 : 150)}px` });
  if (d.kind === 'html') return sandbox(frame(undefined, undefined, !ht), d, !ht);
  if (d.kind === 'map' && d.url && !/^https?:/.test(d.url)) return frame(`https://maps.google.com/maps?q=${encodeURIComponent(d.url)}&output=embed`);
  const url = safeUrl(d.url);
  if (!url) return null;
  if (d.kind === 'mp4') return h('video', { src: url, controls: true, preload: 'metadata', style: style + (ht ? `height:${ht}px` : '') });
  if (d.kind === 'mp3') return h('audio', { src: url, controls: true, preload: 'metadata', style });
  if (d.kind === 'pdf') return h('div', null, frame(url), h('a', { href: url, target: '_blank', rel: 'noopener' }, t('Open the PDF in a new tab')));
  return frame(embedUrl(url) || url, d.url.startsWith('/') ? 'allow-scripts allow-forms' : 'allow-scripts allow-same-origin allow-forms allow-popups');
}
addEventListener('message', e => {
  if (typeof e.data?.height !== 'number') return;
  for (const f of document.querySelectorAll('iframe[data-grow]')) if (f.contentWindow === e.source) f.style.height = Math.min(20000, Math.max(20, e.data.height)) + 'px';
});
