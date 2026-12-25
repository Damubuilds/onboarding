// The detail pop-ups of the admin: a contact, booking, submission, payment or file beside the list it is in. What you change is saved as you go.
import { h, toast, dialog, copy, size, when, safeUrl, fileUrl, kindOf, fileLibrary, panel } from './ui.js';
import { STATUS, answered, sourceOf, watchOnly, zoneName } from './rules.js';
import { api, act, btn, f, options, who, settings, route, sure, publicUrl, table, tag, feed, mailRows, fromWho, takeBack, shareFiles, shareLink, invite, answerPanels, download } from './admin.js';
import { BOOKED, bookTag, bookingWhen, theirs, zone, tellAbout, bookWith } from './bookings.js';
import { conversation } from './inbox.js';
import { paymentTools, PAID } from './config.js';

const none = text => h('p.muted', null, text), line = (label, control) => h('label.prop', null, h('span', null, label), control), fixed = (label, value) => value && h('div.prop', null, h('span', null, label), h('div', null, value));
/** A detail you can change where it stands. save(value) runs when you leave it; a refused value goes back to what it was. */
function edit(label, value, save, { options: list, rows, ...x } = {}) {
  let was = String(value ?? '');
  return line(label, h(list ? 'select' : rows ? 'textarea' : 'input', { value: was, rows, placeholder: 'Empty', ...x, onkeydown: e => { if (e.key === 'Enter' && !rows) e.target.blur(); }, onchange: async e => { try { await save(e.target.value); was = e.target.value; } catch (err) { e.target.value = was; toast(err.message, true); } } }, list && options(list)));
}
const link = (kind, id, text) => h('button.clear', { type: 'button', 'data-peek': `${kind}:${id}` }, text);
const messages = id => ['Messages', async () => { const box = h('div.chat'), draw = async () => { box.replaceChildren(...conversation(await api('GET', 'inbox/' + id), draw).slice(1)); const ul = box.querySelector('.msgs'); if (ul) requestAnimationFrame(() => { ul.scrollTop = ul.scrollHeight; }); }; await draw(); return box; }];
const person = c => [fixed('Name', c.name), fixed('Email', h('a', { href: 'mailto:' + c.email }, c.email)), fixed('Company', c.company), fixed('Phone', c.phone && h('a', { href: 'tel:' + c.phone.replace(/[^\d+]/g, '') }, c.phone)), fixed('Tags', c.tags.join(', ')), h('div', null, link('contact', c.id, 'Open this contact'))];
const bookingRows = list => list.length ? table(['Booking', 'When', 'Status'], list.map(b => h('tr', null, h('td', null, link('booking', b.id, b.title)), h('td', null, bookingWhen(b.starts)), h('td', null, bookTag(b))))) : none('No bookings yet.');
const formRows = list => list.length ? table(['Form', 'Status', 'Last activity'], list.map(r => h('tr', null, h('td', null, link('submission', r.id, r.form)), h('td', null, tag(r.status)), h('td', null, when(r.updated))))) : none('Not invited to anything yet.');

const KINDS = {
  async contact(id, x) {
    const c = await api('GET', 'contacts/' + id), real = c.email.includes('@'), save = key => async v => { const now = { ...c, [key]: key === 'tags' ? v.split(',').map(y => y.trim()).filter(Boolean) : v }; await api('PUT', 'contacts/' + id, now); Object.assign(c, now); x.touch(); };
    const extra = h('div'), own = () => extra.replaceChildren(...Object.entries(c.fields).map(([k, v]) => edit(k, v, async y => { await save('fields')({ ...c.fields, [k]: y }); })), h('div', null, btn('Add a detail', () => { const name = h('input', { required: true, maxlength: 80 }), value = h('input'), d = dialog('Add a detail', h('form.stack', { id: 'extra', onsubmit: act(async () => { await save('fields')({ ...c.fields, [name.value.trim()]: value.value }); d.close(); own(); }) }, f('What it is', name), f('Value', value)), [h('button.btn.primary', { form: 'extra' }, 'Add')]); }, '.small.quiet')));
    own();
    const done = c.responses.filter(r => ['submitted', 'review', 'approved', 'complete'].includes(r.status)).length;
    return { title: c.name || c.email, sub: [c.company, c.email].filter(Boolean).join(', '), page: '#/contact/' + id, tiles: [['Forms done', `${done} of ${c.responses.length}`], ['Bookings', c.bookings.length], ['Files', c.files.length], ['Added', when(c.created)]],
      tabs: [['Overview', () => [edit('Name', c.name, save('name')), edit('Company', c.company, save('company')), edit('Email', real ? c.email : '', save('email'), { type: 'email' }), edit('Phone', c.phone, save('phone'), { type: 'tel' }), edit('Tags', c.tags.join(', '), save('tags'), { placeholder: 'Separate with commas' }), extra, fixed('Came from', sourceOf(c)), fixed('Client portal', c.login ? `Has a password${c.last_login ? `, last signed in ${when(c.last_login)}` : ''}` : 'No password yet')]],
        ['Forms', () => [formRows(c.responses), real && h('div', null, btn('Send a form', () => invite(c.id), '.small'))], c.responses.length], messages(c.id), ['Bookings', () => [bookingRows(c.bookings), real && h('div', null, btn('Add booking', () => bookWith(c.id), '.small'))], c.bookings.length],
        ['Files', () => [c.files.length ? fileLibrary(c.files, fromWho, takeBack(x.again)) : none('Nothing yet. Files they upload or send land here.'), h('div', null, btn('Share files', () => shareFiles(c, c.responses, '', x.again), '.small'))], c.files.length],
        c.payments.length > 0 && ['Payments', () => table(['Amount', 'How', 'Status', 'Date'], c.payments.map(p => h('tr', null, h('td', null, link('payment', p.id, p.text)), h('td', null, p.label), h('td', null, PAID(p)), h('td', null, when(p.updated))))), c.payments.length],
        ['History', () => feed(c.events)], ['Emails', () => mailRows(c.mails), c.mails.length]],
      foot: [btn('Delete', () => sure('Delete this contact?', `${c.email} will be deleted for good.`, 'Delete for good', async () => { await api('DELETE', 'contacts/' + id); x.gone(); }), '.danger'), real && btn('Portal sign-in link', async () => { const url = publicUrl((await api('POST', `contacts/${id}/login`)).path); dialog('Sign-in link', f('Send this only to ' + c.email, h('input', { value: url, readonly: true, onfocus: e => e.target.select() }), 'It lets them choose a password for the client portal, works once and lasts 3 days.'), [btn('Copy link', () => copy(url), '.primary')]); }), real && btn('Invite', () => invite(c.id), '.primary')] };
  },
  async booking(id, x) {
    const all = await api('GET', 'bookings'), b = all.bookings.find(y => String(y.id) === id); if (!b) throw new Error('This booking is gone.');
    const c = await api('GET', 'contacts/' + b.contact_id), clock = h('div'), said = h('span');
    const save = key => async v => { const r = await api('PUT', 'bookings/' + id, { [key]: v }); Object.assign(b, { [key]: v }); hers(); if (r.clashes?.length) toast(`Saved. It overlaps with ${r.clashes.map(y => y.title).join(', ')}.`, true); x.touch(); };
    const hers = () => { said.textContent = theirs(b); clock.hidden = !theirs(b); }; clock.append(h('div.prop', null, h('span', null, 'For the client'), said)); hers();
    const answer = (status, title, text, label) => () => sure(title, text, label, () => tellAbout(b, { status }, x.again));
    return { title: b.title, sub: `${who(b)}, ${bookingWhen(b.starts)}`, badge: bookTag(b), tone: all.meetings.find(m => m.id === b.meeting_id)?.colour, tiles: [['Day', new Date(b.starts + 'Z').toLocaleDateString(undefined, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })], ['Time', b.starts.slice(11, 16)], ['Length', `${b.minutes} min`], ['With this client', c.bookings.length]],
      tabs: [['Overview', () => [edit('What it is', b.title, save('title')), all.meetings.length > 0 && edit('Meeting type', b.meeting_id ?? '', v => save('meeting_id')(Number(v) || null), { options: { '': 'None', ...Object.fromEntries(all.meetings.map(m => [m.id, m.name])) } }), edit(`Starts, ${zoneName(zone())}`, b.starts, save('starts'), { type: 'datetime-local' }), clock, edit('Minutes', b.minutes, v => save('minutes')(Number(v)), { type: 'number', min: 5 }), edit('Status', b.status, save('status'), { options: BOOKED }), edit('Where', b.place, save('place'), { placeholder: 'Meeting link, address or phone number' }), edit('Notes', b.notes, save('notes'), { rows: 4 }), fixed('Asked for', when(b.created)), b.response_id && fixed('Came from', link('submission', b.response_id, 'Open the form')),
        none('Changes here are saved without telling the client. Use the buttons below to tell them.')]],
      ['Client', () => person(c)], messages(c.id), c.bookings.length > 1 && ['Other bookings', () => bookingRows(c.bookings.filter(y => y.id !== b.id)), c.bookings.length - 1], ['History', () => feed(c.events)]],
      foot: [btn('Delete', () => sure('Delete this booking?', 'It will be deleted for good. The client is not told.', 'Delete for good', async () => { await api('DELETE', 'bookings/' + id); x.gone(); }), '.danger'),
        safeUrl(b.place) && /^https?:/i.test(b.place) && h('a.btn', { href: b.place, target: '_blank', rel: 'noopener' }, 'Join'), ['requested', 'confirmed'].includes(b.status) && btn(b.status === 'requested' ? 'Decline' : 'Cancel it', answer(...b.status === 'requested' ? ['declined', 'Decline this request?', `${who(b)} hears that this time does not work.`, 'Decline'] : ['declined', 'Cancel this booking?', `${who(b)} hears that you cannot make this time.`, 'Cancel the booking'])),
        b.status === 'requested' ? btn('Confirm', () => tellAbout(b, { status: 'confirmed' }, x.again), '.primary') : b.status === 'confirmed' && btn('Tell the client again', () => tellAbout(b, {}, x.again), '.primary')] };
  },
  async submission(id, x) {
    const r = await api('GET', 'responses/' + id), c = r.contact, watch = watchOnly(r.def), save = key => async v => { await api('PATCH', 'responses/' + id, { [key]: v }); x.touch(); }, rows = r.def.sections.flatMap(s => s.questions).filter(q => answered(r.data[q.name])).length;
    return { title: who(c), sub: r.def.title, badge: tag(r.status), tone: r.def.design?.primary, page: '#/submission/' + id, tiles: [[watch ? 'Lessons done' : 'Sections done', `${r.done.length} of ${r.def.sections.length}`], ['Answers', rows], ['Files', r.files.length + r.shared.length], [r.submitted ? 'Submitted' : 'Started', when(r.submitted || r.created)]],
      tabs: [!watch && ['Answers', () => rows ? h('div.onlyanswered', null, answerPanels(r, c)) : none('Nothing answered yet.')],
        ['Overview', () => [edit('Status', r.status, async v => { if (v === 'changes') throw new Error('Asking for changes needs a message. Open the full page for that.'); await save('status')(v); await x.again(); }, { options: STATUS }), fixed('Client', link('contact', c.id, c.name || c.email)), fixed('Email', c.email.includes('@') && c.email), fixed('Started', when(r.created)), fixed('Submitted', when(r.submitted)), r.due && fixed('Payment', `${r.due.label}: ${r.due.text}, ${r.paid ? 'paid' : 'not paid'}`), edit('Private notes', r.notes, save('notes'), { rows: 6 })]],
        messages(c.id), ['Files', () => [r.shared.length ? fileLibrary(r.shared, fromWho, takeBack(x.again)) : none('Files you attach show on their form and in their dashboard.'), h('div', null, btn('Attach files', () => shareFiles(c, [{ id: r.id, form: r.def.title }], r.id, x.again), '.small'))], r.shared.length],
        ['History', () => feed(r.events)], ['Emails', () => mailRows(r.mails), r.mails.length]],
      foot: [btn('Delete', () => sure('Delete this submission?', `All answers and files from ${who(c)} for this form will be deleted for good.`, 'Delete for good', async () => { await api('DELETE', 'responses/' + id); x.gone(); }), '.danger'), !watch && btn('Download PDF', () => download(`/api/admin/responses/${id}/pdf`)), settings.mailReady && ['invited', 'draft', 'changes'].includes(r.status) && btn('Email a reminder', async () => { await api('POST', `responses/${id}/email`, { kind: 'reminder' }); toast('Reminder sent'); await x.again(); }), btn('Private link', () => shareLink(r, c, watch && r.def.title), '.primary')] };
  },
  async payment(id, x) {
    const p = (await api('GET', 'payments')).rows.find(y => String(y.id) === id); if (!p) throw new Error('This payment is gone.');
    const c = await api('GET', 'contacts/' + p.contact_id);
    return { title: p.text, sub: `${who(p)}, ${p.form}`, badge: PAID(p), tiles: [['Amount', p.text], ['How', p.label], ['Last change', when(p.updated)]],
      tabs: [['Overview', () => [fixed('Form', link('submission', p.response_id, p.form)), fixed('Client', link('contact', p.contact_id, who(p))), fixed('Currency', p.currency), fixed('Reference', p.ref), fixed('Started', when(p.created)), none('Amounts and status come from the payment itself, so they are not typed in here.')]], ['Client', () => person(c)], messages(c.id), ['History', () => feed(c.events)]],
      foot: [paymentTools(p, x.again)] };
  },
  async file(id, x) {
    const [all, dirs] = await Promise.all([api('GET', 'files'), api('GET', 'folders/files')]), y = all.find(z => z.id === id); if (!y) throw new Error('This file is gone.');
    const src = fileUrl(y.id, y.token), k = kindOf(y.name), save = key => async v => { await api('PATCH', 'files/' + id, { [key]: v }); x.touch(); }, trash = trashed => async () => { await api('PATCH', 'files/' + id, { trashed }); toast(trashed ? 'Moved to trash' : 'Restored'); x.gone(); };
    return { title: y.name, sub: y.client_id ? `${y.who === 'agency' ? 'Shared with' : 'From'} ${y.company || y.client}` : 'Library', tiles: [['Type', k.replace(/s$/, '')], ['Size', size(y.size)], ['Added', when(y.created)]],
      tabs: [['Preview', () => [k === 'Images' ? h('img', { src, alt: '' }) : k === 'Videos' ? h('video', { src, controls: true }) : k === 'Audio' ? h('audio', { src, controls: true }) : /\.pdf$/i.test(y.name) ? h('iframe.preview', { src, title: y.name }) : none('This kind of file cannot be shown here. Download it to open it.')]],
        ['Details', () => [edit('Name', y.name, save('name')), edit('Folder', y.folder, save('folder'), { options: { '': 'No folder', ...Object.fromEntries(dirs.map(z => [z, z])) } }), y.client_id && fixed('Client', link('contact', y.client_id, y.company || y.client)), y.response_id && fixed('Form', link('submission', y.response_id, 'Open the form it belongs to')), none(y.client_id ? 'Private to you and this client.' : 'Anyone with its link can view it.')]]],
      foot: y.trashed ? [btn('Delete for good', () => sure('Delete this file?', `${y.name} will be deleted for good.`, 'Delete for good', async () => { await api('DELETE', 'files/' + id); x.gone(); }), '.danger'), btn('Restore', trash(false), '.primary')]
        : [btn('Move to trash', trash(true), '.danger'), !y.client_id && btn('Copy link', () => copy(publicUrl(src))), h('a.btn.primary', { href: src, download: y.name }, 'Download')] };
  },
};

/** Draws the page under the pop-up again and keeps what was typed in its filters. */
async function refreshPage() {
  const inputs = () => [...document.querySelectorAll('.main .filters :is(input, select)')], was = inputs().map(i => i.value), y = scrollY;
  await route(); inputs().forEach((i, n) => { if (was[n] && i.value !== was[n]) { i.value = was[n]; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); } }); scrollTo(0, y);
}
const stack = []; // a pop-up opened from a pop-up lies on top, and closing it goes back
/** ids: the others in the same list, for the arrows. */
export async function detail(kind, id, ids = [id]) {
  let d, changed = false; const left = () => { if (leaving) return; if (stack.length) stack.at(-1).again().catch(() => {}); else refreshPage(); };
  const load = async (now, stay) => {
    id = now; const spec = await KINDS[kind](id, x), at = ids.indexOf(id); spec.key = kind; spec.tabs = spec.tabs.filter(Boolean);
    spec.step = ids.length > 1 && { text: `${at + 1} of ${ids.length}`, prev: at > 0 && act(() => load(ids[at - 1])), next: at < ids.length - 1 && act(() => load(ids[at + 1])) };
    if (d) return d.paint(spec, stay);
    d = panel(spec); stack.push(x);
    d.addEventListener('close', () => { stack.splice(stack.indexOf(x), 1); if (changed) left(); });
  };
  const x = { again: () => { changed = true; return load(id, true); }, touch() { changed = true; if (d.open) d.saved(); else left(); }, gone() { changed = true; d.close(); } };
  await load(id);
}
let leaving = false; // the address changed, so the next page is drawn anyway
addEventListener('hashchange', () => { leaving = true; setTimeout(() => { leaving = false; }, 50); }, true);
addEventListener('click', e => {
  const a = e.target.closest?.('[data-peek]'); if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.target.closest('input')) return;
  e.preventDefault(); const [kind, id] = a.dataset.peek.split(':');
  act(() => detail(kind, id, [...new Set([...(a.closest('table, .people, .filegrid, .cal, .weekcal, ul') ?? a.parentNode).querySelectorAll(`[data-peek^="${kind}:"]`)].map(y => y.dataset.peek.split(':')[1]))]))();
});
