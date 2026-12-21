// Where the server is and how the pages link to each other. Online the pages come from GitHub and the server is your Supabase function.
export const API = location.hostname.endsWith('.github.io') ? 'https://kddgpawimftuggvgvfxr.supabase.co/functions/v1/onboarding' : '';
export const ROOT = new URL('./', import.meta.url).href; // the folder these pages live in, ending in /
/** page('r', token) is the client's private form link, page('admin') the admin. */
export const page = (kind, key = '') => ROOT + kind + '/' + (key ? '?' + key : '');
/** The key after ? in this page's address: a form name, a private link or a page name. */
export const key = () => decodeURIComponent(location.search.slice(1).split('&')[0]);

const esc = (code, tag) => String(code ?? '').replace(new RegExp(`</${tag}`, 'gi'), `<\\/${tag}`);
let loads = 0;
/** Runs your own HTML, CSS and JavaScript in a sandbox: it cannot see this page, its sign-in or anyone's answers. */
export function sandbox(frame, { html = '', css = '', js = '', width }, grow) {
  const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base target="_blank"><style>body{margin:0;font-family:system-ui,sans-serif}${esc(css, 'style')}</style></head><body>${Number(width) ? `<div style="max-width:${Number(width)}px;margin:0 auto">${html}</div>` : html}`
    + (grow ? `<script>new ResizeObserver(() => parent.postMessage({ height: document.documentElement.scrollHeight }, '*')).observe(document.documentElement)<\/script>` : '')
    + `<script>${esc(js, 'script')}<\/script></body></html>`;
  frame.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups allow-modals');
  frame.onload = () => frame.contentWindow.postMessage({ html: doc }, '*');
  frame.src = `${ROOT}frame.html?${++loads}`;
  return frame;
}
