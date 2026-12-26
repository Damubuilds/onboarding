// Booking a time: pick a meeting, a day and a free time. The same steps on forms, in the portal, on pages and in the Booking Builder's preview.
import { h, api, toast, dialog, icon, when, kept, safeUrl } from './ui.js';
import { zoneName } from './rules.js';
import { MEETS } from './blocks.js';
import { t, lang } from './lang.js';

const zone = Intl.DateTimeFormat().resolvedOptions().timeZone, two = n => String(n).padStart(2, '0');
const dayOf = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, clock = at => new Date(at).toLocaleTimeString(lang(), { timeStyle: 'short' });
const longDay = at => new Date(at).toLocaleDateString(lang(), { weekday: 'long', day: 'numeric', month: 'long' });
/** A link if it is one, else the words. */
export const placeOf = place => safeUrl(place) && /^https?:/i.test(place) ? h('a', { href: place, target: '_blank', rel: 'noopener' }, t('Join here')) : place;

/** b: { title, starts, minutes, place }. Google takes a link; every other calendar opens the file. */
export function calendarLinks(b) {
  const stamp = ms => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, ''), from = Date.parse(b.starts), times = [stamp(from), stamp(from + b.minutes * 6e4)], safe = s => String(s ?? '').replace(/([\\,;])/g, '\\$1').replace(/\r?\n/g, '\\n');
  const file = () => { const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bookings//EN', 'BEGIN:VEVENT', `UID:${times[0]}-${b.id ?? b.minutes}@bookings`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${times[0]}`, `DTEND:${times[1]}`, `SUMMARY:${safe(b.title)}`, b.place && `LOCATION:${safe(b.place)}`, 'END:VEVENT', 'END:VCALENDAR', ''].filter(x => x !== undefined && x !== '' && x !== null).join('\r\n') + '\r\n';
    const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' })); h('a', { href: url, download: 'booking.ics' }).click(); setTimeout(() => URL.revokeObjectURL(url), 5000); };
  return h('div.addto', null, h('a.btn', { href: 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: b.title, dates: times.join('/'), location: b.place ?? '' }), target: '_blank', rel: 'noopener' }, icon('cal'), 'Google Calendar'), h('button.btn', { type: 'button', onclick: file }, icon('down'), t('Other calendars')));
}

const input = (label, name, type, extra) => h('div.q', null, h('label', { for: 'bk-' + name }, label), h('input', { id: 'bk-' + name, name, type, ...extra }));
const whoAreYou = () => [h('div.two', null, input(t('Your name'), 'name', 'text', { autocomplete: 'name', required: true }), input(t('Email'), 'email', 'email', { autocomplete: 'email', required: true })), h('input.vh', { name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' })]; // people never see the last one; bots fill it in
const notesBox = () => h('div.q', null, h('label', { for: 'bk-notes' }, t('Anything we should prepare?')), h('textarea', { id: 'bk-notes', name: 'notes', rows: 3, maxlength: 2000 }));

/** url: where it is sent. visitor: nobody is signed in, so it also asks who they are. old: the booking to move. only: the id of the one meeting to offer.
 *  source: { meetings, times(id) } in place of the server, for the preview. mine: their bookings, shown in the same calendar. */
export function booking({ url, visitor, old, only, source, done, mine }) {
  const box = h(mine ? 'div.booker.wide' : 'div.booker', { 'aria-live': 'polite' }), get = source ?? { meetings: null, times: async id => (await api('GET', `/api/times/${id}${old ? '?not=' + old.id : ''}`)).times };
  let list = [], meeting, times, month, day;
  const draw = (...x) => box.replaceChildren(...x.flat(Infinity).filter(Boolean)), problem = (e, again) => draw(h('p.err', { role: 'alert' }, e.message), h('button.btn', { type: 'button', onclick: again }, t('Try again')));
  const send = async (form, body, title) => {
    const b = form.querySelector('.primary'), err = form.querySelector('.err'); b.disabled = true; err.textContent = '';
    try {
      const out = source ? { status: meeting?.auto ? 'confirmed' : 'requested' } : await api(old ? 'PUT' : 'POST', url, { ...Object.fromEntries(new FormData(form)), ...body, zone, page: document.title });
      const sure = out.status === 'confirmed', made = { id: out.id, title, starts: body.at, minutes: meeting?.length, place: out.place };
      draw(h('div.booked', null, icon('check'), h('h3', { tabindex: -1 }, sure ? t('You are booked') : t('Request sent. We will confirm the time.')), h('p', null, title, body.at && [h('br'), `${longDay(body.at)}, ${clock(body.at)}`]), sure && made.place && h('p', null, placeOf(made.place)), sure && calendarLinks(made)));
      box.querySelector('h3').focus(); if (!source) await done?.();
    } catch (e) {
      if (e.status === 409 && meeting) { toast(e.message, true); return choose(meeting); }
      err.textContent = e.message; b.disabled = false;
    }
  };
  /** Any time they like, when there is nothing to pick from or nothing fits. */
  const ask = () => {
    const today = dayOf(new Date()), form = h('form', { onsubmit: e => { e.preventDefault(); meeting = null; send(form, {}, old?.title ?? (form.elements.title.value || t('Book a time'))); } }, list.length > 0 && back(() => pickOne()), visitor && whoAreYou(),
      h('div.two', null, input(t('Date'), 'date', 'date', { min: today, required: true }), input(t('Time'), 'time', 'time', { required: true }), h('div.q', null, h('label', { for: 'bk-minutes' }, t('Length')), h('select', { id: 'bk-minutes', name: 'minutes', value: String([15, 30, 45, 60, 90].includes(old?.minutes) ? old.minutes : 30) }, [15, 30, 45, 60, 90].map(n => h('option', { value: n }, t('{n} min', { n })))))),
      h('p.help', { style: 'margin-top:8px' }, t('Your own time, {zone}.', { zone: zoneName(zone) })), !old && input(t('What is it about?'), 'title', 'text', { maxlength: 120 }), notesBox(), h('p.err', { role: 'alert' }), h('div.go', null, h('button.btn.primary', null, t('Ask for this time'))));
    draw(form);
  };
  const back = fn => h('button.clear.backlink', { type: 'button', onclick: fn }, icon('back'), t('Back'));
  const facts = m => [t('{n} min', { n: m.length }), m.place && t(MEETS[m.place])].filter(Boolean).join(' · '), other = () => h('button.clear', { type: 'button', onclick: ask }, t('None of these fit? Ask for another time'));
  const pickOne = () => draw(h('ul.meetings', null, list.map(m => h('li', null, h('button', { type: 'button', style: `--mark:${m.colour}`, onclick: () => choose(m) }, h('strong', null, m.name), h('small', null, facts(m)), m.text && h('span', null, m.text))))), other());
  async function choose(m) {
    meeting = m; draw(h('p.notetext', { role: 'status' }, t('Looking for free times')));
    try { times = await get.times(m.id); } catch (e) { return problem(e, () => choose(m)); }
    if (!times.some(x => dayOf(new Date(x)) === day)) day = times.length ? dayOf(new Date(times[0])) : null;
    if (mine) day ??= dayOf(new Date());
    month = (day ?? dayOf(new Date())).slice(0, 7); pickTime();
  }
  function pickTime(move) {
    const by = Object.groupBy(times, x => dayOf(new Date(x))), own = Object.groupBy(mine ?? [], b => dayOf(new Date(b.starts))), first = new Date(month + '-01T00:00'), week = new Intl.Locale(navigator.language), starts = ((week.getWeekInfo?.() ?? week.weekInfo)?.firstDay ?? 1) % 7, pad = (first.getDay() - starts + 7) % 7, days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const months = [...Object.keys(by), ...Object.keys(own)].map(x => x.slice(0, 7)), go = n => { const d = new Date(first); d.setMonth(d.getMonth() + n); month = dayOf(d).slice(0, 7); day = Object.keys({ ...by, ...own }).sort().find(x => x.startsWith(month)) ?? day; pickTime(n < 0 ? 'before' : 'after'); };
    const step = (n, label, id, on) => h('button.btn.icon', { type: 'button', 'data-go': id, 'aria-label': label, disabled: !on, onclick: () => go(n) }, icon(n < 0 ? 'back' : 'next'));
    draw(mine && list.length > 1 && h('div.kinds', { role: 'group', 'aria-label': t('What would you like to book?') }, list.map(m => h('button', { type: 'button', style: `--mark:${m.colour}`, 'aria-pressed': String(m.id === meeting.id), onclick: () => choose(m) }, m.name))), h('div.chosen', { style: `--mark:${meeting.colour}` }, h('strong', null, old?.title ?? meeting.name), h('small', null, facts(meeting)), meeting.text && h('p', null, meeting.text)), list.length > 1 && !only && !old && !mine && back(pickOne),
      !times.length && !mine ? h('p.notetext', null, t('There are no free times right now.')) : h('div.slots', null, h('div', null,
        h('div.monthrow', null, step(-1, t('Previous month'), 'before', months.some(x => x < month)), h('b', { 'aria-live': 'polite' }, first.toLocaleDateString(lang(), { month: 'long', year: 'numeric' })), step(1, t('Next month'), 'after', months.some(x => x > month))),
        h('div.monthgrid', null, Array.from({ length: 7 }, (_, i) => h('span', { 'aria-hidden': 'true' }, new Date(2024, 0, 7 + starts + i).toLocaleDateString(lang(), { weekday: 'short' }))), Array.from({ length: pad }, () => h('i')),
          Array.from({ length: days }, (_, i) => { const d = `${month}-${two(i + 1)}`, n = by[d]?.length, b = own[d]; return h('button', { type: 'button', 'data-day': d, class: [!n && 'none', d === dayOf(new Date()) && 'today'].filter(Boolean).join(' ') || null, disabled: !n && !b, 'aria-pressed': String(d === day), 'aria-label': `${longDay(d + 'T12:00')}${n ? `, ${t('{n} free times', { n })}` : ''}${b ? `, ${t('Your bookings')}: ${b.map(x => x.title).join(', ')}` : ''}`, onclick: () => { day = d; pickTime(d); } }, h('span', null, i + 1), mine && n > 0 && !b && h('small', null, t('{n} free', { n })), b && h('small.mine', null, b[0].title)); })),
        h('p.help', null, t('Your own time, {zone}.', { zone: zoneName(zone) }))),
      h('div', null, h('b', null, longDay(day + 'T12:00')), (own[day] ?? []).map(b => h('p.planned', null, icon('cal'), h('span', null, h('strong', null, `${clock(b.starts)} ${b.title}`), h('small', null, t(b.status))))), mine && !by[day] && h('p.notetext', null, t('No free times on this day.')), h('div.timelist', null, (by[day] ?? []).map(x => h('button.btn', { type: 'button', onclick: () => confirm(x) }, clock(x)))))), other());
    if (move) (box.querySelector(`[data-day="${move}"], [data-go="${move}"]:not(:disabled)`) ?? box.querySelector('[data-day]:not(:disabled)'))?.focus();
  }
  function confirm(at) {
    const form = h('form', { onsubmit: e => { e.preventDefault(); send(form, { meeting: meeting.id, at }, old?.title ?? meeting.name); } }, back(() => pickTime(day)),
      h('div.chosen', { style: `--mark:${meeting.colour}` }, h('strong', null, `${longDay(at)}, ${clock(at)}`), h('small', null, [old?.title ?? meeting.name, facts(meeting)].join(', ')), old && h('small', null, t('It was {when}.', { when: when(old.starts) }))),
      visitor && whoAreYou(), meeting.place === 'phone' && input(t('Phone number we can call'), 'phone', 'tel', { autocomplete: 'tel', required: visitor, maxlength: 60 }), notesBox(), h('p.err', { role: 'alert' }),
      h('div.go', null, h('button.btn.primary', null, meeting.auto && !visitor ? t('Book this time') : t('Ask for this time'))));
    draw(form); box.querySelector('input:not(.vh), textarea')?.focus();
  }
  async function open() {
    draw(h('p.notetext', { role: 'status' }, t('Looking for free times'))); const wanted = old ? old.meeting : only;
    if (old && !wanted) return ask(); // it was made without a meeting type
    try { list = get.meetings ?? (await api('GET', '/api/times' + (wanted ? '?id=' + wanted : ''))).meetings; } catch (e) { return problem(e, open); }
    if (!list.length) ask(); else if (list.length === 1 || mine) await choose(list[0]); else pickOne();
  }
  open(); return box;
}
/** The same in a window of its own. */
export const askTime = (url, visitor, done, old) => dialog(old ? `${t('Move')}: ${old.title}` : t('Book a time'), booking({ url, visitor, done, old }));
/** The block on a page, in a portal or at the start of a form: whoever is signed in books as themselves. */
export const bookingBlock = q => { const mine = !!kept('client'); return h('div.q.block', null, q.label && h('h3', null, q.label), q.text && h('p.notetext', null, q.text), booking({ url: mine ? '/api/portal/book' : '/api/book', visitor: !mine, only: Number(q.meeting) || undefined })); };
