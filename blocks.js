// Content blocks: what each one can be set to, and the pages a client portal has. Shared by the server and every builder.
import { BLOCKS, isInput, isCourse } from './rules.js';

/** Fonts to choose from. The first one is the house font. */
export const FONTS = ['Rajdhani', 'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Poppins', 'Raleway', 'Work Sans', 'Source Serif 4'];
const SIZE = { options: { '': 'Full width', medium: 'Medium', small: 'Small' } }, HEAD = ['label', 'Heading'], SIDE = ['align', 'Position', { options: { '': 'Left', center: 'Centre', right: 'Right' } }], LINK = { placeholder: 'https:// or /f/form-name, /c/visual-onboard-name or /p/page-name' };
const CHAPTERS = ['chapters', 'Chapters', { rows: 4, placeholder: '0:00 Welcome\n0:45 Meet the team', hint: 'One per line, with the time first. Clients press one to jump there.' }];
/** [key, label, options] for every setting of a block. upload: also offer a file picker for that key. */
export const FIELDS = {
  note: [HEAD, ['text', 'Text', { rows: 6 }], SIDE],
  banner: [HEAD, ['text', 'Text', { rows: 3 }], ['tone', 'Colour', { options: { '': 'Your main colour', dark: 'Dark', light: 'Light', own: 'The colour below' } }], ['background', 'Own colour', { type: 'color' }],
    ['image', 'Picture behind the text', { placeholder: 'https:// or upload', upload: 'image/*' }], ['align', 'Text position', { options: { '': 'Left', center: 'Centre' } }], ['height', 'Height', { options: { '': 'Normal', slim: 'Slim', tall: 'Tall' } }],
    ['buttonLabel', 'Button text'], ['buttonUrl', 'Button link', LINK]],
  image: [HEAD, ['url', 'Picture link', { placeholder: 'https:// or upload', upload: 'image/*' }], ['help', 'Description for screen readers'], ['size', 'Size', SIZE], SIDE, ['link', 'Opens this link when clicked', LINK]],
  video: [HEAD, ['url', 'Video link', { placeholder: 'https://', hint: 'YouTube, Vimeo, Loom, Google Drive or a direct video link.', upload: 'video/*' }], ['size', 'Size', SIZE], SIDE, ['ratio', 'Shape', { options: { '': 'Wide, 16:9', '9/16': 'Tall, 9:16', '1/1': 'Square', '4/3': 'Classic, 4:3' } }],
    ['autoplay', 'Start on its own, without sound', { type: 'checkbox' }], ['loop', 'Play again at the end', { type: 'checkbox' }], ['plain', 'Hide the player buttons', { type: 'checkbox' }], ['mustWatch', 'Must be watched to the end (uploaded videos)', { type: 'checkbox' }], ['poster', 'Cover picture for uploaded videos', { placeholder: 'https:// or upload', upload: 'image/*' }], CHAPTERS],
  audio: [HEAD, ['url', 'Audio link', { placeholder: 'https:// or upload', upload: 'audio/*' }], CHAPTERS],
  pdf: [HEAD, ['url', 'PDF link', { placeholder: 'https:// or upload', upload: '.pdf' }], ['height', 'Height in pixels', { type: 'number' }]],
  embed: [HEAD, ['url', 'Page address or embed code', { rows: 3, placeholder: 'https://… or <iframe src="…">', hint: 'Some sites refuse to be shown inside another page. A link to open it is always added.' }], ['size', 'Size', SIZE], SIDE, ['height', 'Height in pixels', { type: 'number' }]],
  html: [HEAD, ['html', 'HTML', { rows: 8, code: true, hint: 'Paste any embed or script. It runs in a sandbox: it cannot read answers or sign-ins.' }], ['css', 'CSS', { rows: 3, code: true }], ['js', 'JavaScript', { rows: 3, code: true }], ['height', 'Height in pixels', { type: 'number', hint: 'Empty fits the content' }]],
  widget: [HEAD, ['widget', 'Saved widget', { from: 'widgets', number: true, hint: 'Make and edit these under Widgets.' }]],
  form: [HEAD, ['text', 'Text', { rows: 2 }], ['slug', 'Form', { from: 'forms' }], ['buttonLabel', 'Button text', { placeholder: 'Start' }], ['inside', 'Show the form right here instead of a button', { type: 'checkbox' }]],
  contact: [HEAD, ['text', 'Text', { rows: 2 }]],
  booking: [HEAD, ['text', 'Text', { rows: 2 }], ['meeting', 'What they can book', { from: 'meetings', none: 'Let them choose', number: true, hint: 'Make and edit these in the Booking Builder.' }]],
  rating: [['low', 'Words at the low end'], ['high', 'Words at the high end']], matrix: [['columns', 'Columns', { list: true }]],
};
const { group, ...CONTENT } = BLOCKS; // eslint-disable-line no-unused-vars
export { CONTENT };
/** Parts of a portal that show the signed-in client their own things. */
export const PLACES = { dashboard: 'Dashboard: what to do next, numbers and news', library: 'Library: visual onboard cards and the list of forms', guides: 'Visual onboards, as cards', forms: 'Forms and surveys, as a list', messages: 'Messages with you', bookings: 'Their bookings, with a way to ask for one', payments: 'Their payments', files: 'Their files, with upload', profile: 'Their details and password' };
export const PORTAL_BLOCKS = { ...PLACES, ...CONTENT, form: 'Link to a form', booking: 'Book a time, with your free times' };
export const PAGE_BLOCKS = { ...CONTENT, form: 'Form', contact: 'Message form', booking: 'Book a time, with your free times' };
/** What a header or footer in banner style can hold. */
export const BANNER_BLOCKS = { ...CONTENT, form: 'Form', booking: 'Book a time, with your free times' };
/** People beside the host of a visual onboard. */
export const GUESTS = { '': 'Guest host', featured: 'Featured' };
/** What clients can tell about themselves under My details: [key, label, input type, autocomplete]. Kept with the contact under these names. */
export const DETAILS = [['Job title', 'Job title', 'text', 'organization-title'], ['Website', 'Website', 'url', 'url'], ['Industry', 'Industry', 'text', 'off'], ['Address', 'Street address', 'text', 'street-address'], ['City', 'City', 'text', 'address-level2'], ['State', 'State or region', 'text', 'address-level1'], ['Postcode', 'Postcode', 'text', 'postal-code'], ['Country', 'Country', 'text', 'country-name'], ['Preferred contact', 'Best way to reach you', ['Email', 'Phone', 'Text message', 'Messages here']], ['Time zone', 'Time zone', 'text', 'off'], ['LinkedIn', 'LinkedIn', 'url', 'off'], ['Instagram', 'Instagram', 'text', 'off']];
/** How a meeting happens. */
export const MEETS = { '': 'We will tell you', video: 'Video call', phone: 'Phone call', person: 'In person' };

const COLOURS = { '': 'None', tint: 'Light shade of your main colour', main: 'Your main colour', dark: 'Dark', own: 'The colour below' };
/** How a line of a custom page sits on the screen. Kept on its first block. */
export const PLACING = [['wide', 'Width', { options: { '': 'Content width', full: 'Whole screen' } }], ['space', 'Space above and below', { options: { '': 'Normal', none: 'None', large: 'Large' } }], ['fill', 'Background', { options: COLOURS }], ['fillColour', 'Own background colour', { type: 'color' }]];
/** [[widget 3]] and [[form name]] split a page, so those run outside its sandbox. */
export function pageParts(html) {
  const bits = html.split(/\[\[\s*(widget|form)\s+([\w-]+)\s*\]\]/), out = [];
  for (let i = 0; i < bits.length; i += 3) { if (bits[i].trim()) out.push({ kind: 'html', html: bits[i] }); if (bits[i + 1]) out.push({ kind: bits[i + 1], id: bits[i + 2] }); }
  return out;
}

export const LOOKS = { '': 'Simple, light', course: 'Visual onboard: a player and a lesson list' };
export const MODES = { '': 'Match the visitor’s device', light: 'Always light', dark: 'Always dark' };
const START_PAGES = [['home', 'Dashboard', ['dashboard']], ['guides', 'Visual onboards', ['guides']], ['forms', 'Forms', ['forms']], ['messages', 'Messages', ['messages']], ['bookings', 'Bookings', ['bookings']], ['files', 'Files', ['files']], ['payments', 'Payments', ['payments']], ['details', 'My details', ['profile']]];
/** The pages of a portal. Portals saved before there were pages become one page with what they showed. */
export const portalPages = def => def.pages?.length ? def.pages
  : def.show ? [{ id: 'home', title: 'Home', blocks: [...def.show, 'messages'].map(type => ({ type })).concat((def.widgets ?? []).map(widget => ({ type: 'widget', widget }))) }]
    : START_PAGES.map(([id, title, list]) => ({ id, title, blocks: list.map(type => ({ type })) }));
const KIND = { video: 'Video', image: 'Picture', audio: 'Audio', pdf: 'PDF', embed: 'Web page', html: 'Interactive', widget: 'Interactive' };
/** What the lesson list shows about one section. YouTube videos bring their own picture. */
export function lessonOf(s) {
  const find = type => s.questions.find(q => q.type === type), video = find('video'), yt = /(?:v=|embed\/|shorts\/|live\/|youtu\.be\/)([\w-]{11})/.exec(video?.url ?? ''), first = s.questions.find(q => KIND[q.type]), asks = s.questions.filter(isInput).length;
  return { id: s.id, title: s.title, module: s.module ?? '', minutes: Number(s.minutes) || 0, kind: KIND[first?.type] ?? (asks ? 'Questions' : 'Reading'), ...(asks && { asks }),
    thumb: s.thumb || video?.poster || (yt ? `https://i.ytimg.com/vi/${yt[1]}/mqdefault.jpg` : '') || find('image')?.url || '' };
}
/** Puts the settings of a spreadsheet's Form tab on a form: { 'design.font': 'Rajdhani' }. null empties a setting. */
export function applySettings(def, settings) {
  for (const [path, v] of Object.entries(settings ?? {})) {
    const [part, key] = path.includes('.') ? path.split('.') : [null, path], to = !part ? def : v === null ? def[part] ?? {} : def[part] ??= {};
    if (v !== null) to[key] = v; else if (key !== 'title' && key in to) to[key] = Array.isArray(to[key]) ? [] : '';
  }
  return def;
}
/** The cover that was set, or the picture of the first lesson that has one. */
export const coverOf = (course, lessons) => course?.cover || lessons.find(x => x.thumb)?.thumb || '';
/** What clients see listed: the lessons of a visual onboard, or the sections of a form that ask something. */
export const sectionsOf = def => isCourse(def) ? def.sections.map(lessonOf) : def.sections.filter(s => s.questions.some(isInput)).map(s => ({ ...lessonOf(s), kind: 'Questions' }));
/** What the start page of a form shows. */
export const startPage = def => { const qs = def.sections.flatMap(s => s.questions); return { title: def.title, description: def.description, design: def.design, blocks: def.startBlocks ?? [], course: def.course ?? {},
  sections: sectionsOf(def), questions: qs.filter(isInput).length, required: qs.filter(q => q.required).length }; };
/** Typed or pasted text as questions: one per line, options under it starting with - or *, a group heading with #, a * at the end makes it required. */
export function questionsFrom(text) {
  const out = [];
  for (const raw of String(text).split('\n')) {
    const line = raw.trim(), option = /^[-*•]\s+(.+)/.exec(line)?.[1], last = out.at(-1);
    if (!line) continue;
    if (option && last && last.type !== 'group') { (last.options ??= []).push(option); last.type = /all that apply|select all|choose any|several/i.test(last.label) ? 'checkbox' : 'radio'; continue; }
    if (line.startsWith('#')) { out.push({ type: 'group', label: line.replace(/^#+\s*/, '') }); continue; }
    const required = /\s*\*$/.test(line), label = line.replace(/^\d+[.)]\s*/, '').replace(/\s*\*$/, '');
    out.push({ type: /e-?mail/i.test(label) ? 'email' : /\bphone\b/i.test(label) ? 'tel' : /\b(website|url|link)\b/i.test(label) ? 'url' : /\bdate\b/i.test(label) ? 'date' : /^(describe|tell|explain|why|how do|what do)/i.test(label) ? 'textarea' : 'text', label, ...(required && { required }) });
  }
  for (const q of out) if (q.options) q.options = [...new Set(q.options)];
  return out;
}
export const widgetsIn = blocks => (blocks ?? []).filter(b => b?.type === 'widget').map(b => b.widget);
