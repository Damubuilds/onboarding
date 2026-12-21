// A custom page that carries a saved header, footer, widgets or a form. Its own code stays in sandboxed frames.
import { h, api } from './ui.js';
import { headerBar, footerBar, widgetBox } from './parts.js';
import { key, page, sandbox } from './site.js';

const app = document.getElementById('app');
try {
  const p = await api('GET', '/api/p/' + encodeURIComponent(key())), style = 'display:block;width:100%;border:0;', box = `max-width:${Number(p.meta.width) || 1100}px;margin:0 auto;padding:0 20px`;
  document.title = p.meta.seoTitle || p.title;
  if (p.meta.description) document.head.append(h('meta', { name: 'description', content: p.meta.description }));
  if (p.meta.noindex) document.head.append(h('meta', { name: 'robots', content: 'noindex' }));
  document.body.style.background = '#fff';
  app.replaceChildren(...[p.header && headerBar(p.header), h('main', null, p.parts.map(x =>
    x.kind === 'html' ? sandbox(h('iframe', { title: p.title, 'data-grow': true, scrolling: 'no', style: style + 'height:60px' }), { html: x.html, css: p.css, js: p.js, width: p.meta.width }, true)
      : x.kind === 'form' ? h('div', { style: box }, h('iframe', { src: page('f', x.id), title: 'Form', style: style + 'height:900px' }))
        : p.widgets[x.id] && h('div', { style: box }, widgetBox(p.widgets[x.id], x.id)))), p.footer && footerBar(p.footer)].filter(Boolean));
} catch (e) { app.replaceChildren(h('p', { style: 'padding:40px' }, e.message)); }
