// Content blocks: what each one can be set to, and the pages a client portal has. Shared by the server and every builder.
import { BLOCKS, isInput } from './rules.js';

const SIZE = { options: { '': 'Full width', medium: 'Medium', small: 'Small' } }, HEAD = ['label', 'Heading'], LINK = { placeholder: 'https:// or /f/form-name, /c/visual-onboard-name or /p/page-name' };
/** [key, label, options] for every setting of a block. upload: also offer a file picker for that key. */
export const FIELDS = {
  note: [HEAD, ['text', 'Text', { rows: 6 }]],
  banner: [HEAD, ['text', 'Text', { rows: 3 }], ['tone', 'Colour', { options: { '': 'Your main colour', dark: 'Dark', light: 'Light', own: 'The colour below' } }], ['background', 'Own colour', { type: 'color' }],
    ['image', 'Picture behind the text', { placeholder: 'https:// or upload', upload: 'image/*' }], ['align', 'Text position', { options: { '': 'Left', center: 'Centre' } }], ['height', 'Height', { options: { '': 'Normal', slim: 'Slim', tall: 'Tall' } }],
    ['buttonLabel', 'Button text'], ['buttonUrl', 'Button link', LINK]],
  image: [HEAD, ['url', 'Picture link', { placeholder: 'https:// or upload', upload: 'image/*' }], ['help', 'Description for screen readers'], ['size', 'Size', SIZE], ['link', 'Opens this link when clicked', LINK]],
  video: [HEAD, ['url', 'Video link', { placeholder: 'https://', hint: 'YouTube, Vimeo, Loom, Google Drive or a direct video link.', upload: 'video/*' }], ['size', 'Size', SIZE], ['ratio', 'Shape', { options: { '': 'Wide, 16:9', '9/16': 'Tall, 9:16', '1/1': 'Square', '4/3': 'Classic, 4:3' } }],
    ['autoplay', 'Start on its own, without sound', { type: 'checkbox' }], ['loop', 'Play again at the end', { type: 'checkbox' }], ['plain', 'Hide the player buttons', { type: 'checkbox' }], ['mustWatch', 'Must be watched to the end (uploaded videos)', { type: 'checkbox' }], ['poster', 'Cover picture for uploaded videos', { placeholder: 'https:// or upload', upload: 'image/*' }]],
  audio: [HEAD, ['url', 'Audio link', { placeholder: 'https:// or upload', upload: 'audio/*' }]],
  pdf: [HEAD, ['url', 'PDF link', { placeholder: 'https:// or upload', upload: '.pdf' }], ['height', 'Height in pixels', { type: 'number' }]],
  embed: [HEAD, ['url', 'Page address or embed code', { rows: 3, placeholder: 'https://… or <iframe src="…">', hint: 'Some sites refuse to be shown inside another page. A link to open it is always added.' }], ['size', 'Size', SIZE], ['height', 'Height in pixels', { type: 'number' }]],
  html: [HEAD, ['html', 'HTML', { rows: 8, code: true, hint: 'Paste any embed or script. It runs in a sandbox: it cannot read answers or sign-ins.' }], ['css', 'CSS', { rows: 3, code: true }], ['js', 'JavaScript', { rows: 3, code: true }], ['height', 'Height in pixels', { type: 'number', hint: 'Empty fits the content' }]],
  widget: [HEAD, ['widget', 'Saved widget', { from: 'widgets', number: true, hint: 'Make and edit these under Widgets.' }]],
  form: [HEAD, ['text', 'Text', { rows: 2 }], ['slug', 'Form', { from: 'forms' }], ['buttonLabel', 'Button text', { placeholder: 'Start' }], ['inside', 'Show the form right here instead of a button', { type: 'checkbox' }]],
  contact: [HEAD, ['text', 'Text', { rows: 2 }]],
};
const { group, ...CONTENT } = BLOCKS; // eslint-disable-line no-unused-vars
export { CONTENT };
/** Parts of a portal that show the signed-in client their own things. */
export const PLACES = { forms: 'Their forms', guides: 'Visual onboards, with their progress', messages: 'Messages with you', payments: 'Their payments', files: 'Their files', profile: 'Their details and password' };
export const PORTAL_BLOCKS = { ...PLACES, ...CONTENT, form: 'Link to a form' };
export const PAGE_BLOCKS = { ...CONTENT, form: 'Form', contact: 'Message form' };

export const LOOKS = { '': 'Simple, light', course: 'Visual onboard: dark, with a player and lesson list' };
const START_PAGES = [['home', 'Home', ['forms', 'files']], ['guides', 'Visual onboarding', ['guides']], ['messages', 'Messages', ['messages']], ['payments', 'Payments', ['payments']], ['details', 'My details', ['profile']]];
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
/** Puts the settings of a spreadsheet's Form tab on a form: { 'design.font': 'Inter' }. null empties a setting. */
export function applySettings(def, settings) {
  for (const [path, v] of Object.entries(settings ?? {})) {
    const [part, key] = path.includes('.') ? path.split('.') : [null, path], to = !part ? def : v === null ? def[part] ?? {} : def[part] ??= {};
    if (v !== null) to[key] = v; else if (key !== 'title' && key in to) to[key] = Array.isArray(to[key]) ? [] : '';
  }
  return def;
}
/** The cover that was set, or the picture of the first lesson that has one. */
export const coverOf = (course, lessons) => course?.cover || lessons.find(x => x.thumb)?.thumb || '';
export const widgetsIn = blocks => (blocks ?? []).filter(b => b?.type === 'widget').map(b => b.widget);
