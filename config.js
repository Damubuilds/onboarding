// Payments, email, Google Scripts, integrations, workflows, team and settings.
import { h, toast, dialog, copy, when, FONTS } from './ui.js';
import { STATUS, CHOICES } from './rules.js';
import { LANGUAGES } from './lang.js';
import { api, act, btn, f, check, options, show, empty, table, grid, who, refresh, route, settings, isAdmin, sure, pickFile, upload, folders, download } from './admin.js';
import { API, ROOT } from './site.js';

const input = (k, label, hint, x) => f(label, h('input', { name: k, value: settings[k] ?? '', ...x }), hint);
const area = (k, label, hint, rows = 3) => f(label, h('textarea', { name: k, rows, value: settings[k] ?? '' }), hint);
const pick = (k, label, list, hint) => f(label, h('select', { name: k, value: settings[k] ?? '' }, options(list)), hint);
/** A saved key is never shown again: leaving the box empty keeps it. */
const secretBox = (k, label, hint) => h('div', null, f(label, h('input', { type: 'password', name: k, autocomplete: 'new-password', placeholder: settings.has[k] ? 'Saved. Type here to replace it.' : '' }), hint),
  settings.has[k] && btn('Remove saved value', () => sure('Remove this saved value?', `${label} will be deleted and whatever uses it stops working.`, 'Remove', async () => { await api('PUT', 'settings', { [k]: null }); await refresh(); await route(); }), '.small.quiet'));
function settingsForm(title, fields, ...more) {
  const form = h('form.panel.stack', { onsubmit: act(async () => {
    const v = Object.fromEntries(new FormData(form));
    for (const k of Object.keys(settings.has)) if (v[k] === '') delete v[k];
    await api('PUT', 'settings', v); await refresh(); toast('Settings saved'); await route();
  }) }, title && h('h2', null, title), fields, h('div.row', null, h('button.btn.primary', null, 'Save'), more));
  return form;
}

// ── Payments ──────────────────────────────────────────────────
export async function payments() {
  const p = await api('GET', 'payments'), q = h('input', { type: 'search', placeholder: 'Client, form or reference' }), state = h('select', null, options({ '': 'Any status', pending: 'Pending', paid: 'Paid', refunded: 'Refunded', failed: 'Failed' })), out = h('div');
  const done = (path, message) => async () => { await api('POST', `payments/${path}`); toast(message); await payments(); }, fold = await folders('payments', payments);
  fold.rows = p.rows; fold.draw = () => draw();
  const tools = x => x.status === 'pending' && !x.ref ? h('div.row', null, btn('It arrived', () => sure('Confirm this payment?', `Confirm only when ${x.text} from ${who(x)} is in your account. The client gets a receipt if email is set up.`, 'Confirm payment', done(`${x.id}/confirm`, 'Payment confirmed')), '.small.primary'), btn('Not received', done(`${x.id}/reject`, 'Marked as not received'), '.small'))
    : x.status === 'paid' && isAdmin() && btn(['stripe', 'paypal'].includes(x.method) ? 'Refund' : 'Mark as returned', () => sure(['stripe', 'paypal'].includes(x.method) ? 'Refund this payment?' : 'Mark this payment as returned?', ['stripe', 'paypal'].includes(x.method) ? `${x.text} goes back to ${who(x)} through ${x.label}. This cannot be undone.` : `This only records it. Send ${x.text} back to ${who(x)} yourself.`, ['stripe', 'paypal'].includes(x.method) ? `Refund ${x.text}` : 'Mark as returned', done(`${x.id}/refund`, 'Done')), '.small.danger');
  const draw = () => out.replaceChildren(grid([['Client', x => [h('a', { href: '#/submission/' + x.response_id }, who(x)), h('small', null, x.form)], who], ['#Amount', x => x.text, x => x.amount], ['Method', x => x.label, x => x.label], ['Status', x => h(`span.tag.${{ paid: 'live', pending: 'submitted' }[x.status] ?? x.status}`, null, { pending: x.ref ? 'Checkout opened' : 'Check it arrived', paid: 'Paid', refunded: 'Refunded', failed: 'Failed', cancelled: 'Cancelled' }[x.status]), x => x.status], ['Date', x => when(x.updated), x => x.updated], ['Folder', x => x.folder, x => x.folder], ['', tools]],
    fold.only(p.rows).filter(x => (!state.value || x.status === state.value) && `${who(x)} ${x.email} ${x.form} ${x.ref}`.toLowerCase().includes(q.value.toLowerCase())), empty(p.rows.length ? 'No payment matches.' : 'No payments yet. Set an amount on a form under Finish, then publish it.'), fold.picked));
  for (const i of [q, state]) i.addEventListener('input', draw);
  const test = provider => btn('Test the saved keys', async () => { await api('POST', 'test-payments', { provider }); toast('The keys work'); });
  show('Payments', [h('a.btn', { href: '/api/admin/export/payments' }, 'Export CSV'), h('a.btn', { href: '/api/admin/export/payments?as=xlsx' }, 'Export Excel')],
    h('div.figures', null, [['Received', p.total], ['This month', p.month], ['Waiting for your check', p.pending], ['Refunded', p.refunded]].map(([l, v]) => h('div', null, h('span', null, l), h('b', null, v)))),
    h('div.filters', null, h('label', null, 'Search', q), h('label', null, 'Status', state)), fold.bar, out,
    isAdmin() && [h('h2.gap', null, 'How clients can pay'), h('p.muted', { style: 'margin-bottom:16px' }, 'Clients see the methods you fill in here on forms that have an amount. Keys are stored encrypted. Card details go straight to Stripe or PayPal.'), h('div.two', null,
      settingsForm('Stripe', [secretBox('stripeKey', 'Secret key', 'From Stripe: Developers, API keys. Starts with sk_ or rk_. Use a test key first.'), secretBox('stripeHook', 'Webhook signing secret', `Optional. Add an endpoint for ${API || location.origin}/api/stripe with the event checkout.session.completed. Without it, payments are checked every 10 minutes.`), input('stripeLabel', 'Button text', null, { placeholder: 'Card or Apple Pay' }), h('p.muted', null, 'Apple Pay and Alipay appear on their own when you switch them on in your Stripe account.')], test('stripe')),
      settingsForm('PayPal', [input('paypalClient', 'Client ID'), secretBox('paypalSecret', 'Secret', 'From developer.paypal.com, Apps and credentials.'), pick('paypalMode', 'Mode', { '': 'Sandbox (test)', live: 'Live (real money)' })], test('paypal')),
      settingsForm('Zelle, Alipay and bank transfer', [area('pay_zelle', 'Zelle', 'Your Zelle email or phone and what to write in the note.'), area('pay_alipay', 'Alipay', 'Only if you take Alipay outside Stripe.'), area('pay_bank', 'Bank transfer', 'Account name, bank, account and routing number or IBAN.', 4), area('pay_other', 'Another way'), h('p.muted', null, 'The client presses "I have paid this way" and it waits here until you confirm it arrived.')]))]);
  fold.paint(); draw();
}

// ── Email ─────────────────────────────────────────────────────
const KINDS = { invite: 'Invitation', reminder: 'Reminder or lost link', guide: 'Guide sent, or a reminder about it', confirm: 'Confirmation after submitting', update: 'Message or changes requested', reply: 'Message from the inbox', booked: 'Booking confirmed', declined: 'Booking declined', receipt: 'Payment receipt', login: 'Set a portal password' };
const testButton = () => btn('Send a test email', async () => { await api('POST', 'test-email'); toast('Test email sent'); });
export async function emailSettings() {
  const mails = await api('GET', 'mails');
  const read = m => dialog(m.subject, h('div.stack', null, h('p.muted', null, `To ${m.recipient}, ${when(m.created)}`), m.error && h('p', { style: 'color:var(--bad)' }, m.error), h('p', { style: 'white-space:pre-line' }, m.body)));
  show('Email Settings', null, h('div.two', null,
    settingsForm('Sending server (SMTP)', [h('p.muted', null, 'For Gmail use smtp.gmail.com, port 587 and an app password. Leave the server empty to send through Google Scripts instead.'), h('div.grid2', null, input('smtpHost', 'Server', null, { placeholder: 'smtp.gmail.com' }), input('smtpPort', 'Port', null, { placeholder: '587' }), input('smtpUser', 'User name', null, { autocomplete: 'off' }), secretBox('smtpPass', 'Password')), h('div.grid2', null, input('fromName', 'From name', null, { placeholder: settings.agency }), input('fromEmail', 'From address', null, { type: 'email' }))], testButton()),
    settingsForm('Notifications and reminders', [input('notifyEmail', 'Send alerts to', 'Several addresses: separate with commas. Submissions come with the PDF.'), input('inboxEmail', 'Forward client messages to', 'Empty uses the address above. Until email works, both wait in the log and go out later.'), pick('inboxForward', 'Forward client messages', { '': 'Yes', off: 'No, keep them in the inbox only' }), h('div.grid3', null, pick('notifySent', 'When a form is sent', { '': 'Email me', off: 'Do not' }), pick('notifyViewed', 'When a client opens it', { '': 'Email me', off: 'Do not' }), pick('notifyReceived', 'When answers come in', { '': 'Email me', off: 'Do not' })), input('bcc', 'Blind copy of every email to'), input('reminderDays', 'Remind quiet clients after this many days', 'Empty means never. Each client gets at most two.', { inputmode: 'numeric' }), !settings.baseUrl && h('p', { style: 'color:var(--bad)' }, 'Client emails also need the web address of this app, under General Settings.')])),
  settingsForm('Email wording', [h('p.muted', null, 'You can use {{name}}, {{link}}, {{agency}} and {{message}}, and {{title}} for a guide. Clear a box to go back to the standard text.'), Object.entries(KINDS).map(([k, label]) => h('details', null, h('summary', null, label), h('div.stack', null, f('Subject', h('input', { name: `mail_${k}_subject`, value: settings.templates[k][0] })), f('Text', h('textarea', { name: `mail_${k}_body`, rows: 7, value: settings.templates[k][1] })))))]),
  h('h2.gap', null, 'Email log'), grid([['To', m => m.recipient, m => m.recipient], ['Subject', m => h('button.clear', { type: 'button', onclick: () => read(m) }, m.subject), m => m.subject], ['Status', m => h(`span.tag.${{ sent: 'live', failed: 'changes' }[m.status] ?? ''}`, null, { sent: 'Sent', sending: 'Sending', waiting: 'Waits until email is set up', retrying: 'Will be tried again', failed: 'Failed' }[m.status]), m => m.status], ['Date', m => when(m.created), m => m.created], ['', m => ['retrying', 'failed'].includes(m.status) && btn('Try now', async () => { await api('POST', `mails/${m.id}/retry`); toast('Sent'); await emailSettings(); }, '.small')]], mails, empty('No emails sent yet.')));
}
export async function scripts() {
  const { code } = await api('GET', 'script');
  show('Google Scripts', null, h('div.two', null, h('section.panel.stack', null, h('h2', null, 'Send through your own Gmail'), h('ol.numbered', null, ['Open script.google.com and make a new project.', 'Delete what is there and paste the code below. Your secret is already in it.', 'Press Deploy, New deployment, Web app. Execute as: Me. Who has access: Anyone.', 'Copy the web app URL into the box on this page and save.', 'Press "Send a test email".'].map(x => h('li', null, x))), h('p.muted', null, 'The same script keeps a Google Sheet of every submission up to date: see Airtable and Sheets.'), h('a', { href: 'https://script.google.com', target: '_blank', rel: 'noopener' }, 'Open Google Apps Script')),
    settingsForm('Connection', [input('scriptUrl', 'Web app URL', settings.smtpHost ? 'An SMTP server is set under Email Settings, so that one is used first.' : null, { type: 'url', placeholder: 'https://script.google.com/macros/s/.../exec' }), input('notifyEmail', 'Send alerts to'), input('inboxEmail', 'Forward client messages to', 'Empty uses the address for alerts.')], testButton())),
  h('section.panel.stack', null, h('div.row', null, h('h2', null, 'Your script'), h('span.grow'), btn('Copy the code', async () => { await navigator.clipboard.writeText(code); toast('Code copied'); })), h('textarea.code', { rows: 22, readonly: true, value: code, 'aria-label': 'Google Apps Script code', spellcheck: 'false' }), h('p.muted', null, 'Keep this code private: whoever has the secret can send email with it.')));
}

// ── Integrations and workflows ────────────────────────────────
export async function integrations() {
  const { hooks, events, secret } = await api('GET', 'hooks'), fold = await folders('hooks', integrations), list = h('div');
  fold.rows = hooks;
  const edit = (x = { name: '', url: '', events: ['submitted'], active: 1 }) => {
    const form = h('form.stack', { id: 'hook', onsubmit: act(async () => { const v = new FormData(form); await api('POST', 'hooks', { id: x.id, name: v.get('name'), url: v.get('url'), events: v.getAll('events'), active: v.has('active') }); d.close(); toast('Saved'); await integrations(); }) }, f('Name', h('input', { name: 'name', value: x.name, placeholder: 'Zapier: new client to CRM' })), f('Webhook address', h('input', { name: 'url', type: 'url', required: true, value: x.url, placeholder: 'https://hooks.zapier.com/...' })), h('fieldset.stack', null, h('legend', null, 'Send when'), Object.entries(events).map(([k, l]) => check(l, { name: 'events', value: k, checked: x.events.includes(k) }))), check('Switched on', { name: 'active', checked: !!x.active }));
    const d = dialog(x.id ? 'Edit connection' : 'New connection', form, [x.id && btn('Delete', () => sure('Delete this connection?', `Nothing more is sent to "${x.name || x.url}".`, 'Delete for good', async () => { await api('DELETE', 'hooks/' + x.id); d.close(); await integrations(); }), '.danger'), h('button.btn.primary', { form: 'hook' }, 'Save')].filter(Boolean));
  };
  const built = [['Stripe', settings.has.stripeKey, 'payments'], ['PayPal', settings.has.paypalSecret, 'payments'], ['SMTP email', settings.smtpHost, 'email'], ['Google Scripts and Sheets', settings.scriptUrl, 'scripts']];
  show('Integrations', btn('New connection', () => edit(), '.primary'), h('div.figures', null, built.map(([name, on, to]) => h('a', { href: '#/' + to }, h('span', null, name), h('b.word', null, on ? 'Connected' : 'Not set up')))),
    h('p.muted', { style: 'margin-bottom:16px' }, 'A connection sends client data to another service the moment something happens. It works with Zapier, Make, n8n and any CRM that accepts webhooks.'),
    fold.bar, list,
    h('details.panel', { style: 'margin-top:18px' }, h('summary', null, 'For developers: check that a delivery is genuine'), h('div.stack', null, h('p', null, 'Each delivery has an X-Signature header: sha256= followed by the HMAC-SHA256 of the body, made with this secret.'), h('input', { value: secret, readonly: true, 'aria-label': 'Signing secret', onfocus: e => e.target.select() }))));
  fold.draw = () => list.replaceChildren(grid([['Connection', x => [x.name, h('small', null, x.url.slice(0, 60))], x => x.name], ['Sends when', x => x.events.map(e => events[e]).join(', ')], ['Last delivery', x => !x.active ? 'Switched off' : x.last ? [x.last.text, h('small', null, when(x.last.at))] : 'None yet'], ['Folder', x => x.folder, x => x.folder], ['', x => h('div.row', null, btn('Send a test', async () => { const r = await api('POST', `hooks/${x.id}/test`); toast(r.ok ? 'It answered' : `No luck: ${r.text}`, !r.ok); await integrations(); }, '.small'), btn('Edit', () => edit(x), '.small'))]], fold.only(hooks), empty('No connections yet.'), fold.picked));
  fold.paint(); fold.draw();
}
const STEP = { tag: 'Add a tag to the contact', status: 'Set the status', email: 'Send an email', note: 'Write a note in the activity' };
export async function workflows() {
  const [{ workflows: all, events }, forms] = await Promise.all([api('GET', 'workflows'), api('GET', 'forms')]), fold = await folders('workflows', workflows), list = h('div');
  fold.rows = all;
  const edit = async (x = { name: '', active: 1, def: { event: 'submitted', actions: [] } }) => {
    const def = structuredClone(x.def), name = h('input', { value: x.name, placeholder: 'Tag new leads' }), on = h('input', { type: 'checkbox', checked: !!x.active }), box = h('div.stack'); let questions = [];
    const sel = (value, list, set) => h('select', { value: value ?? '', onchange: async e => { set(e.target.value); await paint(); } }, options(list)), text = (a, k, label, rows) => f(label, h(rows ? 'textarea' : 'input', { rows, value: a[k] ?? '', oninput: e => { a[k] = e.target.value; } }));
    async function paint() {
      questions = def.form ? (await api('GET', 'forms/' + def.form)).draft.sections.flatMap(s => s.questions).filter(q => CHOICES.includes(q.type)) : [];
      const q = questions.find(y => y.name === def.question);
      box.replaceChildren(...[h('div.grid2', null, f('When', sel(def.event, events, v => { def.event = v; })), f('On form', sel(def.form, { '': 'Any form', ...Object.fromEntries(forms.map(y => [y.id, y.title])) }, v => { def.form = Number(v) || null; def.question = def.equals = ''; }))),
        def.event === 'status' && f('New status', sel(def.status, { '': 'Any status', ...STATUS }, v => { def.status = v; })),
        questions.length > 0 && h('div.grid2', null, f('Only if this question', sel(def.question, { '': 'No condition', ...Object.fromEntries(questions.map(y => [y.name, y.label.slice(0, 70)])) }, v => { def.question = v; def.equals = questions.find(y => y.name === v)?.options[0] ?? ''; })), q && f('Has the answer', sel(def.equals, Object.fromEntries(q.options.map(o => [o, o])), v => { def.equals = v; }))),
        h('strong', null, 'Then'), ...def.actions.map((a, i) => h('div.rowitem', null, h('div.row', null, h('strong', null, `Step ${i + 1}`), h('span.grow'), btn('Remove', () => { def.actions.splice(i, 1); return paint(); }, '.small')), f('Do', sel(a.type, STEP, v => { def.actions[i] = { type: v, value: v === 'status' ? 'review' : '', to: 'client' }; })),
          a.type === 'tag' ? text(a, 'value', 'Tag') : a.type === 'note' ? text(a, 'value', 'Note', 2) : a.type === 'status' ? f('Status', sel(a.value, STATUS, v => { a.value = v; })) : h('div.stack', null, f('To', sel(a.to === 'client' ? 'client' : 'other', { client: 'The client', other: 'Another address' }, v => { a.to = v === 'client' ? 'client' : ''; })), a.to !== 'client' && text(a, 'to', 'Address'), text(a, 'subject', 'Subject'), text(a, 'text', 'Text. You can use {{name}}, {{company}}, {{agency}} and {{link}}.', 4), check('Attach the answers as a PDF', { checked: !!a.pdf, onchange: e => { a.pdf = e.target.checked; } })))),
        h('div', null, btn('Add a step', () => { def.actions.push({ type: 'tag', value: '' }); return paint(); }, '.small'))].filter(Boolean));
    }
    await paint();
    const d = dialog(x.id ? 'Edit workflow' : 'New workflow', h('div.stack', null, f('Name', name), box, h('label.check', null, on, 'Switched on')), [x.id && btn('Delete', () => sure('Delete this workflow?', `"${x.name}" stops running and is deleted for good.`, 'Delete for good', async () => { await api('DELETE', 'workflows/' + x.id); d.close(); await workflows(); }), '.danger'), btn('Save', async () => { await api('POST', 'workflows', { id: x.id, name: name.value, def, active: on.checked }); d.close(); toast('Saved'); await workflows(); }, '.primary')].filter(Boolean));
  };
  show('Workflows', btn('New workflow', () => edit(), '.primary'), h('p.muted', { style: 'margin:-10px 0 20px' }, 'Let the app do routine steps on its own, such as tagging a client or telling a colleague.'),
    fold.bar, list);
  fold.draw = () => list.replaceChildren(grid([['Workflow', x => x.name, x => x.name], ['When', x => [events[x.def.event], h('small', null, forms.find(y => y.id === x.def.form)?.title ?? 'Any form')]], ['Then', x => x.def.actions.map(a => STEP[a.type]).join(', then ')], ['Folder', x => x.folder, x => x.folder], ['', x => h('div.row', null, !x.active && h('span.tag', null, 'Off'), btn('Edit', () => edit(x), '.small'))]], fold.only(all), empty('No workflows yet.'), fold.picked));
  fold.paint(); fold.draw();
}

// ── Team, profile, settings ───────────────────────────────────
const signinLink = async u => { const { path } = await api('POST', `team/${u.id}/link`), url = (settings.baseUrl ? settings.baseUrl + '/' : ROOT) + path.slice(1); dialog('Sign-in link', h('div.stack', null, h('p', null, `Opens the admin as ${u.name || u.email} without a password. It works once, within 24 hours. Send it only to them.`), h('input.code', { value: url, readonly: true, 'aria-label': 'Sign-in link', onfocus: e => e.target.select() })), [btn('Copy link', () => copy(url), '.primary')]); };
const once = (email, password) => dialog('Password, shown once', h('div.stack', null, h('p', null, `Send this to ${email} privately. They should change it under My profile.`), h('input.code', { value: password, readonly: true, 'aria-label': 'Password', onfocus: e => e.target.select() })));
export async function team() {
  const { users, audit } = await api('GET', 'team'), change = (u, body, message) => async () => { const r = await api('PATCH', 'team/' + u.id, body); if (message) toast(message); await team(); if (r.password) once(u.email, r.password); };
  const add = () => {
    const form = h('form.stack', { id: 'person', onsubmit: act(async () => { const v = Object.fromEntries(new FormData(form)), { password } = await api('POST', 'team', v); d.close(); await team(); once(v.email, password); }) }, f('Name', h('input', { name: 'name' })), f('Email', h('input', { name: 'email', type: 'email', required: true })), f('Access', h('select', { name: 'role' }, options({ member: 'Team member', admin: 'Admin' })), 'Team members work with forms, clients and files. Only admins see settings, keys, refunds and the team.'));
    const d = dialog('Add a person', form, [h('button.btn.primary', { form: 'person' }, 'Add')]);
  };
  show('Team', btn('Add a person', add, '.primary'), table(['Person', 'Access', 'Last sign-in', ''], users.map(u => h('tr', null, h('td', null, u.name || u.email, h('small', null, u.email)), h('td', null, u.role === 'admin' ? 'Admin' : 'Team member', !u.active && h('span.tag', null, 'Switched off')), h('td', null, when(u.last_login) || 'Never'),
    h('td', null, u.email === settings.me.email ? h('span.muted', null, 'This is you') : h('div.row', null, btn(u.role === 'admin' ? 'Make team member' : 'Make admin', change(u, { role: u.role === 'admin' ? 'member' : 'admin' }, 'Access changed'), '.small'), u.active ? btn('Sign-in link', () => signinLink(u), '.small') : null, btn('New password', () => sure('Make a new password?', `${u.email} is signed out and needs the new password.`, 'Make new password', change(u, { reset: true })), '.small'), btn(u.active ? 'Switch off' : 'Switch on', change(u, { active: !u.active }, 'Access changed'), '.small'), btn('Remove', () => sure('Remove this person?', `${u.email} loses access at once.`, 'Remove', async () => { await api('DELETE', 'team/' + u.id); await team(); }), '.small.danger')))))),
  h('h2.gap', null, 'What the team did'), grid([['Who', a => a.who, a => a.who], ['Action', a => a.action, a => a.action], ['When', a => when(a.at), a => a.at]], audit, empty('Nothing yet.')));
}
export async function profile() {
  const me = h('form.panel.stack', { onsubmit: act(async () => { await api('PUT', 'me', Object.fromEntries(new FormData(me))); await refresh(); toast('Profile saved'); await route(); }) }, h('h2', null, 'Your details'), f('Name', h('input', { name: 'name', value: settings.me.name })), f('Email', h('input', { name: 'email', value: settings.me.email, required: true }), 'You sign in with this.'), h('div', null, h('button.btn.primary', null, 'Save')));
  const pw = h('form.panel.stack', { onsubmit: act(async () => { await api('POST', 'password', Object.fromEntries(new FormData(pw))); await refresh(); await route(); toast('Password changed. Your other devices were signed out.'); }) }, h('h2', null, 'Change password'), settings.me.setpw > Date.now() ? h('p.muted', null, 'You signed in with a link, so you can choose a new password without the old one for 15 minutes.') : f('Current password', h('input', { type: 'password', name: 'current', autocomplete: 'current-password', required: true })), f('New password', h('input', { type: 'password', name: 'next', autocomplete: 'new-password', minlength: 12, required: true }), 'At least 12 characters'), h('div', null, h('button.btn.primary', null, 'Change password')));
  show('My profile', null, h('div.two', null, me, pw));
}
export async function general() {
  const zones = h('datalist', { id: 'zones' }, Intl.supportedValuesOf('timeZone').map(z => h('option', { value: z })));
  const logo = h('input', { name: 'logo', value: settings.logo ?? '', placeholder: '/files/... or https://' });
  show('General Settings', null, h('div.two', null,
    settingsForm('Company', [input('agency', 'Company name', 'Shown here, to clients and in emails.'), f('Logo link', logo, 'Used in this admin and on new forms, headers and portals.'), btn('Upload a logo', () => pickFile('image/*', async ([file]) => { logo.value = await upload(file); toast('Uploaded. Press Save to use it.'); }), '.small'), input('supportEmail', 'Support email', 'Shown to clients.', { type: 'email' }), input('baseUrl', 'Web address of this app', 'For example https://onboarding.youragency.com. Used in the links you send.', { type: 'url' })]),
    settingsForm('Language and dates', [pick('language', 'Language clients see', LANGUAGES, 'Buttons, messages and errors. Your questions stay as you write them. Each form can use another language.'), f('Time zone', h('input', { name: 'timezone', value: settings.timezone ?? '', list: 'zones', placeholder: Intl.DateTimeFormat().resolvedOptions().timeZone }), 'Empty uses the time zone of each device.'), zones, pick('dateFormat', 'Date format', { '': 'Same as this device', 'MM/DD/YYYY': 'MM/DD/YYYY', 'DD/MM/YYYY': 'DD/MM/YYYY', 'YYYY-MM-DD': 'YYYY-MM-DD' })]),
    settingsForm('Look of new forms', [f('Main colour', h('input', { type: 'color', name: 'primary', value: settings.primary || '#dc2626' })), pick('font', 'Font', { '': 'Inter', ...Object.fromEntries(FONTS.slice(1).map(x => [x, x])) })]),
    settingsForm('Files and client accounts', [input('quotaMb', 'Storage limit in MB', 'Empty means no limit.', { inputmode: 'numeric' }), pick('portalRegister', 'New people can create a client account', { '': 'Yes, after confirming their email', off: 'No, only clients you add' })]),
    h('section.panel.stack', null, h('h2', null, 'Backup'), h('p.muted', null, 'A copy of every table is saved each day and the last 7 are kept. Uploaded files and the key that unlocks your saved passwords are kept apart and are not in it.'), h('div', null, btn('Download backup', () => download('/api/admin/backup'))))));
}

// ── Live copies in Airtable and Google Sheets ─────────────────
export async function sync() {
  const s = await api('GET', 'sync'), state = x => !x.on ? 'Not connected' : x.error ? `Waiting to retry: ${x.error}` : x.waiting ? `${x.waiting} changes going out` : 'Up to date';
  const tools = target => [btn('Test the connection', async () => { await api('POST', `sync/${target}/test`); toast('Connected'); await sync(); }), btn('Send everything again', () => sure('Send everything again?', 'Every contact, submission, booking and payment is copied again. Rows you added by hand stay; rows you changed are overwritten.', 'Send everything', async () => { await api('POST', `sync/${target}/all`); toast('Queued. It goes out within a minute.'); await sync(); }))];
  show('Airtable and Sheets', null, h('p.muted', { style: 'margin:-10px 0 20px' }, 'Every new submission, contact, booking and payment is copied within seconds, formatted, and kept up to date when it changes. Nothing is lost while a service is down: changes wait and go out later.'),
    h('div.two', null,
      settingsForm('Airtable', [h('p', null, h('span.tag', { class: 'tag ' + (s.airtable.on && !s.airtable.error ? 'live' : '') }, state(s.airtable))),
        h('ol.numbered', null, ['Make an empty base in Airtable (Create, Start from scratch).', 'Paste its address below. The tables and columns are made for you.', 'At airtable.com/create/tokens make a token with data.records:read, data.records:write, schema.bases:read and schema.bases:write, for that base only. Paste it below.'].map(x => h('li', null, x))),
        f('Base address', h('input', { name: 'airtableBase', value: settings.airtableBase ? `https://airtable.com/${settings.airtableBase}` : '', placeholder: 'https://airtable.com/app...' })), secretBox('airtableToken', 'Personal access token', 'Stored encrypted. Only used to write to that base.')], ...tools('airtable')),
      settingsForm('Google Sheets', [h('p', null, h('span.tag', { class: 'tag ' + (s.sheets.on && !s.sheets.error ? 'live' : '') }, state(s.sheets))),
        h('p.muted', null, 'Uses the Google Script you set up under Google Scripts. The first time it runs it makes a spreadsheet in your Google Drive with tabs for submissions, contacts, bookings and payments, plus one tab per form with a column for each question.'),
        pick('sheetsSync', 'Copy to Google Sheets', { '': 'Yes', off: 'No' }), s.sheetUrl && h('p', null, h('a', { href: s.sheetUrl, target: '_blank', rel: 'noopener' }, 'Open the spreadsheet')), !settings.scriptUrl && h('p', null, h('a', { href: '#/scripts' }, 'Set up the Google Script first'))], ...tools('sheets'))));
}
