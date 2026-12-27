// Form rules shared by the server, the client portal and the admin builder.
import { t } from './lang.js';

export const INPUTS = {
  text: 'Short answer', textarea: 'Long answer', email: 'Email', tel: 'Phone', url: 'Web link', number: 'Number',
  radio: 'Single choice', checkbox: 'Multiple choice', select: 'Dropdown', rating: 'Rating', slider: 'Slider',
  date: 'Date', time: 'Time', file: 'File upload', matrix: 'Grid', rank: 'Ranking', sign: 'Signature',
};
export const BLOCKS = { group: 'Question group', note: 'Text block', banner: 'Banner', image: 'Image', video: 'Video', audio: 'Audio', pdf: 'PDF', embed: 'Web page', html: 'Embed code', widget: 'Saved widget' };
/** What you can build and send. A visual onboard (video modules) is stored as 'guide'. */
export const TYPES = { form: 'Form', survey: 'Survey', guide: 'Visual onboard' };
/** Name for a copy that nothing else uses: "Main copy", "Main copy 2". */
export const copyName = (name, taken) => { const used = new Set(taken.map(x => x.toLowerCase())), base = name.slice(0, 90) + ' copy'; let out = base; for (let n = 2; used.has(out.toLowerCase()); n++) out = `${base} ${n}`; return out; };
/** A share of the whole for people to read. A few out of thousands is not "0%". */
export const percent = (part, whole) => !whole ? 'None yet' : part > 0 && part / whole < 0.01 ? 'Under 1%' : Math.round(part / whole * 100) + '%';
export const WIDGETS = { youtube: 'YouTube video', vimeo: 'Vimeo video', mp4: 'Video file (MP4)', mp3: 'Audio file (MP3)', spotify: 'Spotify', soundcloud: 'SoundCloud', pdf: 'PDF', calendar: 'Calendar or booking page', map: 'Map', iframe: 'Any web page', html: 'HTML, CSS and JavaScript' };
export const CHOICES = ['radio', 'checkbox', 'select'];
/** Every type that needs a list of options. In a grid they are the rows, and each answer is kept as "row: column". */
export const LISTS = [...CHOICES, 'matrix', 'rank'];
const cells = q => q.options.map(o => (q.columns ?? []).map(c => `${o}: ${c}`));
/** The answers a rule can choose from, if they are known. */
export const valuesOf = q => CHOICES.includes(q.type) ? q.options : q.type === 'matrix' ? cells(q).flat() : null;
/** Replaces the options, rows or columns of a question. One that only got another text keeps its place in right answers and in every condition. */
export function setChoices(def, q, key, list) {
  const old = q[key] ?? [], before = valuesOf(q) ?? q.options ?? [];
  if (old.length === list.length) {
    q[key] = old.map((x, i) => !list.includes(x) && !old.includes(list[i]) ? list[i] : x);
    const after = valuesOf(q) ?? q.options, now = v => before.includes(v) ? after[before.indexOf(v)] : v;
    if (q.correct) q.correct = q.correct.map(now);
    for (const { showIf: c } of def.sections.flatMap(s => [s, ...s.questions])) {
      for (const r of c?.rules ?? []) if (r.name === q.name && ['is', 'not', undefined].includes(r.op)) r.value = now(r.value);
      if (c?.name === q.name) c.equals = now(c.equals);
    }
  }
  q[key] = list;
}
export const isInput = q => Object.hasOwn(INPUTS, q.type);
/** Guides, and forms that use the course look. */
export const isCourse = def => def.design?.look === 'course';
/** Nothing to answer, so it is watched and finished, not submitted and reviewed. */
export const watchOnly = def => !def.sections.some(s => s.questions.some(isInput));
/** A choice question that checks what was learned: only its right answers let someone go on. */
export const graded = q => CHOICES.includes(q.type) && q.correct?.length > 0;
/** What clients receive: which questions are checked, never the right answers. */
export const publicDef = def => ({ ...def, sections: def.sections.map(s => ({ ...s, questions: s.questions.map(({ correct, ...q }) => correct?.length ? { ...q, checked: true } : q) })) });
/** "0:45 Meet the team", one per line, as places in a video or audio. */
export const chaptersOf = text => String(text ?? '').split('\n').map(l => /^((?:(\d+):)?(\d{1,3}):([0-5]\d))\s+(.*\S)/.exec(l.trim())).filter(Boolean).map(([, time, h = 0, m, s, title]) => ({ time, title, at: h * 3600 + m * 60 + Number(s) }));
export const answered = v => Array.isArray(v) ? v.length > 0 : v != null && String(v).trim() !== '';
export const otherKey = name => name + '__other';
export const letter = i => i < 26 ? String.fromCharCode(65 + i) : String(i + 1);

export const STATUS = {
  invited: 'Invited', draft: 'In progress', submitted: 'Submitted', review: 'In review',
  changes: 'Changes requested', approved: 'Approved', complete: 'Complete',
};
export const EDITABLE = ['invited', 'draft', 'changes'];
/** Where a contact came from. It is set once, when the contact is made. */
export const SOURCES = { form: 'Form submitted', started: 'Form started', sent: 'Form sent', manual: 'Manually added', file: 'Uploaded from CSV or sheet', airtable: 'Imported from Airtable', portal: 'Client portal', message: 'Message form', hook: 'Import webhook' };
export const sourceOf = c => SOURCES[c.source] ?? 'Not recorded';

/** A wall-clock time such as 2026-05-01T14:30 in a time zone, as a real moment. */
export function momentIn(local, timeZone) {
  const guess = new Date(local + 'Z'), ahead = at => new Date(at.toLocaleString('en-US', { timeZone }) + ' UTC') - at;
  return new Date(guess - ahead(new Date(guess - ahead(guess)))).toISOString(); // twice, because the clocks may change in between
}
export const wallIn = (at, timeZone) => new Date(at).toLocaleString('sv-SE', { timeZone }).replace(' ', 'T').slice(0, 16);
export const isZone = z => { try { return !!z && typeof z === 'string' && !!new Intl.DateTimeFormat('en', { timeZone: z }); } catch { return false; } };
/** America/New_York reads as New York. */
export const zoneName = z => z.split('/').pop().replaceAll('_', ' ');

/** The sections one client was sent; null means all of them. */
export const scope = (def, ids) => ids ? { ...def, sections: def.sections.filter(s => ids.includes(s.id)) } : def;

/** What a condition can check. Every rule works on every question type. */
export const OPS = { is: 'is', not: 'is not', has: 'contains', gt: 'is more than', lt: 'is less than', set: 'is answered', unset: 'is not answered' };
/** The rules of a condition; the first versions stored a single { name, equals }. */
export const rulesOf = c => !c ? [] : Array.isArray(c.rules) ? c.rules.filter(r => r?.name) : c.name ? [{ name: c.name, op: 'is', value: c.equals }] : [];
/** True when a question, group or section with this condition should show. A hidden question counts as unanswered. */
export function holds(c, data, hidden = new Set()) {
  const rules = rulesOf(c);
  if (!rules.length) return true;
  const test = ({ name, op = 'is', value = '' }) => {
    const v = hidden.has(name) ? undefined : data[name], list = [].concat(v ?? []).map(String), want = String(value ?? '');
    if (hidden.has(name)) return op === 'unset';
    if (op === 'is') return list.includes(want);
    if (op === 'not') return answered(v) && !list.includes(want);
    if (op === 'has') return list.some(x => x.toLowerCase().includes(want.toLowerCase()));
    if (op === 'gt' || op === 'lt') { const n = Number(v), m = Number(want); return answered(v) && Number.isFinite(n) && Number.isFinite(m) && (op === 'gt' ? n > m : n < m); }
    return op === 'set' ? answered(v) : !answered(v);
  };
  return c.mode === 'any' ? rules.some(test) : rules.every(test);
}

/** Names of hidden questions. A question whose section, group or parent is hidden is hidden too.
 *  A group holds the questions after it until the next group; a group with no heading only ends the one before. */
export function hiddenNames(def, data) {
  const hidden = new Set();
  for (const s of def.sections) {
    const gone = !holds(s.showIf, data, hidden);
    let groupGone = false;
    for (const q of s.questions) {
      if (q.type === 'group') groupGone = !!q.label?.trim() && !holds(q.showIf, data, hidden);
      if (gone || groupGone || !holds(q.showIf, data, hidden)) hidden.add(q.name);
    }
  }
  return hidden;
}
/** Sections the client should walk through: branches they did not take are left out. */
export function openSections(def, data) {
  const hidden = hiddenNames(def, data);
  return def.sections.filter(s => holds(s.showIf, data, hidden));
}
export function fill(text, data = {}, client = {}) {
  return String(text ?? '').replace(/,\s*\{\{\s*name\s*\}\}/g, x => client.name ? x : '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_, key) => {
    if (key === 'company') return client.company || 'your business';
    if (key === 'name') return client.name || 'there';
    return Object.hasOwn(data, key) ? String(data[key]) : '';
  });
}

/** Cleans an untrusted answer down to what the question allows. */
export function clean(q, v) {
  if (q.type === 'checkbox') return Array.isArray(v) ? q.options.filter(o => v.includes(o)) : [];
  if (q.type === 'matrix') return Array.isArray(v) ? cells(q).map(row => row.find(x => v.includes(x))).filter(Boolean) : [];
  if (q.type === 'rank') return Array.isArray(v) ? [...new Set(v)].filter(x => q.options.includes(x)) : [];
  if (q.type === 'radio' || q.type === 'select') return q.options.includes(v) ? v : '';
  return v == null || typeof v === 'object' ? '' : String(v).slice(0, 20000);
}

/** In a table a grid takes a column per row and a ranking one per place. These are the names of those columns. */
export const partsOf = q => q.type === 'matrix' ? q.options : q.type === 'rank' ? q.options.map((_, i) => `place ${i + 1}`) : null;
const place = part => Number(part.slice(6)) - 1;
/** What one of them holds. */
export const partOf = (q, part, v) => (q.type === 'rank' ? v?.[place(part)] : q.columns.find(c => v?.includes(`${part}: ${c}`))) ?? '';
/** The whole answer after one of them changed. */
export function putPart(q, part, v, to) {
  const choices = q.type === 'rank' ? q.options : q.columns;
  if (to && !choices.includes(to)) throw new Error(`"${to}" is not one of the choices of "${q.label}: ${part}". Use: ${choices.join(', ')}`);
  if (q.type === 'rank') { const gone = to || partOf(q, part, v), rest = v.filter(x => x !== gone); if (to) rest.splice(place(part), 0, to); return rest; } // the others move along
  return [...v.filter(x => !q.columns.some(c => x === `${part}: ${c}`)), ...to ? [`${part}: ${to}`] : []];
}

const isLink = v => { try { return ['http:', 'https:'].includes(new URL(v).protocol); } catch { return false; } };

export function checkAnswer(q, data) {
  const v = data[q.name];
  if (!answered(v)) return q.required ? t('This one is required.') : '';
  if (graded(q)) { const given = [].concat(v); if (given.length !== q.correct.length || !q.correct.every(x => given.includes(x))) return t('Not the right answer yet. Go through the lesson again, then try once more.'); }
  if (q.type === 'matrix' && q.required && v.length < q.options.length) return t('Answer every row.');
  if (q.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())) return t('Enter an email like name@example.com.');
  if (q.type === 'tel' && (v.match(/\d/g) ?? []).length < 7) return t('Enter a full phone number.');
  if (q.type === 'url' && !isLink(v)) return t('Enter a full link starting with https://');
  if (['number', 'slider', 'rating'].includes(q.type)) {
    const n = Number(v), { min, max } = q.type === 'rating' ? { min: q.min ?? 1, max: q.max ?? 5 } : q;
    if (!Number.isFinite(n)) return t('Enter a number.');
    if (min != null && n < min) return t('Enter {n} or more.', { n: min });
    if (max != null && n > max) return t('Enter {n} or less.', { n: max });
  }
  return '';
}

export function problems(def, data) {
  const hidden = hiddenNames(def, data), out = [];
  for (const s of def.sections) for (const q of s.questions) {
    if (!isInput(q) || hidden.has(q.name)) continue;
    const message = checkAnswer(q, data);
    if (message) out.push({ section: s.id, name: q.name, message });
  }
  return out;
}

function answerText(q, data, files = []) {
  const v = data[q.name];
  if (!answered(v)) return '';
  if (q.type === 'file') return v.map(id => files.find(f => f.id === id)?.name ?? 'Removed file').join(', ');
  if (q.type === 'rank') return v.map((x, i) => `${i + 1}. ${x}`).join(', ');
  const other = data[otherKey(q.name)];
  const label = o => o === 'Other' && other ? `Other: ${other}` : o;
  return Array.isArray(v) ? v.map(label).join(', ') : label(String(v));
}

/** The most that can stand on one line. */
const PER_LINE = 3;
const fits = (line, items) => [...line, ...items].every(q => q.type !== 'group') && line.length + items.length <= PER_LINE;
/** Questions or blocks as the lines people see. One marked beside stands on the line of the one before it; a group heading has a line to itself. */
export function linesOf(list) {
  const out = [];
  for (const q of list ?? []) {
    const line = out.at(-1); // half: how custom pages first kept two blocks side by side
    if (line && fits(line, [q]) && (q.beside || (q.half && line.length === 1 && line[0].half && !line[0].beside))) line.push(q); else out.push([q]);
  }
  return out;
}
/** How many items move with item i: a named group takes the questions under it. */
export const spanOf = (list, i) => { let n = 1; if (list[i]?.type === 'group' && list[i].label?.trim()) while (i + n < list.length && list[i + n].type !== 'group') n++; return n; };
function saveLines(list, lines) {
  list.splice(0, list.length, ...lines.flat());
  for (const line of lines) for (const [i, q] of line.entries()) { delete q.half; if (i) q.beside = true; else delete q.beside; }
}
/** Whether another item (the one being dragged, if it is known) can stand beside this one. */
export const canJoin = (list, at, item) => { const line = linesOf(list).find(l => l.includes(at)).filter(q => q !== item); return at !== item && fits(line, [item ?? {}]); };
/** Takes items out of a list and leaves the other lines as they were. */
export const takeOut = (list, items) => saveLines(list, linesOf(list).map(l => l.filter(q => !items.includes(q))).filter(l => l.length));
/** Puts items, new or already in the list, to the 'left' or 'right' of one on its line, or on lines of their own 'above' or 'below' it. Without that one they go to the end. Returns the new place of the first. */
export function putIn(list, items, at, side) {
  const own = linesOf(items), lines = linesOf(list).map(l => l.filter(q => !items.includes(q))).filter(l => l.length), y = lines.findIndex(l => l.includes(at)), line = lines[y], after = side === 'right' || side === 'below';
  if (line && (side === 'left' || side === 'right') && fits(line, items)) line.splice(line.indexOf(at) + after, 0, ...items);
  else lines.splice(line ? y + after : lines.length, 0, ...own);
  saveLines(list, lines); return list.indexOf(items[0]);
}
/** What pressing Up, Down, Left, Right or Same line does to item i, as the arguments for putIn. null: there is nowhere to go. */
export function stepOf(list, i, way) {
  const items = list.slice(i, i + spanOf(list, i)), lines = linesOf(list), y = lines.findIndex(l => l.includes(list[i])), line = lines[y], x = line.indexOf(list[i]), next = i + items.length, above = lines[y - 1];
  const go = (at, side) => at ? [items, at, side] : null;
  if (way === 'left' || way === 'right') return go(line[x + (way === 'left' ? -1 : 1)], way);
  if (way === 'same') return line.length === 1 && above && fits(above, items) ? go(above.at(-1), 'right') : null;
  if (line.length > 1) return go(line.find(q => q !== list[i]), way === 'up' ? 'above' : 'below'); // out of the line first
  return way === 'up' ? go(above?.[0], 'above') : next < list.length ? go(list[next + spanOf(list, next) - 1], 'below') : null;
}

/** The group a question sits in, if any. */
export function groupOf(section, index) {
  for (let i = index; i >= 0; i--) if (section.questions[i].type === 'group') return section.questions[i].label?.trim() ? section.questions[i] : null;
  return null;
}
/** Every visible question with its answer, for review, print, CSV and notifications. */
export function answers(def, data, files, client) {
  const hidden = hiddenNames(def, data);
  return openSections(def, data).filter(s => s.questions.some(isInput)).map(s => ({ // pages with only content have no answers
    id: s.id, title: s.title,
    rows: s.questions.map((q, i) => ({ q, group: groupOf(s, i) })).filter(({ q }) => isInput(q) && !hidden.has(q.name))
      .map(({ q, group }) => ({ q, name: q.name, group: fill(group?.label ?? '', data, client), label: fill(q.label, data, client), answer: answerText(q, data, files) })),
  }));
}

/** Reasons a form cannot be published yet. */
export const checkDef = def => issuesOf(def).map(x => x.text);
/** The same, with the section and question each one is about. */
export function issuesOf(def) {
  const list = [], seen = new Map(); let section, question;
  const out = { push: text => list.push({ text, section, question }) };
  const condition = (c, at) => {
    for (const r of rulesOf(c)) {
      const parent = seen.get(r.name), op = r.op ?? 'is';
      if (!parent || !isInput(parent)) out.push(`${at} depends on a question that does not come before it.`);
      else if (!Object.hasOwn(OPS, op)) out.push(`${at} has a rule that cannot be checked.`);
      else if (['is', 'not'].includes(op) && valuesOf(parent) && !valuesOf(parent).includes(r.value)) out.push(`${at} depends on an answer that no longer exists.`);
      else if (['gt', 'lt'].includes(op) && !Number.isFinite(Number(r.value))) out.push(`${at} compares with something that is not a number.`);
    }
  };
  if (!def.title?.trim()) out.push('The form needs a title.');
  if (!isCourse(def) && watchOnly(def)) out.push('Add at least one question.');
  if (isCourse(def)) for (const s of def.sections) {
    section = s.id;
    if (!s.questions.length) out.push(`"${s.title}" is empty. Add a video, picture, text or question.`);
    for (const q of s.questions) if (['video', 'image', 'audio', 'pdf', 'embed'].includes(q.type) && !q.url?.trim()) out.push(`The ${BLOCKS[q.type].toLowerCase()} in "${s.title}" has no link or file yet.`);
  }
  section = undefined;
  if (def.finish?.payAmount && !(Number(def.finish.payAmount) > 0)) out.push('The payment amount must be a number above zero.');
  const ids = def.sections.map(s => s.id);
  if (new Set(ids).size !== ids.length) out.push('Two sections share the same id.');
  for (const s of def.sections) {
    section = s.id; question = undefined;
    if (!s.title?.trim()) out.push('Every section needs a title.');
    condition(s.showIf, `Section "${s.title}"`);
    for (const q of s.questions) {
      const at = `"${q.label || q.name}" in ${s.title}`; question = q.name;
      if (!isInput(q) && !Object.hasOwn(BLOCKS, q.type)) out.push(`${at} has an unknown type.`);
      if (isInput(q) && !q.label?.trim()) out.push(`A question in ${s.title} has no text.`);
      if (!/^[a-z]\w*$/i.test(q.name ?? '') || q.name.endsWith('__other') || q.name in {}) out.push(`${at} has an invalid field name.`);
      if (seen.has(q.name)) out.push(`${at} reuses the field name "${q.name}", so answers would overwrite each other.`);
      if (LISTS.includes(q.type) && !(Array.isArray(q.options) && q.options.length)) out.push(`${at} needs options.`);
      else if (q.type === 'matrix' && !q.columns?.length) out.push(`${at} needs columns.`);
      else if (graded(q) && !q.correct.every(x => q.options.includes(x))) out.push(`The right answer of ${at} is not one of its options.`);
      else if (graded(q) && q.type !== 'checkbox' && q.correct.length > 1) out.push(`${at} lets people pick one option, so it can have only one right answer.`);
      if (['video', 'audio'].includes(q.type) && chaptersOf(q.chapters).length < String(q.chapters ?? '').split('\n').filter(l => l.trim()).length) out.push(`A chapter of the ${BLOCKS[q.type].toLowerCase()} in "${s.title}" needs a time and a title, such as 0:45 Meet the team.`);
      if (q.type === 'widget' && !q.widget) out.push(`A saved widget in ${s.title} has not been chosen.`);
      condition(q.showIf, at);
      seen.set(q.name, q);
    }
  }
  return list;
}
