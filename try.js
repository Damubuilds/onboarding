// Stands in for the server inside a builder's preview, so the real client pages run on unsaved work and nothing is stored or sent.
import { problems, graded, isInput, clean, publicDef, watchOnly } from './rules.js';
import { startPage, portalPages, pageParts } from './blocks.js';
/** Free times come from your own calendar, also in a preview. Loaded only when asked: the page code needs a browser. */
const api = async (...x) => (await import('./ui.js')).api(...x);

const copy = x => JSON.parse(JSON.stringify(x));
const stop = (text, status = 400) => { throw Object.assign(new Error(text), { status }); };

/** look: { parts: { header, footer, widgets }, language } */
export function tryForm(source, look) {
  const def = copy(source), questions = def.sections.flatMap(s => s.questions), { finish } = def;
  const S = { data: {}, files: [], status: 'draft', section: null, done: [], submitted: null, messages: [], shared: [] };
  const say = (text, files = []) => { S.messages.push({ id: S.messages.length + 1, kind: 'client', text: text || files.map(f => f.name).join(', '), files, at: new Date().toISOString() }); return { ok: true }; }, sent = [];
  return async (method, url, body, file) => {
    if (url.startsWith('/api/times')) return api('GET', url);
    if (url === '/api/f/try') return { ...startPage(def), ...look, canResume: false, anonymous: false };
    if (url.endsWith('/start')) return { token: 'try' };
    const [, what = '', which] = /^\/api\/r\/try(?:\/(\w+))?(?:\/(.+))?$/.exec(url) ?? stop('This part does not run in the preview.');
    if (!what && method === 'GET') return { ...copy(S), ...look, def: publicDef(def), client: { name: 'Example Client', company: 'Example Company' }, paid: false, prefill: !(def.design?.look === 'course' && def.sections.some(s => s.questions.some(q => q.type === 'video'))) && def.design?.prefill !== 'off' ? 'plain' : '', methods: finish.payAmount ? [{ id: 'try', label: 'the methods you set up' }] : [], waiting: [], maxUpload: 25 * 1048576,
      due: finish.payAmount ? { text: `${finish.payAmount} ${finish.payCurrency || 'USD'}`, label: finish.payLabel, first: false } : null };
    if (method === 'PATCH') {
      for (const [k, v] of Object.entries(body.changes ?? {})) { const q = questions.find(x => x.name === k && isInput(x) && x.type !== 'file'); if (q) S.data[k] = clean(q, v); else if (k.endsWith('__other') || k.startsWith('note:')) S.data[k] = v; }
      S.done = [...body.done ?? S.done]; S.section = body.section ?? S.section; return {};
    }
    if (what === 'check') return { wrong: problems(def, S.data).filter(x => x.section === body.section && graded(questions.find(q => q.name === x.name))) };
    if (what === 'files' && method === 'POST') { const f = { id: S.files.length + 1, name: file.name, size: file.size }; S.files.push(f); S.data[which] = [...S.data[which] ?? [], f.id]; return copy(f); }
    if (what === 'files') { S.files = S.files.filter(f => f.id !== Number(which)); for (const q of questions) if (q.type === 'file') S.data[q.name] = S.data[q.name]?.filter(x => x !== Number(which)); return {}; }
    if (what === 'submit') { const errors = problems(def, S.data); if (errors.length) stop('A few answers need another look.', 422); S.status = watchOnly(def) ? 'complete' : 'submitted'; S.submitted = new Date().toISOString(); return { ok: true }; }
    if (what === 'message') return say(body.text, sent.filter(f => body.files?.includes(f.id)));
    if (what === 'messages') return copy({ messages: S.messages });
    if (what === 'read') return {};
    if (what === 'attach') { const f = { id: 'sent' + sent.length, name: file.name, size: file.size }; sent.push(f); return copy(f); }
    if (what === 'book') { say(`Booking request: ${body.title || 'Call'}, ${body.at ? new Date(body.at).toLocaleString() : `${body.date} ${body.time}`}.`); return { ok: true, status: 'requested' }; }
    if (what === 'prefill') stop('In the live form this reads the website or file and suggests answers.');
    return stop(what === 'pay' ? 'This is a preview, so nothing is charged.' : 'This part does not run in the preview.');
  };
}

const DAY = 864e5, ago = n => new Date(Date.now() - n * DAY).toISOString();
/** state(): { def, look, forms, signedOut } as they are at that moment. */
export const tryPortal = state => async (method, url, body) => {
  const { def, look, forms, signedOut } = state();
  if (url.startsWith('/api/times')) return api('GET', url);
  if (url.startsWith('/api/portal/config')) return copy({ def: { design: def.design, signIn: def.signIn }, ...look, canEmail: true, register: true, support: '' });
  if (url.startsWith('/api/portal/me') && method === 'GET') {
    if (signedOut) stop('Sign in first.', 401);
    const item = (x, i) => ({ kind: x.kind ?? 'form', title: x.title, description: '', course: {}, folder: x.folder ?? '', cover: x.cover ?? '', questions: 1, required: 0, minutes: 0, sections: Array.from({ length: x.sections || 1 }, (_, n) => ({ id: 's' + n, title: `Part ${n + 1}`, module: '', minutes: 0, kind: 'Questions', thumb: '' })),
      ...(i % 3 === 2 ? { slug: 'try' } : { token: 'try' + i, status: i % 3 ? 'submitted' : 'draft', finished: i % 3 === 1, done: i % 3 ? Array.from({ length: x.sections || 1 }, (_, n) => 's' + n) : ['s0'], updated: ago(i + 1), submitted: i % 3 ? ago(i + 1) : null }) });
    return copy({ name: 'Ada Example', email: 'ada@example.com', company: 'Example Company', phone: '', about: {}, shelf: {}, portal: { title: def.title, welcome: def.welcome, pages: portalPages(def), widgets: look.parts.widgets },
      library: (forms.length ? forms.slice(0, 12) : [{ title: 'Your first form', sections: 3 }, { kind: 'guide', title: 'Your first visual onboard', sections: 4 }]).map(item),
      maxUpload: 25 * 1048576, messages: [{ id: 1, kind: 'agency', text: 'Welcome! Write to us here at any time.', at: ago(2), fresh: true, files: [] }], menu: [], bookings: [{ id: 1, title: 'Kick-off call', starts: ago(-3), minutes: 30, state: 'confirmed', status: 'Confirmed' }], payments: [{ amount: '$250.00', status: 'paid', at: ago(3) }], files: [{ id: 0, name: 'brand-guide.pdf', size: 48000, token: 'try', who: '', form: 'Example form', created: ago(4) }, { id: 1, name: 'welcome.pdf', size: 90000, token: 'try', who: 'agency', created: ago(2) }] });
  }
  if (url.endsWith('/logout') || url.endsWith('/login')) return {};
  return stop('This is a preview. In the real portal this works for your client.');
};
/** state(): { p, design, look, visitor } as they are at that moment. */
export const tryPage = state => async (method, url) => {
  const { p, design, look, visitor } = state(), { blocks = [], ...meta } = p.meta;
  if (url.startsWith('/api/times')) return api('GET', url);
  if (!url.startsWith('/api/p/')) stop('This is a preview, so nothing is sent.');
  if (visitor && meta.who === 'clients') stop('This page is for clients. Sign in to see it.', 401);
  return copy({ title: p.title || 'Untitled page', css: p.css, js: p.js, meta, blocks, parts: pageParts(p.html), client: !visitor, design, language: look.language, ...look.parts });
};
/** What a header, footer and widgets look like to the client pages. */
export const lookOf = (design, find, widgets, language) => ({ parts: { header: design.header === 'none' ? null : find('header', design.header) ?? null, footer: design.footer_id === 'none' ? null : find('footer', design.footer_id) ?? null, widgets }, language: design.language || language || 'en' });
