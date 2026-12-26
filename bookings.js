// The bookings calendar: requests to answer, a month, a week by the hour or a list, moving by drag, and days off.
import { h, toast, dialog, dates } from './ui.js';
import { momentIn, wallIn, zoneName } from './rules.js';
import { api, act, btn, named, f, check, options, show, empty, who, grid, folders, dragRow, settings, isAdmin, exportBtns, stat, sure } from './admin.js';

export const BOOKED = { requested: 'Requested', confirmed: 'Confirmed', declined: 'Declined', cancelled: 'Cancelled', done: 'Done' }, BOOKTAG = { requested: 'submitted', confirmed: 'live', declined: 'changes', cancelled: 'changes', done: '' };
export const bookTag = b => h(`span.tag.${BOOKTAG[b.status]}`, null, BOOKED[b.status]);
export const zone = () => dates.zone || Intl.DateTimeFormat().resolvedOptions().timeZone;
const asDate = s => new Date(s + 'Z'), text = (s, o) => asDate(s).toLocaleString(undefined, { timeZone: 'UTC', ...o });
/** Booking times are your own wall-clock time, so they are shown as written, never shifted by time zone. */
export const bookingWhen = s => text(s, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** The same moment on the client's clock, when it differs from yours. */
export const theirs = (b, starts = b.starts) => { const at = b.zone && starts ? wallIn(momentIn(starts, zone()), b.zone) : starts; return at === starts ? '' : `${bookingWhen(at)} in ${zoneName(b.zone)}`; };
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: dates.zone || undefined }); // your own day, not the one in London
const add = (day, n) => { const d = asDate(day + 'T00:00'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }, minutesOf = s => Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16)), clock = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const ends = b => asDate(b.starts).getTime() + b.minutes * 6e4, overlap = (a, b) => a.id !== b.id && asDate(a.starts) < ends(b) && asDate(b.starts) < ends(a);

/** Changes a booking and tells the client: in their conversation, and by email once that is connected. */
export async function tellAbout(b, change, done) {
  try { const r = await api('PUT', 'bookings/' + b.id, { ...change, tell: true }); toast(r.clashes?.length ? `Saved, client emailed. It overlaps with ${r.clashes.map(x => x.title).join(', ')}.` : 'Saved, client emailed', r.clashes?.length > 0); }
  catch (e) { if (![409, 502].includes(e.status)) throw e; toast(e.message.replace('the client was not emailed', 'the client only sees it on their page')); }
  await done();
}

let view = 'Month', day, bookFor = null; // bookFor: the contact whose page asked for a new booking
export const bookWith = id => { bookFor = id; location.hash = '#/bookings'; };
export async function bookings() {
  day ??= today();
  const [{ bookings: all, meetings, off, busy, changed }, people] = await Promise.all([api('GET', 'bookings'), api('GET', 'contacts')]), fold = await folders('bookings', bookings), out = h('div'), colourOf = b => meetings.find(m => m.id === b.meeting_id)?.colour;
  const q = h('input', { type: 'search', placeholder: 'Client, email or booking', oninput: () => draw() }), state = h('select', { onchange: () => draw() }, options({ '': 'Any status', ...BOOKED })), kind = h('select', { onchange: () => draw() }, h('option', { value: '' }, 'Any meeting'), options(Object.fromEntries(meetings.map(m => [m.id, m.name]))));

  const make = (starts = `${day < today() ? today() : day}T10:00`) => {
    const v = { contact_id: bookFor ?? '', title: '', starts, minutes: 60, status: 'confirmed', notes: '', place: '', meeting_id: null }, tell = check('Email the client about this', { checked: true }), el = {};
    const input = (k, label, x, hint) => f(label, el[k] = h('input', { value: v[k] ?? '', oninput: e => { v[k] = e.target.value; }, ...x }), hint);
    const d = dialog('New booking', h('form.stack', { id: 'newbooking', onsubmit: act(async () => {
      const r = await api('POST', 'bookings', { ...v, contact_id: Number(v.contact_id), minutes: Number(v.minutes), tell: settings.mailReady && tell.querySelector('input').checked });
      d.close(); toast(r.clashes?.length ? `Saved. It overlaps with ${r.clashes.map(x => x.title).join(', ')}.` : r.told ? 'Booking saved, client emailed' : 'Booking saved', r.clashes?.length > 0); await bookings();
    }) }, f('Client', h('select', { required: true, value: v.contact_id, onchange: e => { v.contact_id = e.target.value; } }, h('option', { value: '' }, 'Choose a contact'), people.filter(c => c.email.includes('@')).map(c => h('option', { value: c.id }, `${c.name || c.email}${c.company ? ', ' + c.company : ''}`)))),
      meetings.length > 0 && f('Meeting type', h('select', { onchange: e => { const m = meetings.find(x => x.id === Number(e.target.value)); v.meeting_id = m?.id ?? null; if (m) for (const [k, x] of [['title', m.name], ['minutes', m.length], ['place', m.where]]) el[k].value = v[k] = x; } }, h('option', { value: '' }, 'None'), options(Object.fromEntries(meetings.map(m => [m.id, m.name])))), 'Fills in the rest, and sends its reminder.'),
      input('title', 'What it is', { placeholder: 'Kick-off call' }), h('div.grid2', null, input('starts', `Date and time, ${zoneName(zone())}`, { type: 'datetime-local', required: true }), input('minutes', 'Length in minutes', { type: 'number', min: 5, required: true })),
      input('place', 'Where', { placeholder: 'Meeting link, address or phone number' }), f('Status', h('select', { value: v.status, onchange: e => { v.status = e.target.value; } }, options(BOOKED))), f('Private notes', h('textarea', { rows: 3, oninput: e => { v.notes = e.target.value; } })), settings.mailReady && tell),
    [h('button.btn.primary', { form: 'newbooking' }, 'Save')]);
    bookFor = null;
  };
  const move = (b, starts) => {
    if (!b || starts === b.starts) return;
    const save = tell => async () => { d.close(); if (tell) return tellAbout(b, { starts }, bookings); const r = await api('PUT', 'bookings/' + b.id, { starts }); toast(r.clashes?.length ? `Moved. It overlaps with ${r.clashes.map(x => x.title).join(', ')}.` : 'Moved. The client was not told.', r.clashes?.length > 0); await bookings(); };
    const d = dialog('Move this booking?', h('p', null, `${b.title} with ${who(b)}, from ${bookingWhen(b.starts)} to ${bookingWhen(starts)}.`, theirs(b, starts) && ` For them: ${theirs(b, starts)}.`), [btn('Move only', save(false)), b.status === 'confirmed' && btn('Move and tell the client', save(true), '.primary')].filter(Boolean));
  };
  const daysOff = () => {
    const list = off.map(x => ({ ...x })), box = h('div.stack');
    const paint = () => box.replaceChildren(...list.map((x, i) => h('div.offline', null, f('From', h('input', { type: 'date', value: x.from, onchange: e => { x.from = e.target.value; } })), f('To', h('input', { type: 'date', value: x.to, onchange: e => { x.to = e.target.value; } })), f('Reason', h('input', { value: x.why, placeholder: 'Only you see this', oninput: e => { x.why = e.target.value; } })), named(btn('Remove', () => { list.splice(i, 1); paint(); }, '.small'), `day off ${i + 1}`))), !list.length ? h('p.muted', null, 'No days off yet.') : '', btn('Add days off', () => { list.push({ from: today(), to: today(), why: '' }); paint(); }, '.small'));
    paint();
    const d = dialog('Days off', h('div.stack', null, h('p.muted', null, 'Nobody can pick a time on these days, whatever the meeting. Bookings already made stay.'), box), [btn('Save', async () => { await api('PUT', 'times/off', { days: list }); d.close(); toast('Days off saved'); await bookings(); }, '.primary')]);
  };

  const busyOn = d => busy.filter(x => x[0] < d + 'T24:00' && x[1] > d + 'T00:00').map(([a, b]) => [a < d ? 0 : minutesOf(a), b >= d + 'T24:00' || b.slice(0, 10) > d ? 1440 : minutesOf(b)]), until = b => new Date(ends(b)).toISOString().slice(0, 16);
  const mark = b => colourOf(b) ? `--mark:${colourOf(b)}` : null, offOn = d => off.find(x => d >= x.from && d <= x.to);
  const chip = (b, style) => h('button', { type: 'button', class: 'booking ' + b.status, 'data-short': b.minutes < 45 && '', 'data-peek': 'booking:' + b.id, style: [mark(b), style].filter(Boolean).join(';') || null, title: `${b.title}, ${BOOKED[b.status]}${theirs(b) ? `. ${theirs(b)}` : ''}`, ...dragRow(fold, b) }, h('b', null, b.starts.slice(11, 16)), ' ', who(b));
  const onto = to => ({ ondragover: e => e.preventDefault(), ondrop: e => { e.preventDefault(); e.stopPropagation(); const b = all.find(x => x.id === Number(e.dataTransfer.getData('text/ids').split(',')[0])); if (b) move(b, to(e, b)); } });
  const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], monday = d => add(d, -((asDate(d + 'T00:00').getUTCDay() + 6) % 7));
  const VIEWS = {
    Month(rows) {
      const first = day.slice(0, 7) + '-01', from = monday(first), last = add(`${add(first, 32).slice(0, 7)}-01`, -1), n = Math.ceil((asDate(last + 'T00:00') - asDate(from + 'T00:00') + 864e5) / 6048e5) * 7;
      return h('div.cal', null, WEEKDAYS.map(x => h('b.dow', null, x)), Array.from({ length: n }, (_, i) => add(from, i)).map(d => { const shut = offOn(d), here = rows.filter(b => b.starts.startsWith(d)).sort((a, b) => a.starts.localeCompare(b.starts)); return h('div', { class: `day${d.slice(0, 7) === day.slice(0, 7) ? '' : ' out'}${d === today() ? ' today' : ''}${shut ? ' shut' : ''}${here.length ? '' : ' none'}`, ...onto((e, b) => d + b.starts.slice(10)) },
        h('span.num', null, h('span', null, h('i.dayname', null, text(d + 'T00:00', { weekday: 'short' }) + ' '), Number(d.slice(8)), shut && h('small', null, ` ${shut.why || 'Day off'}`)), h('button.plus', { type: 'button', 'aria-label': `New booking on ${text(d + 'T00:00', { dateStyle: 'long' })}`, onclick: () => make(d + 'T10:00') }, '+')), here.map(b => chip(b))); }));
    },
    Week(rows) {
      const from = monday(day), list = Array.from({ length: 7 }, (_, i) => add(from, i)), here = rows.filter(b => list.includes(b.starts.slice(0, 10))), open = d => meetings.filter(m => m.show !== 'off').flatMap(m => m.hours[asDate(d + 'T00:00').getUTCDay()] ?? []).map(r => r.map(x => minutesOf('0000-00-00T' + x)));
      const all = list.flatMap(open), start = Math.floor(Math.min(8 * 60, ...all.map(r => r[0]), ...here.map(b => minutesOf(b.starts))) / 60) * 60, end = Math.ceil(Math.min(1440, Math.max(18 * 60, ...all.map(r => r[1]), ...here.map(b => minutesOf(b.starts) + b.minutes))) / 60) * 60, place = (a, b) => `top:${(a - start) * .8}px;height:${(b - a) * .8}px`; // 48 pixels an hour
      const at = e => { const n = start + Math.round((e.clientY - e.currentTarget.getBoundingClientRect().top) / .8 / 15) * 15; return clock(Math.max(0, Math.min(1425, n))); };
      return h('div.weekwrap', null, h('div.weekcal', null, h('div.hours', null, h('b'), h('div', { style: `height:${(end - start) * .8}px` }, Array.from({ length: (end - start) / 60 }, (_, i) => h('span', { style: `top:${i * 48}px` }, clock(start + i * 60))))),
        list.map(d => { const mine = here.filter(b => b.starts.startsWith(d)).sort((a, b) => a.starts.localeCompare(b.starts)), shut = offOn(d), lanes = []; // bookings that overlap stand side by side
          for (const b of mine) { const i = lanes.findIndex(l => !overlap(l.at(-1), b)); if (i < 0) lanes.push([b]); else lanes[i].push(b); }
          return h('div', { class: `wday${d === today() ? ' today' : ''}` }, h('b', null, text(d + 'T00:00', { weekday: 'short', day: 'numeric' }), shut && h('small', null, shut.why || 'Day off')),
            h('div.slotsheet', { class: `slotsheet${shut ? ' shut' : ''}`, style: `height:${(end - start) * .8}px`, title: 'Click a free spot to add a booking', onclick: e => { if (e.target.closest('.booking')) return; make(`${d}T${at(e)}`); }, ...onto(e => `${d}T${at(e)}`) }, !shut && open(d).map(r => h('i.openhours', { style: place(...r) })),
              busyOn(d).map(([a, b]) => [Math.max(a, start), Math.min(b, end)]).filter(([a, b]) => b > a).map(r => h('i.busy', { style: place(...r) }, 'Busy in Google')),
              lanes.flatMap((l, i) => l.map(b => chip(b, `${place(minutesOf(b.starts), Math.min(end, minutesOf(b.starts) + Math.max(b.minutes, 28)))};left:${i / lanes.length * 100}%;width:calc(${100 / lanes.length}% - 3px)`))))); })));
    },
    List: rows => grid([['Client', b => [h('button.clear', { type: 'button', 'data-peek': 'booking:' + b.id }, who(b)), h('small', null, b.email)], who], ['Booking', b => b.title, b => b.title], ['When', b => [bookingWhen(b.starts), theirs(b) && h('small', null, theirs(b))], b => b.starts], ['#Minutes', b => b.minutes, b => b.minutes], ['Status', bookTag, b => b.status], ['Where', b => h('span.cut', null, b.place), b => b.place], ['Folder', b => b.folder, b => b.folder]],
      rows, empty(all.length ? 'No booking matches.' : 'No bookings yet. Add one, share a booking link, or set a date question under Finish in a form.'), fold.picked),
  };
  function draw() {
    const rows = fold.only(all).filter(b => (!state.value || b.status === state.value) && (!kind.value || b.meeting_id === Number(kind.value)) && `${who(b)} ${b.name} ${b.email} ${b.title}`.toLowerCase().includes(q.value.toLowerCase())), week = view === 'Week';
    const shift = n => { day = week ? add(day, n * 7) : add(`${day.slice(0, 7)}-01`, n > 0 ? 32 : -1).slice(0, 7) + '-01'; draw(); }, name = week ? `${text(monday(day) + 'T00:00', { day: 'numeric', month: 'short' })} to ${text(add(monday(day), 6) + 'T00:00', { day: 'numeric', month: 'short', year: 'numeric' })}` : text(day + 'T00:00', { month: 'long', year: 'numeric' });
    out.replaceChildren(h('div.row.calbar', null, view !== 'List' && [btn('Previous', () => shift(-1), '.small'), h('h2', null, name), btn('Next', () => shift(1), '.small'), btn('Today', () => { day = today(); draw(); }, '.small.quiet')].flat(), h('span.grow'),
      h('div.chips', { role: 'group', 'aria-label': 'View' }, Object.keys(VIEWS).map(x => h('button.chip', { type: 'button', 'aria-pressed': String(x === view), onclick: () => { view = x; draw(); } }, x)))), VIEWS[view](rows));
  }
  fold.rows = all; fold.draw = draw;
  const now = wallIn(new Date(), zone()), week = add(today(), 7), live = all.filter(b => ['requested', 'confirmed'].includes(b.status)).sort((a, b) => a.starts.localeCompare(b.starts)), coming = live.filter(b => b.starts >= now), waiting = live.filter(b => b.status === 'requested'), next = coming.find(b => b.status === 'confirmed'), word = h('b.word', null, next ? bookingWhen(next.starts) : 'Nothing yet');
  const last = h('div', null, h('span', null, 'Next up'), word, h('small', null, next ? `${next.title}, ${who(next)}` : 'No confirmed booking ahead'));
  show('Bookings', [h('a.btn', { href: '#/meetings' }, 'Meeting types'), btn(off.length ? `Days off (${off.length})` : 'Days off', daysOff), exportBtns('bookings'), btn('New booking', () => make(), '.primary')],
    h('div.figures', null, stat('Waiting for you', waiting.length, h('small', null, 'To confirm or decline')), stat('Today', live.filter(b => b.starts.startsWith(today())).length, h('small', null, text(today() + 'T00:00', { weekday: 'long', day: 'numeric', month: 'long' }))), stat('Next 7 days', coming.filter(b => b.starts.slice(0, 10) < week).length, h('small', null, 'Requested and confirmed')), last),
    !meetings.length && h('p.notice', null, 'Clients can type any time they like now. ', h('a', { href: '#/meetings/new' }, 'Make a meeting type'), ' with your opening hours, and they pick from the times you really have free.'),
    isAdmin() && !settings.calendar && h('p.notice', null, 'Free times only count bookings made here. ', h('a', { href: '#/scripts' }, 'Connect your Google Calendar'), ' to hide the times you are busy there too.'),
    changed.length > 0 && h('section.panel.requests', null, h('h2', null, 'Changed in Google Calendar'), h('ul', null, changed.map(x => { const b = all.find(y => y.id === x.id), restore = btn('Put it back', async () => { await api('POST', `bookings/${b.id}/calendar`); toast('It goes back into Google Calendar in a moment'); await bookings(); }, '.small');
      return h('li', { style: mark(b) }, h('div', null, h('button.clear', { type: 'button', 'data-peek': 'booking:' + b.id }, `${b.title}, ${who(b)}`), h('small', null, x.gone ? `${bookingWhen(b.starts)}. No longer in Google Calendar, or marked as free there.` : `From ${bookingWhen(b.starts)}, ${b.minutes} min, to ${bookingWhen(x.starts)}, ${x.minutes} min`), h('small', null, 'The client does not know yet.')),
        h('div.row', null, named(restore, who(b)), named(x.gone ? btn('Call it off', () => sure('Call this booking off?', `${who(b)} hears that ${bookingWhen(b.starts)} does not work and can pick another time.`, 'Call it off', () => tellAbout(b, { status: 'declined' }, bookings)), '.small.primary') : btn('Move and tell the client', () => tellAbout(b, { starts: x.starts, minutes: x.minutes }, bookings), '.small.primary'), who(b)))); }))),
    waiting.length > 0 && h('section.panel.requests', null, h('h2', null, 'Waiting for your answer'), h('ul', null, waiting.map(b => { const clash = live.filter(x => x.status === 'confirmed' && overlap(x, b)); return h('li', { style: mark(b) }, h('div', null, h('button.clear', { type: 'button', 'data-peek': 'booking:' + b.id }, `${b.title}, ${who(b)}`), h('small', null, `${bookingWhen(b.starts)}, ${b.minutes} min${theirs(b) ? ` (${theirs(b)})` : ''}`), clash.length > 0 && h('small.bad', null, `Overlaps with ${clash.map(x => `${x.title}, ${who(x)}`).join('; ')}`), busy.some(x => x[0] < until(b) && x[1] > b.starts) && h('small.bad', null, 'You are busy then in Google Calendar'), b.starts < now && h('small.bad', null, 'This time has passed')),
      h('div.row', null, named(btn('Decline', () => sure('Decline this request?', `${who(b)} hears that ${bookingWhen(b.starts)} does not work and can pick another time.`, 'Decline', () => tellAbout(b, { status: 'declined' }, bookings)), '.small'), who(b)), named(btn('Confirm', () => tellAbout(b, { status: 'confirmed' }, bookings), '.small.primary'), who(b)))); }))),
    h('div.filters', null, h('label', null, 'Search', q), h('label', null, 'Status', state), meetings.length > 0 && h('label', null, 'Meeting', kind)), fold.bar, out);
  fold.paint(); draw(); if (bookFor) make();
}
