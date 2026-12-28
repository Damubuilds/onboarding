import { h, api, toast, copy, dialog, field, theme, when, safeUrl, fileUrl, size, crumbs, inLines, kept, keep, tool, icon, modeOf, modeButton, trying } from './ui.js';
import { groupOf, isInput, isCourse, watchOnly, answered, hiddenNames, openSections, checkAnswer, answers, letter, fill, zoneName, EDITABLE, STATUS } from './rules.js';
import { links, headerBar, footerBar, brand as logo } from './parts.js';
import { t, setLang, lang } from './lang.js';
import { API, page, key as keyOf } from './site.js';
import { live, content } from './messages.js';
import { askTime } from './book.js';
import { lessonOf, coverOf } from './blocks.js';
import { hero, tabs, upNext, glance, layout, lessonsPanel, labelOf, length, countText, askText } from './course.js';

const app = document.getElementById('app');
const kind = location.pathname.split('/').at(-2), key = keyOf();
const base = `/api/r/${key}`, store = `onboarding:${key}`;
let S; // everything the server knows about this response
let L; // the conversation, kept up to date
let me; // the client signed in on this device, if there is one
let at = 0; // index among the open sections; equal to their number on the review page
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone; // a booking time is the client's own
/** Set by the portal when this was opened from its library, so the trail leads back there. */
const from = (() => { try { const x = JSON.parse(sessionStorage.getItem('library')); return x?.key === key ? x : null; } catch { return null; } })();
const desk = () => from?.href.replace(/#$/, '') ?? page('portal'); // the portal they came from, or yours
const trail = (...here) => crumbs([me && [t('Dashboard'), desk()], ...(me && from ? [[from.name, from.href + from.list], ...(from.folder ? from.folder.split('/') : []).map((x, i, a) => [x, `${from.href}in/${from.list}/${encodeURIComponent(a.slice(0, i + 1).join('/'))}`])] : []), ...here]);
const steps = () => openSections(S.def, S.data), course = () => isCourse(S.def), open = () => EDITABLE.includes(S.status) || editing;
/** With "one after another" on, a lesson opens once the ones before it are done. */
const nextUp = () => S.def.course?.inOrder && course() && open() && !editing ? steps().findIndex(s => !S.done.includes(s.id)) : -1, locked = i => nextUp() >= 0 && i > nextUp();
let wrong = {}; // answers the server found wrong, until they are changed: the right ones are never sent here
const watched = new Set(), check = q => checkAnswer(q, S.data) || wrong[q.name] || '';
let pending = {}, timer, saving, retry = 2000, saveLabel;

let parts = {}; // the saved header and footer, if this form uses them
const brand = d => !parts.header && h('div.brand', null, logo(d)), headLinks = d => !parts.header && h('nav', null, links(d.headerLinks));
function render(...content) { app.replaceChildren(...[parts.header && headerBar(parts.header, { widgets: parts.widgets }), ...content, parts.footer && footerBar(parts.footer, { widgets: parts.widgets })].filter(Boolean)); }
function dress(x, design) {
  parts = x.parts; setLang(x.language); document.documentElement.lang = lang();
  theme(document.documentElement, design);
  if (!document.getElementById('custom') && design.css) document.head.append(h('style', { id: 'custom' }, design.css));
}
/** The bar on top of every page here: back to the dashboard or sign in, book a time, light or dark. x: what the server sent for this page. */
function topBar(x, d, before, middle, ...more) {
  const c = x.course ?? x.def?.course, link = safeUrl(c?.booking), kindKey = `${kind}/${key}`;
  const book = d.booking !== 'off' && !x.anonymous && (link ? h('a.btn.tool', { href: link, target: '_blank', rel: 'noopener', title: t('Book a time'), 'aria-label': t('Book a time') }, icon('cal'), h('span', null, t('Book a time')))
    : tool('cal', t('Book a time'), () => askTime(kind === 'r' ? base + '/book' : me ? '/api/portal/book' : '/api/book', kind !== 'r' && !me, () => L?.refresh())));
  const signIn = () => { if (trying) return toast(t('This is a preview, so nothing is sent.'), true); if (S?.canAccount || S?.canLink) return access(); portalNext(); };
  const portalNext = () => { try { sessionStorage.setItem('next', kindKey); } catch { /* private mode: they open the link again */ } location.href = page('portal'); };
  /** Halfway through a form: a login for the same email keeps this form and its messages in one place. */
  const access = () => { const d = dialog(t('Sign in'), h('div', null, S.canAccount ? account('dialogpw') : [h('p', null, t('We can email you a link to set a password. It goes to the address you gave on this form, so this form and its messages will be in your dashboard.')),
    h('div.go', null, h('button.btn.primary', { type: 'button', onclick: async e => { const b = e.currentTarget; b.disabled = true; try { await api('POST', base + '/login'); d.close(); toast(t('Check your email. The link works for one hour.')); } catch (x) { toast(x.message, true); b.disabled = false; } } }, t('Email me the link')))]), [h('button.btn', { type: 'button', onclick: portalNext }, t('I already have a login'))]); };
  return h('div.top', null, before, me && tool('back', t('Dashboard'), desk(), '.back'), brand(d), headLinks(d), middle || h('span.grow'), ...more, h('div.tools', null, L?.button(act(messages)), book, modeButton(d), !me && !editing && tool('user', t('Sign in'), signIn, '.signin')));
}
const account = id => h('form', { onsubmit: async e => { e.preventDefault(); try { await api('POST', `${base}/account`, Object.fromEntries(new FormData(e.target))); location.href = page('portal'); } catch (x) { toast(x.message, true); } } },
  h('p', { style: 'margin-bottom:14px' }, t('Set a password to see all your forms and payments in one place.')), h('div.q', null, h('label', { for: id }, t('New password')), h('p.help', null, t('At least 10 characters')), h('input', { id, name: 'password', type: 'password', autocomplete: 'new-password', minlength: 10, required: true })), h('div.go', null, h('button.btn.primary', null, t('Create a login'))));
/** Signed in, but this form was started with another email: without this its answers and messages never show in their dashboard. */
const joinNote = () => me && S.canJoin && h('div.notice.noprint', { role: 'status' }, h('strong', null, t('This form is not in your dashboard yet')), t('It was filled in with another email. Add it to keep its answers and messages with the rest.'),
  h('div', { style: 'margin-top:12px' }, h('button.btn.primary', { type: 'button', onclick: act(async () => { if (!await save()) return; await api('POST', '/api/portal/join', { token: key }); toast(t('Added to your dashboard')); location.reload(); }) }, t('Add to my dashboard'))));
const footer = d => (d.footer || d.footerLinks?.length > 0) && h('footer.foot', null, d.footer, links(d.footerLinks));
const pageTitle = (title, lead, kicker) => h('header', null, kicker && h('p.kicker', null, kicker), h('h1', { tabindex: -1 }, title), lead && h('p.lead', null, lead));

// ── Start page ────────────────────────────────────────────────
async function start() {
  if (!key) {
    const { slug } = await api('GET', '/api/f');
    if (slug) return location.replace(page('f', slug));
    throw Object.assign(new Error(t('There is no open form right now. Ask us for your link.')), { status: 404 });
  }
  const f = await api('GET', `/api/f/${encodeURIComponent(key)}`); me = f.me;
  dress(f, f.design);
  document.title = [f.title, f.design.brand].filter(Boolean).join(' | ');
  const err = h('p.err', { role: 'alert' });
  const input = (label, name, type, autocomplete, required) => h('div.q', null, h('label', { for: name }, label, required && h('span.req', null, t(' Required'))), h('input', { id: name, name, type, autocomplete, required }));
  const locked = i => !!f.course.inOrder && i > 0, look = isCourse(f), blocks = f.blocks.length > 0 && h('div.blocks', null, content(f.blocks, { widgets: parts.widgets })), top = topBar(f, f.design), known = me && !f.anonymous;
  const minutes = f.sections.reduce((a, s) => a + s.minutes, 0);
  const book = look && safeUrl(f.course.booking);
  const form = h('form.card.q', { onsubmit: async e => {
        e.preventDefault();
        const btn = e.target.querySelector('.primary'); btn.disabled = true; err.textContent = '';
        try { const { token } = await (known ? api('POST', '/api/portal/start', { slug: key }) : api('POST', `/api/f/${key}/start`, Object.fromEntries(new FormData(e.target)))); location.href = page('r', token) + (chosen ? '#s=' + encodeURIComponent(chosen) : ''); }
        catch (x) { err.textContent = x.message; btn.disabled = false; }
      } },
      look && h('h2', null, t('Start here')), h('ul.facts', { style: 'margin-top:0' },
        f.questions > 0 && h('li', null, t(f.sections.length > 1 && f.questions > 1 ? look ? '{sections} lessons and {questions} questions.' : '{sections} sections and {questions} questions.' : f.questions === 1 ? 'One question.' : '{questions} questions.', { ...f, sections: f.sections.length }), ' ', f.questions > 1 && t(!f.required ? 'Skip anything that does not apply.' : f.required === f.questions ? 'All of them are required.' : '{required} required, so skip anything that does not apply.', f)),
        minutes > 0 && h('li', null, t('Takes about {time}.', { time: length(minutes) })),
        h('li', null, t(f.questions ? 'Every answer saves as you type.' : 'Your progress is saved after every lesson.')),
        (f.questions > 0 || !f.anonymous) && h('li', null, t(f.anonymous ? 'Your answers are anonymous.' : 'You get a private link, so you can stop and come back on any device.'))),
      known && h('p.signed', null, h('strong', null, me.name || me.email), h('small', null, t(me.begun ? 'You already started this. Your answers are waiting.' : 'Signed in as {email}', me))),
      !f.anonymous && !known && h(look ? 'div.line' : 'div', null, input(t('Your name'), 'name', 'text', 'name', true), input(t('Work email'), 'email', 'email', 'email', true), input(t('Company'), 'company', 'text', 'organization')),
      err, h('div.go', null, book && h('a.btn', { href: book, target: '_blank', rel: 'noopener' }, t('Book a call')), f.canResume && !known && h('button.btn', { type: 'button', onclick: async () => {
        const email = document.getElementById('email');
        if (!email.reportValidity()) return;
        try { await api('POST', `/api/f/${key}/resume`, { email: email.value }); toast(t('If you already started, your link is on its way to that email.')); } catch (x) { toast(x.message, true); }
      } }, t('Email me my existing link')), h('button.btn.primary', null, t(known && me.begun ? 'Continue' : 'Start'))));
  const image = coverOf(f.course, f.sections); let chosen; // the lesson or section they pressed
  const from1 = i => { chosen = f.sections[i].id; go(); }, go = () => { const name = document.getElementById('name'); if (name && !name.value) { form.scrollIntoView({ block: 'center' }); name.focus({ preventScroll: true }); toast(t('Tell us who you are, then it opens.')); } else form.requestSubmit(); };
  if (!look) return render(top, h('main', null, h('div.page', null, trail([f.title])), h('div.page.paper', null, image ? [hero({ title: f.title, label: labelOf(f.course), meta: [countText(f.sections), length(minutes)].filter(Boolean).join(' · '), image, slim: true }), f.description && h('p.lead', { style: 'margin:0 0 24px' }, f.description)] : pageTitle(f.title, f.description, labelOf(f.course)), blocks, form), h('div.page', null, f.sections.length > 1 && lessonsPanel(f.sections, { cover: image, done: [], open: from1 }), footer(f.design))));
  render(top, layout([trail([f.title]), hero({ title: f.title, label: labelOf(f.course), meta: [countText(f.sections), length(minutes), f.course.host].filter(Boolean).join(' · '), image, play: () => { chosen = null; go(); }, playLabel: t('Start') }), blocks, form, tabs({ ...f, lessons: f.sections }, { cover: image, done: [], open: from1, locked }), footer(f.design)],
    [glance(f.course, f.sections), lessonsPanel(f.sections, { cover: image, done: [], open: from1, locked })]));
}

// ── Saving ────────────────────────────────────────────────────
const remember = () => { try { Object.keys(pending).length ? localStorage.setItem(store, JSON.stringify(pending)) : localStorage.removeItem(store); } catch { /* private mode: the server copy still saves */ } };
function showSave(text, bad) { if (saveLabel) { saveLabel.textContent = text; saveLabel.className = bad ? 'save bad' : 'save'; } }

function change(name, value) {
  S.data[name] = pending[name] = value; delete wrong[name];
  remember(); showSave(t('Saving'));
  clearTimeout(timer); timer = setTimeout(save, 700);
}
async function save() {
  clearTimeout(timer);
  if (!open()) return true; // a finished guide is only watched again
  while (saving) await saving.catch(() => {});
  const changes = pending; pending = {};
  saving = api('PATCH', base, { changes, done: S.done, section: steps()[at]?.id });
  try { await saving; retry = 2000; remember(); showSave(t('Saved')); return true; }
  catch (e) {
    pending = { ...changes, ...pending }; remember();
    if (e.status === 409 || e.status === 404) { showSave(t('Not saved'), true); toast(e.message, true); return false; }
    showSave(t('Offline. Your answers are kept on this device.'), true);
    timer = setTimeout(save, retry = Math.min(retry * 2, 60000));
    return false;
  } finally { saving = null; }
}
addEventListener('online', () => S && Object.keys(pending).length && save());
addEventListener('beforeunload', e => { if (Object.keys(pending).length) { save(); e.preventDefault(); } });

// ── Form ──────────────────────────────────────────────────────
const counts = (s, hidden) => {
  const qs = s.questions.filter(q => isInput(q) && !hidden.has(q.name));
  return { total: qs.length, filled: qs.filter(q => answered(S.data[q.name])).length, bad: qs.some(q => answered(S.data[q.name]) ? check(q) : S.done.includes(s.id) && q.required) };
};

const ending = () => t(watchOnly(S.def) ? 'Finished' : open() ? 'Review and submit' : 'Your answers');
function progress() {
  const list = steps(), asking = course() ? list : list.filter(s => s.questions.some(isInput)), done = asking.filter(s => S.done.includes(s.id)).length, pct = Math.round(done / (asking.length || 1) * 100), style = S.def.design.progress;
  const text = at < list.length ? t(course() ? 'Lesson {n} of {total}' : 'Section {n} of {total}', { n: at + 1, total: list.length }) : ending();
  if (style === 'percent') return h('div.progress', null, h('span.percent', null, `${pct}%`), text);
  if (style === 'steps' || style === 'dots') return h('div.progress', null, h(style === 'dots' ? 'div.pips.dots' : 'div.pips', { 'aria-hidden': 'true' },
    list.map((s, i) => h(i === at ? 'i.now' : S.done.includes(s.id) ? 'i.done' : 'i'))), text);
  return h('div.progress', null, h('div.track', { 'aria-hidden': 'true' }, h('i', { style: `width:${pct}%` })), text);
}

function sideList() {
  const hidden = hiddenNames(S.def, S.data);
  return [h('h2', null, t('Form sections')), h('ol.steps', null, steps().map((s, i) => {
    const c = counts(s, hidden), done = S.done.includes(s.id);
    return h('li', null, h(`button${c.bad ? '.bad' : done ? '.done' : ''}`, { type: 'button', 'aria-current': i === at ? 'step' : null, onclick: () => go(i) },
      h('span', null, s.title), h('small', null, c.bad ? t('Check') : done ? t('Done') : c.total ? `${c.filled}/${c.total}` : '')));
  }), h('li', null, h('button', { type: 'button', 'aria-current': at === steps().length ? 'step' : null, onclick: () => go(steps().length) }, h('span', null, t('Review and submit')))), h('li.phonecopy', null, h('button', { type: 'button', onclick: () => copy(location.href.split('#')[0]) }, h('span', null, t('Copy my link')))))];
}

const act = fn => async e => { try { await fn(e); } catch (x) { toast(x.message, true); } };
/** The conversation, open to the client at any point of the form. */
async function messages() { // the course look has them under the player
  if (talk?.isConnected) { talk.pick('ask'); talk.scrollIntoView({ block: 'center' }); return talk.querySelector('textarea').focus({ preventScroll: true }); }
  dialog(t('Messages'), h('div', null, S.def.title && h('p.notetext', { style: 'margin-bottom:14px' }, t('About {form} only. All your messages are in your dashboard.', { form: S.def.title })), L.box()));
}
const copyTool = () => tool('link', t('Copy my link'), () => copy(location.href.split('#')[0]), '.copy');
const sharedCard = () => S.shared?.length > 0 && h('section.card.noprint', { style: 'margin-top:20px' }, h('h2', null, t('Files from us')), h('ul.rows', null, S.shared.map(f => h('li', null, h('a', { href: fileUrl(f.id, f.token), target: '_blank', rel: 'noopener' }, f.name), h('span', null, size(f.size))))));
/** The course look: the player or a title picture, progress, the lesson, then the tabs. */
let talk;
const place = () => [trail([S.def.title, () => go(0)], [steps()[at]?.title ?? ending()]), joinNote()];
function courseFrame(body, stage, lesson) {
  const d = S.def.design, c = S.def.course ?? {}, list = steps(), lessons = list.map(lessonOf), cover = coverOf(c, lessons);
  const o = { cover, done: S.done, at, locked, open: i => go(i), after: [!watchOnly(S.def) && h('button.also', { type: 'button', 'aria-current': at === list.length ? 'step' : null, onclick: () => go(list.length) }, ending()), h('button.also.phonecopy', { type: 'button', onclick: () => copy(location.href.split('#')[0]) }, t('Copy my link'))] };
  const ask = () => L.box(text => list[at] && text.trim() ? `${list[at].title}: ${text}` : text);
  saveLabel = h('span.save', { role: 'status' }, open() ? t(Object.keys(pending).length ? 'Saving' : 'Saved') : '');
  talk = tabs({ description: S.def.description, course: { ...c, files: [...c.files ?? [], ...(S.shared ?? []).map(f => ({ label: f.name, size: size(f.size), href: fileUrl(f.id, f.token) }))] }, lessons }, o, ask, lesson);
  render(topBar(S, d, null, progress(), saveLabel, copyTool()),
    layout([place(), stage, body, talk, footer(d)], [upNext(lessons, o), lessonsPanel(lessons, o), glance(c, lessons)]));
}
function frame(content, stage, lesson) {
  if (course()) return courseFrame(content, stage, lesson);
  const d = S.def.design, side = h('nav.side', { id: 'sections', 'aria-label': t('Form sections') }, sideList()), away = kept('menu') === 'away';
  saveLabel = h('span.save', { role: 'status' }, t(Object.keys(pending).length ? 'Saving' : 'Saved'));
  const menu = h('button.btn.menu', { type: 'button', 'aria-controls': 'sections', 'aria-expanded': 'false', onclick: () => menu.setAttribute('aria-expanded', side.classList.toggle('open')) }, t('Sections'));
  const fold = h('button.fold', { type: 'button', 'aria-controls': 'sections', 'aria-expanded': String(!away), 'aria-label': t('Form sections'), onclick: () => { const off = shell.classList.toggle('folded'); keep('menu', off && 'away'); fold.setAttribute('aria-expanded', String(!off)); } }, '☰');
  const shell = h(away ? 'div.shell.folded' : 'div.shell', null, side, h('main', null, h('div.folder', null, fold), h('div.page', null, place()), content, h('div.page', null, sharedCard()), footer(d)));
  render(topBar(S, d, menu, progress(), saveLabel, copyTool()),
    shell);
}

/** Back on the phone or in the browser goes to the section before, not out of the form. Each section keeps how many came before it. */
let moved = false, skip = false;
addEventListener('popstate', () => {
  if (skip) { skip = false; return; }
  const n = Number(location.hash.replace(/\D/g, '')); if (!S || !n || !(open() || course())) return;
  document.querySelectorAll('dialog[open]').forEach(d => d.close()); go(n - 1, undefined, true);
});
/** Once it is sent, Back leaves the form in one step. */
const rewind = () => { const n = history.state?.n; if (n) { skip = true; history.go(-n); } };
async function go(i, focusName, back) {
  const only = watchOnly(S.def);
  if (locked(i)) { i = nextUp(); toast(t('Finish this lesson first.')); }
  at = Math.max(0, Math.min(i, steps().length - (only && open() ? 1 : 0)));
  const here = (editing ? '#edit' : '#') + (at + 1), before = history.state?.n ?? 0;
  if (moved && !back && !trying && location.hash !== here) history.pushState({ n: before + 1 }, '', here); else history.replaceState({ n: before }, '', here);
  moved = true;
  at < steps().length ? section(focusName) : only ? finished() : open() ? review() : status();
  scrollTo(0, 0);
  const target = focusName && app.querySelector(`.q[data-name="${focusName}"]`);
  if (target) { target.scrollIntoView({ block: 'center' }); target.querySelector('input, textarea, select')?.focus(); } else app.querySelector('h1')?.focus({ preventScroll: true });
  save();
}

/** Answers that were suggested and not looked at yet, by question. */
const suggested = new Set();
/** "Fill this in for me": their website and files give a first draft, which they check before anything is saved. */
function prefillBox() {
  if (!S.prefill || !open() || editing) return null;
  const run = () => {
    const typed = S.def.sections.flatMap(s => s.questions).filter(q => q.type === 'url' || /website|linkedin/i.test(q.label)).map(q => S.data[q.name]).filter(v => /^https?:\/\/\S+$/.test(v ?? '')).slice(0, 4);
    const site = h('textarea', { id: 'pf-links', rows: 2, placeholder: 'https://example.com', maxlength: 2000 }, typed.join('\n')), pick = h('input', { id: 'pf-files', type: 'file', multiple: true, accept: '.pdf,.docx,.pptx,.xlsx,.txt,.md,.csv,.html' + (S.prefill === 'ai' ? ',.png,.jpg,.jpeg,.webp' : '') }), words = h('textarea', { id: 'pf-text', rows: 3, maxlength: 60000 }), err = h('p.err', { role: 'alert' }), out = h('div', { 'aria-live': 'polite' });
    const find = h('button.btn.primary', { type: 'button', onclick: async () => {
      const links = site.value.split(/[\s,]+/).filter(Boolean); err.textContent = '';
      if (!links.length && !pick.files.length && !words.value.trim() && !S.known && !Object.keys(S.data).length) { err.textContent = t('Add a web address, a file or some text first.'); return; }
      find.disabled = true; out.replaceChildren(h('p.notetext', { role: 'status' }, h('i.spin', { 'aria-hidden': 'true' }), t('Reading. This can take a minute.')));
      try {
        if (!await save()) throw new Error(t('Your latest answers have not saved yet. Check your connection and try again.'));
        const files = []; for (const f of pick.files) files.push((await api('POST', base + '/attach', null, f)).id);
        const { answers: got, from, notes } = await api('POST', base + '/prefill', { links, files, text: words.value.trim() }); show(got, from, notes);
      } catch (e) { out.replaceChildren(); err.textContent = e.message; } finally { find.disabled = false; }
    } }, t('Read and suggest answers'));
    const show = (got, from, notes) => {
      const list = S.def.sections.flatMap(s => s.questions).filter(q => q.name in got), warn = notes.length > 0 && h('div.notice', null, notes.map(n => h('p', null, n)));
      if (!list.length) return out.replaceChildren(...[warn, h('p.notetext', null, t('We could not read enough to suggest anything. Try your website, a document with text in it, or paste a few lines about your business.'))].filter(Boolean));
      const row = q => h('label.choice.suggest', null, h('input', { type: 'checkbox', value: q.name, checked: true }), h('span', null, h('small', null, fill(q.label, S.data, S.client)), h('strong', null, [].concat(got[q.name]).join(', ')), from[q.name] && h('small', null, t('From {place}', { place: from[q.name] }))));
      const group = (title, about, qs) => { if (!qs.length) return null; const rows = qs.map(row), all = h('input', { type: 'checkbox', checked: true, onchange: () => { for (const r of rows) r.querySelector('input').checked = all.checked; } }), box = h('fieldset.found', null, h('legend', null, title), h('p.help', null, about), h('label.all', null, all, t('Use all of these')), h('div.choices', null, rows)); box.addEventListener('change', () => { const on = rows.filter(r => r.querySelector('input').checked).length; all.checked = on === rows.length; all.indeterminate = on > 0 && on < rows.length; }); return box; };
      const sure = list.filter(q => from[q.name]), guess = list.filter(q => !from[q.name]), boxes = [group(t('Found ({n})', { n: sure.length }), t('Taken from what you gave us.'), sure), group(t('Best guess ({n})', { n: guess.length }), t('Worked out from the kind of business you are. Check these, and untick what does not fit.'), guess)].filter(Boolean);
      const use = h('button.btn.primary', { type: 'button', onclick: () => { for (const i of boxes.flatMap(b => [...b.querySelectorAll('.suggest input:checked')])) { change(i.value, got[i.value]); suggested.add(i.value); } d.close(); toast(t('Added. Look through each section and change what is not right.')); go(at); } }, t('Use the ticked answers'));
      ask.hidden = true; out.replaceChildren(...[warn, h('p', { style: 'margin:18px 0 12px;font-weight:600' }, t(list.length === 1 ? 'We have one answer for you' : 'We have {n} answers for you', { n: list.length })), ...boxes, h('div.go.stick', null, use)].filter(Boolean));
    };
    const ask = h('div', null, h('p.notetext', null, t('Add your website or a file about your business. We read it and suggest answers. You decide which ones to use.')), S.known && h('p.help', null, t('What you told us in earlier forms is used too.')),
      h('div.q', null, h('label', { for: 'pf-links' }, t('Web addresses, one per line')), site), h('div.q', null, h('label', { for: 'pf-files' }, t('Files')), h('p.help', null, t('PDF, Word, PowerPoint, Excel or text. For LinkedIn: open your profile, choose More, then Save to PDF, and add that file.')), pick), h('div.q', null, h('label', { for: 'pf-text' }, t('Or paste text')), h('p.help', null, t('An email, notes, a price list or a copied profile.')), words), S.prefill === 'ai' && h('p.help', { style: 'margin-top:14px' }, t('An AI assistant, Claude by Anthropic, reads what you add.')), h('div.go', null, find));
    const d = dialog(t('Fill this in for me'), h('div', null, ask, err, out));
  };
  return h('section.prefill.noprint', null, icon('spark'), h('div', null, h('strong', null, t('Short on time?')), h('p', null, t('Let us suggest answers from your website or files.'))), h('button.btn', { type: 'button', onclick: run }, t('Fill this in for me')));
}
function section(problem) {
  const s = steps()[at], nodes = new Map();
  const showError = q => {
    const node = nodes.get(q.name), message = check(q);
    node.classList.toggle('invalid', !!message);
    node.querySelector('.err').textContent = message;
    node.querySelectorAll('input, select, textarea').forEach(i => i.setAttribute('aria-invalid', !!message));
    return message;
  };
  const refresh = () => {
    const hidden = hiddenNames(S.def, S.data);
    for (const [name, node] of nodes) node.hidden = hidden.has(name);
    app.querySelector('.side')?.replaceChildren(...sideList());
  };
  const ctx = {
    data: S.data, client: S.client, widgets: parts.widgets, get files() { return S.files; }, token: key,
    change(name, value) {
      change(name, value); refresh(); if (suggested.delete(name)) nodes.get(name)?.classList.remove('suggested');
      const q = s.questions.find(x => x.name === name);
      if (q && nodes.get(name).classList.contains('invalid')) showError(q);
    },
    async upload(q, list) {
      for (const file of list) {
        if (file.size > S.maxUpload) { toast(t('{file} is larger than {n} MB.', { file: file.name, n: Math.round(S.maxUpload / 1048576) }), true); continue; }
        toast(t('Uploading {file}', { file: file.name }));
        try { const f = await api('POST', `${base}/files/${q.name}`, null, file); S.files.push(f); S.data[q.name] = [...S.data[q.name] ?? [], f.id]; redraw(q); toast(t('{file} uploaded', { file: f.name })); }
        catch (e) { toast(t('{file} did not upload. {why}', { file: file.name, why: e.message }), true); }
      }
    },
    async removeFile(q, id) {
      try { await api('DELETE', `${base}/files/${id}`); S.files = S.files.filter(f => f.id !== id); S.data[q.name] = S.data[q.name].filter(x => x !== id); redraw(q); }
      catch (e) { toast(e.message, true); }
    },
  };
  const mustWatch = q => q.mustWatch && open() && !S.done.includes(s.id) && !watched.has(q.name) && !!nodes.get(q.name)?.querySelector('video');
  const draw = q => {
    const node = field(q.name === S.def.finish.bookTime ? { ...q, help: [q.help, t('Your own time, {zone}.', { zone: zoneName(zone) })].filter(Boolean).join(' ') } : q, ctx);
    if (!node) return null;
    if (q.type !== 'group' && groupOf(s, s.questions.indexOf(q))) node.classList.add('ingroup');
    nodes.set(q.name, node); if (suggested.has(q.name)) node.classList.add('suggested');
    const video = q.mustWatch && node.querySelector('video');
    if (video) { let far = 0; const seen = () => { watched.add(q.name); app.querySelector('.mustwatch')?.remove(); };
      video.addEventListener('timeupdate', () => { if (!video.seeking) far = Math.max(far, video.currentTime); if (video.duration - far < 0.7) seen(); });
      video.addEventListener('seeking', () => { if (mustWatch(q) && video.currentTime > far + 1) video.currentTime = far; });
      video.addEventListener('ended', seen); video.addEventListener('error', seen); // a video that cannot play must not lock the lesson
    }
    if (isInput(q)) node.addEventListener('focusout', () => answered(S.data[q.name]) && showError(q));
    return node;
  };
  const redraw = q => { const old = nodes.get(q.name); old.replaceWith(draw(q)); refresh(); };

  // In the course look the first video or picture of a lesson plays on top instead of inside the page
  const lead = course() && ['video', 'image', 'embed', 'html', 'widget', 'pdf', 'audio'].includes(s.questions[0]?.type) ? s.questions[0] : null, shown = lead && draw(lead), rest = s.questions.filter(q => q !== lead);
  const asks = s.questions.some(isInput), last = at === steps().length - 1, only = watchOnly(S.def);
  const agencyNote = S.status === 'changes' && S.asked;
  const form = h('form', { novalidate: true, onsubmit: act(async e => {
    e.preventDefault();
    const hidden = hiddenNames(S.def, S.data), wrongOnes = () => s.questions.filter(q => isInput(q) && !hidden.has(q.name) && showError(q));
    if (!open()) return go(at + 1); // finished: only looking back
    let bad = wrongOnes();
    if (!bad.length && s.questions.some(mustWatch)) return toast(t('Watch the video to the end to finish this lesson.'), true);
    if (!bad.length && open() && s.questions.some(q => q.checked && !hidden.has(q.name))) {
      if (!await save()) return;
      for (const x of (await api('POST', `${base}/check`, { section: s.id })).wrong) wrong[x.name] = x.message;
      bad = wrongOnes();
    }
    if (bad.length) { nodes.get(bad[0].name).querySelector('input, select, textarea, button')?.focus(); return toast(t(bad.length === 1 ? 'One answer needs another look.' : '{n} answers need another look.', { n: bad.length }), true); }
    if (open() && !S.done.includes(s.id)) S.done.push(s.id);
    last && open() && watchOnly(S.def) ? finish() : go(at + 1);
  }) }, rest.length > 0 && h('div.card', null, lead && asks && isInput(rest[0]) && h('header.asks', null, h('h2', null, t('Questions about this lesson')), s.questions.some(q => q.checked) && h('p.help', null, t('Your answers are checked before you go on.'))), inLines(rest, draw)),
  open() && !S.done.includes(s.id) && s.questions.some(mustWatch) && h('p.help.mustwatch', { style: 'margin-top:14px' }, t('Watch the video to the end to finish this lesson.')),
  h('div.go', null, at > 0 && h('button.btn', { type: 'button', onclick: () => go(at - 1) }, t('Back')), asks && open() && h('button.btn', { type: 'button', onclick: async () => { if (await save()) toast(t('Saved. You can close this page and come back with the same link.')); } }, t('Save')),
    h('button.btn.primary', null, (last ? '' : S.def.design.nextLabel) || t(!open() ? last ? 'Back to the end' : 'Next lesson' : only ? last ? 'Finish' : 'Mark complete and continue' : last ? 'Review answers' : asks ? 'Save and continue' : 'Continue'))));
  const note = agencyNote && h('div.notice', null, h('strong', null, t('We asked for a few changes')), agencyNote), about = course() && lessonOf(s), facts = about && [t('Lesson {n} of {total}', { n: at + 1, total: steps().length }), t(about.kind), askText(about), length(s.minutes)].filter(Boolean).join(' · ');
  const mine = 'note:' + s.id, lesson = { transcript: s.transcript, note: (open() || S.data[mine]) && (() => h('div.q', null, h('label', { for: 'mynote' }, t('Your notes for this lesson')), h('textarea', { id: 'mynote', rows: 6, maxlength: 5000, readonly: !open(), value: S.data[mine] ?? '', oninput: e => change(mine, e.target.value) }))) };
  if (course()) frame(h('div.page', null, note, at === 0 && prefillBox(), shown ? h('section.cpanel.title', null, s.module && h('p.kicker', null, s.module), h('h1', { tabindex: -1 }, s.title), h('p.muted', null, facts), s.description && h('p.lead', null, s.description)) : s.description && h('p.lead', { style: 'margin:0 0 18px' }, s.description), form), shown ? h('div.stage', null, shown) : hero({ title: s.title, label: s.module, meta: facts, image: about.thumb || S.def.course?.cover, slim: true }), lesson);
  else frame(h('div.page.paper', null, pageTitle(s.title, s.description, t('Section {x}', { x: letter(at) })), note, at === 0 && prefillBox(), form));
  refresh();
  if (!open()) for (const q of s.questions) if (isInput(q)) nodes.get(q.name)?.querySelectorAll('input, select, textarea, button').forEach(x => { x.disabled = true; });
  for (const q of s.questions) if (isInput(q) && (answered(S.data[q.name]) || q.name === problem)) showError(q);
}

/** One section of the answers at a time, with a menu to the others. It opens on the last one, or on the first that needs fixing. Printing shows them all. */
function answerCards(bad, edit) {
  const list = answers(S.def, S.data, S.files, S.client), cards = answerList(list, bad, edit); if (list.length < 2) return cards;
  const wrongIn = s => s.rows.some(r => bad.has(r.name)), got = s => s.rows.filter(r => r.answer).length, first = list.findIndex(wrongIn);
  const items = list.map((s, i) => h('button', { type: 'button', onclick: () => pick(i, true) }, h('span', null, s.title), h('small', { class: wrongIn(s) ? 'bad' : null }, wrongIn(s) ? t('Check') : `${got(s)}/${s.rows.length}`))), where = h('span.muted', null), prev = h('button.btn.icon', { type: 'button', 'aria-label': t('Previous'), onclick: () => pick(at1 - 1, true) }, icon('back')), next = h('button.btn.icon', { type: 'button', 'aria-label': t('Next'), onclick: () => pick(at1 + 1, true) }, icon('next')); let at1;
  const pick = (i, moved) => { at1 = i; cards.forEach((c, j) => c.classList.toggle('away', j !== i)); items.forEach((b, j) => j === i ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); prev.disabled = !i; next.disabled = i === cards.length - 1; where.textContent = t('Section {n} of {total}', { n: i + 1, total: cards.length }); if (moved) { items[i].parentElement.scrollTo({ left: items[i].offsetLeft - 40 }); } };
  pick(first < 0 ? list.length - 1 : first);
  const box = h('div.answered', null, h('div.answernav.noprint', null, h('nav', { 'aria-label': t('Your answers by section') }, items), h('div.stepper', null, prev, where, next)), h('div.answerpages', null, cards));
  requestAnimationFrame(() => { const nav = items[0].parentElement; nav.scrollLeft = items[at1].offsetLeft - 40; }); return box;
}
const answerList = (list, bad, edit) => list.map(s => [s, steps().findIndex(x => x.id === s.id)]).map(([s, i]) => h('section.card.review', null,
  h('h2', null, s.title, edit && h('button.btn.quiet.noprint', { type: 'button', 'aria-label': `${t('Edit')} ${s.title}`, onclick: () => go(i) }, t('Edit'))),
  h('dl', null, s.rows.map((r, j) => {
    const message = bad.get(r.name);
    return [r.group && r.group !== s.rows[j - 1]?.group && h('h3.groupname', null, r.group), h('div', null, h('dt', null, r.label), r.answer && h('dd', null, r.answer),
      message ? h('dd.err', null, message + ' ', h('button.clear', { type: 'button', onclick: () => go(i, r.name) }, t('Fix this'))) : !r.answer && h('dd.none', null, t('Skipped')))];
  }))));

function review() {
  const hidden = hiddenNames(S.def, S.data), list = steps().flatMap(s => s.questions.filter(q => isInput(q) && !hidden.has(q.name) && check(q)).map(q => ({ section: s.id, name: q.name, message: check(q) }))), bad = new Map(list.map(p => [p.name, p.message]));
  const left = course() && !editing ? steps().filter(s => !S.done.includes(s.id) && !list.some(p => p.section === s.id)) : [];
  const label = S.def.design.submitLabel || t('Submit my answers');
  const owes = S.due?.first && !S.paid && !S.waiting.length && !editing;
  const submit = editing ? h('button.btn.primary', { type: 'button', onclick: async () => { if (await save()) location.href = page('admin') + '#/submission/' + S.staff; } }, 'Finish editing') : h('button.btn.primary', { type: 'button', disabled: bad.size + left.length > 0 || owes, onclick: async () => {
    submit.disabled = true; submit.textContent = t('Submitting');
    try {
      if (!await save()) throw new Error(t('Your latest answers have not saved yet. Check your connection and try again.'));
      await api('POST', `${base}/submit`, { zone });
      await load(); status(); rewind(); scrollTo(0, 0); app.querySelector('h1').focus();
    } catch (e) { toast(e.message, true); if (e.status === 422) { for (const x of e.errors ?? []) wrong[x.name] = x.message; S.done = (await api('GET', base)).done; review(); } else { submit.disabled = false; submit.textContent = label; } }
  } }, label);
  frame(h('div.page', null, pageTitle(t('Review your answers'), t('Check everything below, then submit. You will still be able to read your answers afterwards.')),
    bad.size > 0 && h('div.notice.bad', { role: 'alert' }, h('strong', null, t(bad.size === 1 ? 'One answer needs fixing before you can submit' : '{n} answers need fixing before you can submit', { n: bad.size })),
      list.map(p => h('button.clear', { type: 'button', style: 'display:block', onclick: () => go(steps().findIndex(s => s.id === p.section), p.name) }, S.def.sections.flatMap(s => s.questions).filter(q => q.name === p.name).map(q => fill(q.label, S.data, S.client))[0]))),
    left.length > 0 && h('div.notice', null, h('details', { open: left.length < 4 }, h('summary', null, `${t('Still to finish')} (${left.length})`), left.map(s => h('button.clear', { type: 'button', style: 'display:block', onclick: () => go(steps().indexOf(s)) }, s.title)))),
    answerCards(bad, true), !editing && S.due?.first && payCard(async () => { await load(); review(); }, t('Pay to submit')), h('div.go', null, h('button.btn', { type: 'button', onclick: () => go(at - 1) }, t('Back')), submit)));
}

/** The end of a guide: every lesson must be done, then it is recorded and stays open to watch again. */
async function finish() {
  const left = steps().findIndex(s => !S.done.includes(s.id));
  if (left >= 0) { toast(t('One more lesson to finish first.')); return go(left); }
  try { if (!await save()) return; await api('POST', `${base}/submit`, { zone }); await load(); go(steps().length); } catch (e) { toast(e.message, true); }
}
function finished() {
  const f = S.def.finish;
  frame(h('div.page', null, f.message && h('p.lead', { style: 'margin:0 0 18px;white-space:pre-line' }, f.message), f.blocks?.length > 0 && h('div.blocks', null, content(f.blocks, { client: S.client, widgets: parts.widgets })), h('div.go', null, h('button.btn', { type: 'button', onclick: () => go(0) }, t('Watch again')))),
    hero({ title: f.title, label: S.def.title, meta: S.submitted && t('Finished {when}', { when: when(S.submitted) }), image: coverOf(S.def.course, steps().map(lessonOf)) }));
}

// ── After submitting ──────────────────────────────────────────
/** What they owe and every way to pay it. again: what to draw once they said they paid. */
function payCard(again, title) {
  const f = S.def.finish, label = (!S.waiting.length && title) || f.payLabel || S.due?.label; if (!(f.payLabel || S.due?.label)) return null;
  if (S.paid) return h('section.card.noprint', null, h('h2', null, label), h('p', null, t('Payment received. Thank you.')));
  const apple = globalThis.ApplePaySession?.canMakePayments?.(), ways = S.methods.filter(m => m.id !== 'stripe-apple' || apple); // the button only leads somewhere on an Apple device
  if (!ways.length && !safeUrl(f.payUrl) && !f.payInfo) return null;
  const payWith = m => async e => {
    e.target.disabled = true;
    try { if (!await save()) throw new Error(t('Your latest answers have not saved yet. Check your connection and try again.')); const out = await api('POST', `${base}/pay`, { method: m.id }); if (out.url) return location.assign(out.url); await again(); toast(t('Thank you. We will confirm when it arrives.')); }
    catch (x) { toast(x.message, true); e.target.disabled = false; }
  };
  return h('section.card.noprint.pay', null, h('h2', null, label), S.due && h('p.due', null, t('Amount due: {amount}', { amount: S.due.text })), f.payInfo && h('p.notetext', null, f.payInfo),
    h('div.paybuttons', null, ways.filter(m => m.info === undefined).map(m => h('button.btn.primary', { type: 'button', class: `btn primary way-${m.id}`, onclick: payWith(m) }, t('Pay with {method}', { method: t(m.label) })))),
    ways.filter(m => m.info !== undefined).map(m => h('div.payway', null, h('h3', null, t(m.label)), h('p.notetext', null, m.info), S.waiting.includes(m.id) ? h('p', null, t('Thank you. We will confirm when it arrives.')) : h('div.paybuttons', null, safeUrl(m.url) && h('a.btn', { href: m.url, target: '_blank', rel: 'noopener' }, t('Open {method}', { method: t(m.label) })), h('button.btn', { type: 'button', onclick: payWith(m) }, t('I have paid this way'))))),
    safeUrl(f.payUrl) && h('div.go', null, h('a.btn.primary', { href: f.payUrl, target: '_blank', rel: 'noopener' }, t('Go to payment'))));
}
function status() {
  saveLabel = null;
  const { design: d, finish: f } = S.def, order = ['submitted', 'review', 'approved', 'complete'], now = order.indexOf(S.status);
  render(topBar(S, d, null, null, copyTool()),
    h('main', null, h('div.page', null, trail([S.def.title, course() && (() => go(0))], [t('Your answers')]), joinNote(), h('section.card.success', null, h('h1', { tabindex: -1 }, f.title), f.message && h('p.lead', null, f.message)), course() && h('div.go.noprint', { style: 'margin-bottom:20px' }, h('button.btn', { type: 'button', onclick: () => go(0) }, t('Watch again'))), f.blocks?.length > 0 && h('div.blocks.noprint', null, content(f.blocks, { data: S.data, client: S.client, widgets: parts.widgets })),
      h('section.card.noprint', null, h('h2', null, t('Where things stand')), S.submitted && h('p', null, t('Submitted {when}', { when: when(S.submitted) })),
        h('ol.track-status', null, order.map((s, i) => h(`li${i < now || S.status === 'complete' ? '.done' : i === now ? '.now' : ''}`, { 'aria-current': i === now ? 'step' : null }, t(STATUS[s]))))),
      payCard(async () => { await load(); status(); }),
      h('section.card.noprint', null, h('h2', null, t('Messages')),
        L.box(),
        S.support && h('p.help', { style: 'margin-top:14px' }, t('Or email '), h('a', { href: `mailto:${S.support}` }, S.support))),
      sharedCard(), S.canAccount && h('section.card.noprint', null, h('h2', null, t('Create a login')), account('newpw')),
      h('div.go.noprint', { style: 'margin-bottom:20px' }, h('h2', null, t('Your answers')), h('div', { style: 'display:flex;gap:10px' }, h('button.btn', { type: 'button', onclick: () => print() }, t('Print')), h('a.btn', { href: `${API}${base}/pdf` }, t('Download PDF')))),
      answerCards(new Map(), false), footer(d))));
}

async function load() {
  S = await api('GET', base); me = S.me;
  dress(S, S.def.design);
  document.title = [S.def.title, S.def.design.brand].filter(Boolean).join(' | ');
  if (L) L.list = S.messages; else L = live(base, S.messages, S.def.design.brand, S.maxUpload);
}

document.documentElement.dataset.mode = modeOf(); // the waiting picture is already light or dark
const editing = location.hash.startsWith('#edit'); // a team member correcting answers
try {
  if (kind === 'f' || kind === 'c') await start(); // /c/ is the address of a visual onboard
  else {
    if (!key) throw Object.assign(new Error(t('This link is not complete. Open it again from the email we sent you.')), { status: 404 });
    await load();
    if (new URLSearchParams(location.search).has('paid')) {
      history.replaceState(null, '', `${location.pathname}?${key}`);
      const { paid } = await api('POST', `${base}/pay/check`);
      await load();
      if (!paid) toast(t('We are checking your payment. Reload this page in a minute if it still shows as due.'));
    }
    if (EDITABLE.includes(S.status) || (editing && S.staff) || (course() && watchOnly(S.def))) {
      if (open()) try { pending = JSON.parse(localStorage.getItem(store)) ?? {}; } catch { pending = {}; }
      Object.assign(S.data, pending); // anything typed while offline
      const wanted = /^#s=(.+)$/.exec(location.hash)?.[1], section1 = wanted ? steps().findIndex(s => s.id === decodeURIComponent(wanted)) : -1, hash = Number(location.hash.replace(/^#s=.*/, '').replace(/\D/g, '')), paidBack = S.due?.first && S.paid && !S.submitted;
      go(section1 >= 0 ? section1 : paidBack ? steps().length : hash ? hash - 1 : !open() ? steps().length : Math.max(0, steps().findIndex(s => s.id === S.section)));
    } else status();
  }
} catch (e) {
  app.replaceChildren(h('main', null, h('div.page', null, pageTitle(t('We could not open this form'), e.message), h('div.go', null, h('a.btn', { href: page('portal') }, t('Go to the client portal')), h('button.btn.primary', { type: 'button', onclick: () => location.reload() }, t('Try again'))))));
}
