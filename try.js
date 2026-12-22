// Stands in for the server inside a builder's preview, so the real client pages run on unsaved work and nothing is stored or sent.
import { problems, graded, isInput, clean, publicDef, watchOnly } from './rules.js';
import { startPage, portalPages } from './blocks.js';

const copy = x => JSON.parse(JSON.stringify(x));
const stop = (text, status = 400) => { throw Object.assign(new Error(text), { status }); };

/** look: { parts: { header, footer, widgets }, language } */
export function tryForm(source, look) {
  const def = copy(source), questions = def.sections.flatMap(s => s.questions), { finish } = def;
  const S = { data: {}, files: [], status: 'draft', section: null, done: [], submitted: null, messages: [] };
  const say = text => { S.messages.push({ kind: 'client', text, at: new Date().toISOString() }); return { ok: true }; };
  return async (method, url, body, file) => {
    if (url === '/api/f/try') return { ...startPage(def), ...look, canResume: false, anonymous: false };
    if (url.endsWith('/start')) return { token: 'try' };
    const [, what = '', which] = /^\/api\/r\/try(?:\/(\w+))?(?:\/(.+))?$/.exec(url) ?? stop('This part does not run in the preview.');
    if (!what && method === 'GET') return { ...copy(S), ...look, def: publicDef(def), client: { name: 'Example Client', company: 'Example Company' }, paid: false, methods: finish.payAmount ? [{ id: 'try', label: 'the methods you set up' }] : [], waiting: [], maxUpload: 25 * 1048576,
      due: finish.payAmount ? { text: `${finish.payAmount} ${finish.payCurrency || 'USD'}`, label: finish.payLabel } : null };
    if (method === 'PATCH') {
      for (const [k, v] of Object.entries(body.changes ?? {})) { const q = questions.find(x => x.name === k && isInput(x) && x.type !== 'file'); if (q) S.data[k] = clean(q, v); else if (k.endsWith('__other')) S.data[k] = v; }
      S.done = [...body.done ?? S.done]; S.section = body.section ?? S.section; return {};
    }
    if (what === 'check') return { wrong: problems(def, S.data).filter(x => x.section === body.section && graded(questions.find(q => q.name === x.name))) };
    if (what === 'files' && method === 'POST') { const f = { id: S.files.length + 1, name: file.name, size: file.size }; S.files.push(f); S.data[which] = [...S.data[which] ?? [], f.id]; return copy(f); }
    if (what === 'files') { S.files = S.files.filter(f => f.id !== Number(which)); for (const q of questions) if (q.type === 'file') S.data[q.name] = S.data[q.name]?.filter(x => x !== Number(which)); return {}; }
    if (what === 'submit') { const errors = problems(def, S.data); if (errors.length) stop('A few answers need another look.', 422); S.status = watchOnly(def) ? 'complete' : 'submitted'; S.submitted = new Date().toISOString(); return { ok: true }; }
    if (what === 'message') return say(body.text);
    return stop(what === 'pay' ? 'This is a preview, so nothing is charged.' : 'This part does not run in the preview.');
  };
}

const DAY = 864e5, ago = n => new Date(Date.now() - n * DAY).toISOString();
/** state(): { def, look, forms, signedOut } as they are at that moment. */
export const tryPortal = state => async (method, url, body) => {
  const { def, look, forms, signedOut } = state();
  if (url.startsWith('/api/portal/config')) return copy({ def: { design: def.design, signIn: def.signIn }, ...look, canEmail: true, register: true, support: '' });
  if (url.startsWith('/api/portal/me') && method === 'GET') {
    if (signedOut) stop('Sign in first.', 401);
    const guides = forms.filter(x => x.kind === 'guide'), rest = forms.filter(x => x.kind !== 'guide'), row = (x, i) => ({ survey: x.kind === 'survey', token: 'try', title: x.title, status: i ? 'submitted' : 'draft', done: i ? x.sections : 1, total: x.sections, updated: ago(i + 1), submitted: i ? ago(i + 1) : null });
    return copy({ name: 'Ada Example', email: 'ada@example.com', company: 'Example Company', phone: '', portal: { title: def.title, welcome: def.welcome, pages: portalPages(def), widgets: look.parts.widgets },
      guides: (guides.length ? guides : [{ title: 'Your first visual onboard', sections: 4 }]).map((x, i) => ({ slug: 'try', title: x.title, description: '', folder: x.folder ?? '', cover: x.cover, total: x.sections, minutes: 0, done: 0, finished: false })),
      forms: (rest.length ? rest : [{ title: 'Your first form', sections: 3 }]).slice(0, 2).map(row), open: rest.slice(2, 5).map(x => ({ slug: 'try', title: x.title })),
      messages: [{ kind: 'agency', text: 'Welcome! Write to us here at any time.', at: ago(2) }], payments: [{ amount: '$250.00', status: 'paid', at: ago(3) }], files: [{ id: 0, name: 'logo.png', size: 48000, token: 'try' }] });
  }
  if (url.endsWith('/logout') || url.endsWith('/login')) return {};
  return stop('This is a preview. In the real portal this works for your client.');
};
/** What a header, footer and widgets look like to the client pages. */
export const lookOf = (design, find, widgets, language) => ({ parts: { header: find('header', design.header) ?? null, footer: find('footer', design.footer_id) ?? null, widgets }, language: design.language || language || 'en' });
