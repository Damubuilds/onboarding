// The message inbox: one conversation per contact, whether they wrote from a form, the portal or a page.
import { h, toast, dialog, when } from './ui.js';
import { api, act, btn, f, options, show, empty, who, folders, fromPick, dragRow, settings, isAdmin, refresh } from './admin.js';

let timer, state = 'open';
const STATES = { open: 'Open', unread: 'Unread', closed: 'Closed', all: 'All' };
const fits = { open: x => !x.closed, unread: x => x.unread > 0, closed: x => x.closed, all: () => true };

export async function inbox(id) {
  clearTimeout(timer);
  const again = () => inbox(id), open = id && await api('GET', 'inbox/' + id); // opening marks it read, so the list is fetched after
  const rows = await api('GET', 'inbox'), fold = await folders('inbox', again), list = h('div.threads');
  const q = h('input', { type: 'search', placeholder: 'Name, email or message', 'aria-label': 'Search messages', oninput: () => fold.draw() }), pick = h('select', { 'aria-label': 'Show', value: state, onchange: () => { state = pick.value; fold.draw(); } }, options(STATES));
  fold.rows = rows;
  fold.draw = () => {
    const shown = fold.only(rows).filter(x => fits[state](x) && `${x.name} ${x.company} ${x.email} ${x.text}`.toLowerCase().includes(q.value.toLowerCase()));
    list.replaceChildren(...(shown.length ? shown.slice(0, 200).map(x => h(x.unread ? 'a.unread' : 'a', { href: '#/inbox/' + x.id, 'aria-current': x.id === Number(id) ? 'true' : null, ...dragRow(fold, x) },
      fold.tick(x), h('div', null, h('strong', null, who(x), x.unread > 0 && h('span.tag.submitted', null, `${x.unread} new`)), h('p', null, `${x.kind === 'agency' ? 'You: ' : ''}${x.text.slice(0, 110)}`), h('small', null, when(x.at), x.folder && `, ${x.folder}`))))
      : [empty(rows.length ? 'Nothing here matches.' : 'No messages yet. They arrive when a client writes from their form, their portal or a page with a message form.')]));
  };
  show('Inbox', [settings.receiving && btn('Check for new email', async () => { const { n } = await api('POST', 'mail/check'); toast(n ? `${n} new` : 'Nothing new'); await again(); }), isAdmin() && btn('Forwarding', forwarding), btn('New message', newMessage, '.primary')],
    isAdmin() && !settings.mailReady && h('p.notice', null, 'Messages are saved here, but nothing can be emailed until you connect an address. ', h('a', { href: '#/scripts' }, 'Connect your Gmail'), '. Alerts wait and go out then.'),
    isAdmin() && settings.mailReady && !settings.receiving && h('p.notice', null, 'Clients who answer by email write to your mailbox, not here. ', h('a', { href: '#/scripts' }, 'Bring those answers into this inbox'), '.'),
    fold.bar, h(open ? 'div.inbox.reading' : 'div.inbox', null, h('section.panel', { 'aria-label': 'Conversations' }, h('div.row.inboxtools', null, q, pick), list), h('section.panel', { 'aria-label': 'Conversation' }, open ? conversation(open, again) : empty('Choose a conversation.'))));
  fold.paint(); fold.draw();
  const end = document.querySelector('.inbox .msgs'); if (end) end.scrollTop = end.scrollHeight;
  // Looks for new messages while the page is open and nothing is being typed
  const seen = JSON.stringify(rows), check = async () => {
    if (!location.hash.startsWith('#/inbox')) return;
    const busy = document.hidden || document.querySelector('dialog[open]') || document.querySelector('.reply textarea')?.value || q.value || fold.picked.size;
    if (!busy) try { if (JSON.stringify(await api('GET', 'inbox')) !== seen) return again(); } catch { /* the next round tries again */ }
    timer = setTimeout(check, 20000);
  };
  timer = setTimeout(check, 20000);
}

function conversation(c, again) {
  const text = h('textarea', { rows: 4, required: true, maxlength: 5000, 'aria-label': 'Your reply', placeholder: `Write to ${c.name || c.email}`, onkeydown: e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) e.target.form.requestSubmit(); } });
  const from = fromPick(c.box), set = (body, message) => async () => { await api('PATCH', 'inbox/' + c.id, body); toast(message); if (body.unread) location.hash = '#/inbox'; else await again(); };
  return [h('header.row', null, h('a.btn.small.backto', { href: '#/inbox' }, 'All messages'), h('div', null, h('h2', null, h('a', { href: '#/contact/' + c.id }, who(c))), h('small.muted', null, [c.company && c.name, c.email, c.phone].filter(Boolean).join(', '))), h('span.grow'),
    btn('Mark unread', set({ unread: true }, 'Marked unread'), '.small'), btn(c.closed ? 'Reopen' : 'Close', set({ closed: !c.closed }, c.closed ? 'Reopened' : 'Closed. It reopens if they write again.'), '.small')),
  c.messages.length ? h('ul.msgs', null, c.messages.map(m => h(m.kind === 'agency' ? 'li.me' : 'li', null, h('small', null, `${m.kind === 'agency' ? m.who || 'You' : who(c)}, ${when(m.at)}`, m.via && `, by email (${m.via})`, m.response_id && [' about ', h('a', { href: '#/submission/' + m.response_id }, m.form)]), m.text))) : h('p.muted', { style: 'margin:20px 0' }, 'Nothing written yet.'),
  h('form.reply.stack', { onsubmit: act(async () => { const r = await api('POST', 'inbox/' + c.id, { text: text.value, from: from.value }); text.value = ''; toast(r.emailed ? 'Sent, and on its way by email' : 'Saved to their page. Email is not set up, so let them know.'); await again(); }) }, text,
    h('div.row', null, h('small.muted', null, settings.mailReady ? 'They get this by email and see it on their page.' : 'They see this on their form page and in the portal.'), h('span.grow'), settings.mailReady && from.many && h('label.row', null, 'From', from), h('button.btn.primary', null, 'Send reply')))];
}

async function newMessage() {
  const people = (await api('GET', 'contacts')).filter(c => c.email.includes('@')), to = h('input', { list: 'people', required: true, type: 'email', placeholder: 'Start typing a name or email' });
  const d = dialog('New message', h('form.stack', { id: 'newmsg', onsubmit: act(async () => {
    const c = people.find(x => x.email === to.value.trim().toLowerCase()); if (!c) throw new Error('Choose someone from your contacts. Add them under CRM / Contacts first.');
    d.close(); location.hash = '#/inbox/' + c.id;
  }) }, f('To', to), h('datalist', { id: 'people' }, people.map(c => h('option', { value: c.email }, who(c))))), [h('button.btn.primary', { form: 'newmsg' }, 'Write')]);
}
function forwarding() {
  const to = h('input', { value: settings.inboxEmail ?? '', placeholder: settings.notifyEmail || 'you@example.com' }), on = h('select', { value: settings.inboxForward ?? '' }, options({ '': 'Yes, email every message', off: 'No, keep them in the inbox only' }));
  const d = dialog('Forward messages', h('form.stack', { id: 'fwd', onsubmit: act(async () => { await api('PUT', 'settings', { inboxEmail: to.value, inboxForward: on.value }); await refresh(); d.close(); toast('Saved'); }) },
    f('Forward to', to, 'Several addresses: separate with commas. Empty uses the address for alerts.'), f('Forwarding', on), h('p.muted', null, 'You can answer from your own mailbox. If that mailbox is connected under Google Scripts, your answer shows up here too.')), [h('button.btn.primary', { form: 'fwd' }, 'Save')]);
}
