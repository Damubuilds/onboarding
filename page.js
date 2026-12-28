// A custom page: content blocks, saved header, footer, widgets or a form. Its own code stays in sandboxed frames.
import { h, api, theme, crumbs, trying, modeOf, modeButton } from './ui.js';
import { bands } from './messages.js';
import { t, setLang, lang } from './lang.js';
import { headerBar, footerBar, widgetBox, brand } from './parts.js';
import { key, page, sandbox } from './site.js';

const booking = location.pathname.endsWith('/b/'); // a booking page is a custom page that the server makes
if (booking) document.documentElement.dataset.mode = modeOf(); // the waiting screen is already light or dark
const app = document.getElementById('app'), message = (text, button) => app.replaceChildren(h('main', null, h('div.page', null, h('h1', null, text), h('div.go', null, button))));
async function start() { try {
  const p = await api('GET', booking ? '/api/b/' + encodeURIComponent(key() || 'all') : '/api/p/' + encodeURIComponent(key())), { meta } = (setLang(p.language), p), style = 'display:block;width:100%;border:0;', box = 'max-width:var(--width);margin:0 auto;padding:16px 20px', at = scrollY;
  document.documentElement.lang = lang();
  if (booking) p.title = t(p.title);
  document.title = meta.seoTitle || p.title;
  if (!trying && meta.description) document.head.append(h('meta', { name: 'description', content: meta.description }));
  if (!trying && (meta.noindex || meta.who === 'clients')) document.head.append(h('meta', { name: 'robots', content: 'noindex' }));
  theme(document.documentElement, { ...p.design, width: meta.width || 900, mode: booking ? '' : 'light' }); // your own blocks have colours of their own, made for light
  const main = h('main.bands', null, p.client && meta.crumbs !== false && h('div.band', null, h('div.bandin', null, crumbs([[t('Dashboard'), page('portal')], [p.title]]))),
    meta.showTitle && h('div.band', null, h('div.bandin', null, h('h1', null, p.title))), bands(p.blocks, { widgets: p.widgets, builder: trying }), p.parts.map(x =>
    x.kind === 'html' ? sandbox(h('iframe', { title: p.title, 'data-grow': true, scrolling: 'no', style: style + 'height:60px' }), { html: x.html, css: p.css, js: p.js, width: meta.width }, true)
      : x.kind === 'form' ? h('div', { style: box }, h('iframe', { src: page('f', x.id), title: 'Form', style: style + 'height:900px' }))
        : p.widgets[x.id] && h('div', { style: box }, widgetBox(p.widgets[x.id], x.id))));
  // One main heading: the title, the first banner's heading, or the title for screen readers only
  const lead = !meta.showTitle && main.querySelector('.band > .bandin > .block:first-child > .banner > h3');
  if (lead) lead.replaceWith(h('h1', null, ...lead.childNodes)); else if (!meta.showTitle) main.prepend(h('h1.vh', null, p.title));
  app.replaceChildren(...[p.header ? headerBar(p.header, { widgets: p.widgets }) : meta.header !== 'none' && h('div.top', null, h('div.brand', null, brand(p.design)), booking && h('span.grow'), booking && modeButton({})), main, p.footer && footerBar(p.footer, { widgets: p.widgets })].filter(Boolean));
  if (trying) scrollTo(0, at);
} catch (e) {
  if (e.status !== 401) return message(e.message, h('button.btn.primary', { type: 'button', onclick: () => location.reload() }, t('Try again')));
  // The portal brings them back here once they are signed in
  message(t('This page is for clients. Sign in to see it.'), h('a.btn.primary', { href: page('portal'), onclick: () => { try { sessionStorage.setItem('next', 'p/' + key()); } catch { /* private mode: they open the link again */ } } }, t('Sign in')));
} }
if (trying) window.tryAgain = start; // called after every change in the page editor
await start();
