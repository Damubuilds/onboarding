import { h, toast, dialog, field, theme, when, size, safeUrl, FONTS, crumbs, inLines } from './ui.js';
import { isCourse, INPUTS, BLOCKS, CHOICES, LISTS, OPS, isInput, letter, issuesOf, valuesOf, rulesOf, groupOf, setChoices, spanOf, putIn, takeOut, stepOf, canJoin } from './rules.js';
import { LANGUAGES } from './lang.js';
import { headerBar, footerBar, embedUrl } from './parts.js';
import { api, act, btn, named, f, publicUrl, openPath, pickFile, upload, settings, shareForm, sheetImport, download, inFolder, listOf } from './admin.js';
import { CONTENT, FIELDS, LOOKS, MODES, lessonOf, sectionsOf, coverOf, applySettings, questionsFrom, GUESTS } from './blocks.js';
import { tryForm, lookOf } from './try.js';
import { page } from './site.js';
import { hero, tabs, glance, lessonsPanel, lessonsText, labelOf, length, modules } from './course.js';
import { blockEditor, panes, moveButtons } from './studio.js';
import { content } from './messages.js';

/** Sets of questions that are ready to use. */
const PRESETS = {
  yesno: ['Yes or no', [{ type: 'radio', label: 'Yes or no?', options: ['Yes', 'No'] }]],
  score: ['0 to 10 score', [{ type: 'rating', label: 'How likely are you to recommend us?', min: 0, max: 10, low: 'Not at all likely', high: 'Very likely' }]],
  agree: ['Agreement grid', [{ type: 'matrix', label: 'How much do you agree?', options: ['Communication is clear', 'Work arrives on time'], columns: ['Disagree', 'Neutral', 'Agree'] }]],
  consent: ['Agree to terms', [{ type: 'checkbox', label: 'Terms', options: ['I have read and agree to the terms'], required: true }]],
  person: ['Contact details', [{ type: 'group', label: 'Contact details' }, { type: 'text', label: 'Full name', required: true }, { type: 'email', label: 'Email', required: true }, { type: 'tel', label: 'Phone', beside: true }]],
  address: ['Address', [{ type: 'group', label: 'Address' }, { type: 'text', label: 'Street and number' }, { type: 'text', label: 'City' }, { type: 'text', label: 'State or region', beside: true }, { type: 'text', label: 'Postal code' }, { type: 'text', label: 'Country', beside: true }]],
};
/** What a new lesson can be, and what it starts with. */
const LESSONS = {
  video: ['Video', 'New video lesson', [{ type: 'video', url: '' }]], image: ['Picture', 'New picture lesson', [{ type: 'image', url: '' }]], note: ['Text', 'New text lesson', [{ type: 'note', text: 'Write this lesson here.' }]], pdf: ['PDF', 'New document', [{ type: 'pdf', url: '' }]], audio: ['Audio', 'New audio lesson', [{ type: 'audio', url: '' }]], embed: ['Web page', 'New web page', [{ type: 'embed', url: '' }]],
  quiz: ['Quiz', 'New quiz', [{ type: 'radio', label: 'Write a question', options: ['First answer', 'Second answer'], required: true }]], task: ['Task to confirm', 'New task', [{ type: 'note', text: 'Explain what they need to do.' }, { type: 'checkbox', label: 'When you are finished', options: ['I have done this'], required: true }]], send: ['File to send in', 'Send us a file', [{ type: 'file', label: 'Upload your file', required: true }]],
};

let leave; // saves and unhooks the previous builder when you navigate away

export async function builder(app, id) {
  await leave?.();
  const form = await api('GET', 'forms/' + id);
  let def = form.draft, rev = form.rev, si = 0, qi = -1, tab = form.kind === 'guide' ? 'Section' : 'Question', view = form.kind === 'guide' ? 'board' : 'edit';
  let undo = [], redo = [], lastKey, timer, dirty = false, saving, issues = [];

  const left = h('aside', { 'data-part': 'add', 'aria-label': 'Elements and sections' }), canvas = h('div.canvas', { 'data-part': 'form' }), right = h('aside', { 'data-part': 'settings', 'aria-label': 'Properties' });
  const state = h('span.muted', { role: 'status' }), title = h('h1');
  /** Compared without empty lists, which the panels add as you open them. */
  const flat = x => JSON.stringify(x, (_, v) => v && typeof v === 'object' && !Object.keys(v).length ? undefined : v);
  let live = form.live && flat(form.live); const savedText = () => !live ? 'Saved, not published yet' : flat(def) === live ? 'Saved and live' : 'Saved. Publish to go live';
  const undoBtn = h('button.btn.small', { type: 'button', onclick: () => step(undo, redo) }, 'Undo'), redoBtn = h('button.btn.small', { type: 'button', onclick: () => step(redo, undo) }, 'Redo');
  const root = h('div.builder'), views = h('div.views', { role: 'group', 'aria-label': 'View' }, Object.entries({ board: 'Overview', edit: 'Edit', try: 'Preview' }).map(([k, label]) => h('button', { type: 'button', 'data-view': k, onclick: () => show(k) }, label)));
  const show = to => { view = to; pane.go('form'); root.classList.toggle('alone', to !== 'edit'); for (const b of views.children) b.setAttribute('aria-pressed', String(b.dataset.view === to)); draw(); canvas.scrollTop = 0; scrollTo(0, 0); };
  const phoneBtn = h('button.btn.small', { type: 'button', 'aria-pressed': 'false', onclick: () => { phoneBtn.setAttribute('aria-pressed', canvas.classList.toggle('phone')); } }, 'Phone size');
  const saved = kind => form.parts.filter(p => p.kind === kind), partDef = (id, kind) => id === 'none' ? null : (saved(kind).find(p => p.id === Number(id)) ?? saved(kind).find(p => p.def.everywhere))?.def, ALL = kind => { const x = saved(kind).find(p => p.def.everywhere); return x ? `The one shown everywhere: ${x.name}` : 'None'; }, widgets = Object.fromEntries(saved('widget').map(p => [p.id, p.def]));
  const section = () => def.sections[si], question = () => section().questions[qi];

  // ── Saving and history ──
  async function save() {
    clearTimeout(timer);
    while (saving) await saving.catch(() => {});
    if (!dirty) return;
    dirty = false; state.textContent = 'Saving';
    saving = api('PUT', 'forms/' + id, { draft: def, rev });
    try { rev = (await saving).rev; if (!dirty) state.textContent = savedText(); }
    catch (e) { dirty = true; state.textContent = 'Not saved'; if (e.status !== 409) timer = setTimeout(() => save().catch(() => {}), 5000); throw e; }
    finally { saving = null; }
  }
  function touched() {
    dirty = true; state.textContent = 'Saving'; title.textContent = def.title; clearTimeout(timer);
    timer = setTimeout(() => save().catch(e => toast(e.message, true)), 900);
    undoBtn.disabled = !undo.length; redoBtn.disabled = !redo.length;
  }
  /** key groups keystrokes in one field into a single undo step. */
  function commit(change, key) {
    if (!key || key !== lastKey) undo = [...undo.slice(-99), JSON.stringify(def)];
    lastKey = key; redo = [];
    change(); touched();
    key ? drawCanvas() : draw();
  }
  function step(from, to) {
    if (!from.length) return;
    to.push(JSON.stringify(def)); def = JSON.parse(from.pop()); lastKey = null;
    si = Math.min(si, def.sections.length - 1); qi = Math.min(qi, section().questions.length - 1);
    touched(); draw();
  }
  const keys = e => {
    if (e.altKey && /^Arrow(Up|Down|Left|Right)$/.test(e.key) && view === 'edit' && question() && !e.target.closest('input, textarea, select, [contenteditable]')) { e.preventDefault(); const way = e.key.slice(5).toLowerCase(); return shift(qi, way) || (way === 'left' && shift(qi, 'same')); }
    if (!(e.ctrlKey || e.metaKey) || e.target.closest('input, textarea, [contenteditable]') || document.querySelector('dialog[open]')) return;
    if (e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? step(redo, undo) : step(undo, redo); }
    if (e.key.toLowerCase() === 'd' && view === 'edit' && question()) { e.preventDefault(); duplicate(qi); }
  };
  const warn = e => { if (dirty) { save().catch(() => {}); e.preventDefault(); } };
  addEventListener('keydown', keys); addEventListener('beforeunload', warn);
  leave = async () => { removeEventListener('keydown', keys); removeEventListener('beforeunload', warn); leave = null; await save().catch(e => toast(e.message, true)); };
  addEventListener('hashchange', () => leave?.(), { once: true });

  // ── Editing ──
  let dragged = null; // the item being dragged; the browser hides what is dragged until it is dropped
  /** Opens a section at its top. */
  const goTo = i => { si = i; select(-1, 'Section'); pane.go('form'); canvas.scrollTop = 0; scrollTo(0, 0); };
  /** After adding something: the form comes forward and the new part into sight. */
  const reveal = () => { pane.go('form'); canvas.querySelector('.item.sel')?.scrollIntoView({ block: 'nearest' }); };
  const names = () => new Set(def.sections.flatMap(s => s.questions.map(q => q.name)));
  const nameFor = text => {
    const base = (text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 40) || 'question').replace(/__+/g, '_'), used = names();
    let name = base, n = 1; while (used.has(name) || name in {}) name = `${base}_${++n}`; return name;
  };
  const sectionId = () => { let n = def.sections.length; while (def.sections.some(s => s.id === 's' + n)) n++; return 's' + n; };
  /** Puts new items in a list one by one, so each gets a field name of its own. */
  const place = (list, at, items) => { for (const [n, x] of items.entries()) list.splice(at + n, 0, { ...structuredClone(x), name: nameFor(x.label || { ...INPUTS, ...BLOCKS }[x.type]), label: x.label ?? '' }); };
  /** New items to the open section, next to the item 'at', or at the end without one. */
  const insert = (items, at, side = 'below') => { const list = section().questions, n = list.length; place(list, n, items); qi = putIn(list, list.slice(n), at, side); tab = 'Question'; };
  function add(type, at = question(), side) {
    if (PRESETS[type]) { commit(() => insert(PRESETS[type][1], at, side)); return reveal(); }
    const label = { ...INPUTS, ...BLOCKS }[type], q = { type, name: nameFor(label), label: isInput({ type }) ? `New ${label.toLowerCase()} question` : '' };
    if (LISTS.includes(type)) q.options = ['Option 1', 'Option 2'];
    if (type === 'matrix') Object.assign(q, { options: ['First row', 'Second row'], columns: ['Poor', 'Fine', 'Great'] });
    if (type === 'rating') q.max = 5;
    if (type === 'slider') Object.assign(q, { min: 0, max: 10 });
    if (type === 'note') q.text = 'Write something helpful here.';
    if (type === 'group') q.label = 'New group of questions';
    if (type === 'banner') q.label = 'Your heading';
    commit(() => { qi = putIn(section().questions, [q], at, side ?? 'below'); tab = 'Question'; }); reveal();
  }
  const span = i => spanOf(section().questions, i), partAt = i => section().questions.slice(i, i + span(i));
  const move = (from, at, side) => { const part = partAt(from); if (!part.includes(at)) commit(() => { qi = putIn(section().questions, part, at, side); }); };
  /** way: up, down, left, right or same (onto the line above). */
  const shift = (i, way) => { const step = stepOf(section().questions, i, way); if (step) commit(() => { qi = putIn(section().questions, ...step); }); return !!step; };
  const toSection = (i, to) => commit(() => { const part = partAt(i); takeOut(section().questions, part); si = to; qi = putIn(section().questions, part); });
  const duplicate = i => commit(() => { const list = section().questions, n = span(i), renamed = {}, part = structuredClone(partAt(i)), shared = list[i].beside || (list[i + 1]?.beside && n === 1); for (const q of part) q.name = renamed[q.name] = nameFor(q.label || q.type); for (const q of part) for (const r of q.showIf?.rules ?? []) r.name = renamed[r.name] ?? r.name; qi = putIn(list, part, list[i + n - 1], shared ? 'right' : 'below'); });
  const remove = i => { const group = section().questions[i].type === 'group'; commit(() => { takeOut(section().questions, [section().questions[i]]); qi = -1; tab = 'Section'; }); toast(group ? 'Group removed. Its questions stay. Undo brings it back.' : 'Question removed. Undo brings it back.'); };
  /** Opens one section, and one question of it, for editing. */
  const openAt = (id, name) => { const i = def.sections.findIndex(s => s.id === id); if (i >= 0) { si = i; qi = section().questions.findIndex(q => q.name === name); } tab = i < 0 ? 'Finish' : qi < 0 ? 'Section' : 'Question'; lastKey = null; show('edit'); canvas.querySelector('.item.sel')?.scrollIntoView({ block: 'center' }); };
  function pasteQuestions() {
    const text = h('textarea', { rows: 12, placeholder: '# About you\nWhat is your email? *\nWhich service do you need?\n- Branding\n- Website' }), count = h('p.muted', { role: 'status' }), read = () => questionsFrom(text.value);
    text.addEventListener('input', () => { const n = read().filter(isInput).length; count.textContent = n ? `${n} question${n === 1 ? '' : 's'} found` : ''; });
    const d = dialog('Paste questions', h('div.stack', null, f('One question per line', text, 'Put answers under a question, each starting with a dash. Start a line with # for a group heading. End a question with * to make it required.'), count), [btn('Add them', () => { const list = read(); if (!list.length) throw new Error('Paste or type a question first.'); commit(() => insert(list, question())); d.close(); toast(`Added to "${section().title}"`); }, '.primary')]);
    text.focus();
  }
  const lesson = (kind, module) => { const [, title, items] = LESSONS[kind], s = { id: sectionId(), title, description: '', module, questions: [] }; place(s.questions, 0, items); return s; };
  /** A menu that adds a lesson of the chosen kind at a place in the list. */
  const lessonMenu = (at, module) => h('select.addmenu', { 'aria-label': module ? `Add a lesson to ${module}` : 'Add a lesson', onchange: e => { const kind = e.target.value; if (kind) commit(() => { def.sections.splice(at(), 0, lesson(kind, module)); si = at(); qi = -1; tab = 'Section'; }); } }, h('option', { value: '' }, 'Add a lesson'), Object.entries(LESSONS).map(([k, [label]]) => h('option', { value: k }, label)));
  const moveSection = (from, to, module) => commit(() => { const open = section(), [s] = def.sections.splice(from, 1); if (module !== undefined) s.module = module; def.sections.splice(from < to ? to - 1 : to, 0, s); si = def.sections.indexOf(open); });
  const copySection = i => commit(() => {
    const s = structuredClone(def.sections[i]), renamed = {}; s.id = sectionId(); s.title += ' (copy)'; def.sections.splice(i + 1, 0, s); const copies = s.questions; s.questions = [];
    for (const q of copies) { const old = q.name; q.name = renamed[old] = nameFor(q.label || q.type); if (q.showIf) q.showIf = { mode: q.showIf.mode ?? 'all', rules: rulesOf(q.showIf).map(r => ({ ...r, name: renamed[r.name] ?? r.name })) }; s.questions.push(q); }
    si = i + 1; qi = -1;
  });
  const dropSection = i => { commit(() => { def.sections.splice(i, 1); si = Math.min(si > i ? si - 1 : si, def.sections.length - 1); qi = -1; }); toast(`${isCourse(def) ? 'Lesson' : 'Section'} removed. Undo brings it back.`); };
  const select = (i, t = 'Question') => { qi = i; tab = t; lastKey = null; draw(); };

  /** Length in whole minutes and a still picture of a video or audio file. Says so when this browser cannot play it, because clients could not either. */
  const look = file => new Promise(done => {
    const v = document.createElement('video'), src = URL.createObjectURL(file), end = async pic => { clearTimeout(slow); v.onerror = v.onseeked = null; URL.revokeObjectURL(src); done({ minutes: Number.isFinite(v.duration) && v.duration > 0 ? Math.max(1, Math.round(v.duration / 60)) : undefined, poster: pic ? await upload(new File([pic], `${file.name} cover.jpg`)).catch(() => undefined) : undefined }); };
    const slow = setTimeout(end, 8000);
    v.preload = 'auto'; v.muted = true;
    v.onloadedmetadata = () => { if (v.videoWidth) v.currentTime = Math.min(2, (Number.isFinite(v.duration) ? v.duration : 1) / 3); else end(); };
    v.onseeked = () => { const c = document.createElement('canvas'); c.width = 640; c.height = Math.round(640 * v.videoHeight / v.videoWidth); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); c.toBlob(end, 'image/jpeg', 0.8); };
    v.onerror = () => { toast(`${file.name} may not play in every browser. Save it as MP4 (H.264) to be safe.`, true); end(); };
    v.src = src;
  });
  /** Many lessons at once: every link and every file becomes a lesson after the open one. */
  function addMedia() {
    const links = h('textarea', { rows: 7, placeholder: 'Meet the team | https://youtu.be/...\nhttps://www.loom.com/share/...' }), module = h('input', { value: section().module ?? '' }), state = h('p.muted', { role: 'status' });
    const typeOf = u => /\.(png|jpe?g|gif|webp|avif|svg)(\?|$)/i.test(u) ? 'image' : /\.pdf(\?|$)/i.test(u) ? 'pdf' : /\.(mp3|m4a|wav)(\?|$)/i.test(u) || /spotify|soundcloud/.test(u) ? 'audio' : embedUrl(u) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(u) ? 'video' : 'embed';
    const put = list => commit(() => { for (const x of list) { const s = { id: sectionId(), title: x.title, description: '', module: module.value.trim(), minutes: x.minutes, questions: [{ type: x.type === 'audio' && embedUrl(x.url) ? 'embed' : x.type, name: nameFor(x.title), label: '', url: x.url, ...(x.poster && { poster: x.poster }) }] }; def.sections.splice(++si, 0, s); } qi = -1; tab = 'Section'; });
    const files = btn('Upload files', () => pickFile('video/*,image/*,audio/*,.pdf', async list => {
      const out = [], failed = [];
      for (const [i, file] of list.entries()) { state.textContent = `Uploading ${i + 1} of ${list.length}: ${file.name}`; try { const type = ['video', 'image', 'audio'].find(k => file.type.startsWith(k)) ?? 'pdf'; out.push({ title: file.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' '), type, url: await upload(file), ...(['video', 'audio'].includes(type) && await look(file)) }); } catch (e) { failed.push(`${file.name}: ${e.message}`); } }
      if (out.length) put(out);
      state.textContent = [out.length && `${out.length} added.`, ...failed].filter(Boolean).join(' '); if (!failed.length) { d.close(); toast(`${out.length} added`); }
    }, true));
    const d = dialog('Add videos or pictures', h('div.stack', null, f('Module', module, 'The new lessons go in this module.'), f('Links, one per line', links, 'YouTube, Vimeo, Loom, Google Drive, any web page, or a direct link to a video, picture or PDF. Write a title and | before the link to name the lesson.'), h('div.row', null, files, h('span.muted', null, 'Up to 1,000 MB each. Very long videos work best as links.')), state),
      [btn('Add the links', () => {
        const rows = links.value.split('\n').map(x => x.trim()).filter(Boolean).map(x => { const at = x.lastIndexOf('|'), url = x.slice(at + 1).trim(); return { url, title: at > 0 ? x.slice(0, at).trim() : '' }; }), bad = rows.find(x => !/^https:\/\/\S+$/.test(x.url));
        if (!rows.length) throw new Error('Paste a link first, or upload files.');
        if (bad) throw new Error(`This is not a full https:// link: ${bad.url.slice(0, 60)}`);
        put(rows.map((x, i) => ({ url: x.url, type: typeOf(x.url), title: x.title || `Lesson ${si + i + 2}` }))); d.close(); toast(`${rows.length} added`);
      }, '.primary')]);
  }

  const lessonsIn = m => m.items.map(s => def.sections[s.i]);
  const changeModules = fn => { const open = section(); commit(() => { fn(); si = Math.max(0, def.sections.indexOf(open)); qi = -1; tab = 'Section'; }); };
  const swapModule = (n, by) => changeModules(() => { const all = modules(def.sections).map(lessonsIn); [all[n], all[n + by]] = [all[n + by], all[n]]; def.sections = all.flat(); });
  const nameModule = (n, name) => changeModules(() => lessonsIn(modules(def.sections)[n]).forEach(s => { s.module = name.trim(); }));
  const dropModule = n => { changeModules(() => { const gone = lessonsIn(modules(def.sections)[n]); def.sections = def.sections.filter(s => !gone.includes(s)); }); toast('Module and its lessons removed. Undo brings them back.'); };
  /** A module is the lessons next to each other that carry its name, so it is renamed, moved and deleted as one. */
  function editModule(at) {
    const all = modules(def.sections), n = all.findIndex(m => m.items.some(s => s.i === at)), mine = all[n];
    const name = h('input', { id: 'modname', value: mine.name, placeholder: 'Getting started' }), then = fn => () => { fn(); d.close(); };
    const d = dialog('Module', h('form.stack', { id: 'module', onsubmit: e => { e.preventDefault(); nameModule(n, name.value); d.close(); } }, f('Module name', name), h('p.muted', null, `${mine.items.length} lesson${mine.items.length === 1 ? '' : 's'}: ${mine.items.map(s => s.title).join(', ')}`),
      h('div.row', null, n > 0 && btn('Move up', then(() => swapModule(n, -1)), '.small'), n < all.length - 1 && btn('Move down', then(() => swapModule(n, 1)), '.small'), btn('Add a lesson', () => { const last = mine.items.at(-1).i + 1; commit(() => { def.sections.splice(last, 0, { id: sectionId(), title: 'New lesson', description: '', module: mine.name, questions: [] }); si = last; qi = -1; tab = 'Section'; }); d.close(); }, '.small'),
        all.length > 1 && btn('Delete module', then(() => dropModule(n)), '.small.danger'))), [h('button.btn.primary', { form: 'module' }, 'Save name')]);
    name.focus(); name.select();
  }
  function newModule() {
    const names = modules(def.sections).map(m => m.name); let n = names.length + 1; while (names.includes(`Module ${n}`)) n++;
    commit(() => { def.sections.push({ id: sectionId(), title: 'New lesson', description: '', module: `Module ${n}`, questions: [] }); si = def.sections.length - 1; qi = -1; tab = 'Section'; });
    if (view === 'board') canvas.querySelectorAll('.bname')[names.length].select(); else editModule(si);
  }

  // ── Left: elements and sections ──
  const hits = h('div.asked'), seek = h('input', { type: 'search', placeholder: 'Find in this form', 'aria-label': 'Find a question, section or lesson', oninput: () => find() }), finder = h('div.stack', { style: 'margin-bottom:18px' }, seek, hits);
  const find = () => { const want = seek.value.trim().toLowerCase(), all = want ? def.sections.flatMap(s => [{ s, text: s.title }, ...s.questions.map(q => ({ s, q, text: q.label || q.text || '' }))]).filter(x => `${x.text} ${x.q?.name ?? ''}`.toLowerCase().includes(want)) : [];
    hits.replaceChildren(...all.slice(0, 12).map(({ s, q, text }) => h('button', { type: 'button', onclick: () => openAt(s.id, q?.name) }, h('span', null, text.slice(0, 80)), h('small', null, q ? s.title : isCourse(def) ? 'Lesson' : 'Section'))), want ? h('p.muted', null, !all.length ? 'Nothing matches.' : all.length > 12 ? `And ${all.length - 12} more` : '') : ''); };

  function drawLeft() {
    const course = isCourse(def);
    const item = ([type, label]) => h('button', { type: 'button', draggable: 'true', onclick: () => add(type), ondragstart: e => e.dataTransfer.setData('text/plain', 'new:' + type) }, label);
    const asks = [h('h2', null, 'Questions'), h('div.palette', null, Object.entries(INPUTS).map(item)), h('div', { style: 'margin-top:8px' }, btn('Paste questions', pasteQuestions, '.small'))], ready = [h('h2', null, 'Ready-made'), h('div.palette', null, Object.entries(PRESETS).map(([k, [label]]) => item([k, label])))], blocks = [h('h2', null, 'Content'), h('div.palette', null, Object.entries(BLOCKS).map(item))];
    const list = [h('h2', null, course ? 'Modules and lessons' : 'Sections'), course && h('div', { style: 'margin-bottom:10px' }, btn('Add videos or pictures', addMedia, '.small.primary')),
      h('div.sections', null, def.sections.map((s, i) => [course && (i ? (s.module ?? '') !== (def.sections[i - 1].module ?? '') : true) && h('button.modname', { type: 'button', title: 'Rename, move or add to this module', onclick: () => editModule(i) }, s.module || 'No module yet'), h('button.pick', { type: 'button', draggable: 'true', ondragstart: e => e.dataTransfer.setData('text/plain', 'section:' + i), 'aria-current': i === si ? 'true' : null, onclick: () => goTo(i),
        ondragover: e => { e.preventDefault(); e.currentTarget.classList.add('over'); }, ondragleave: e => e.currentTarget.classList.remove('over'),
        ondrop: e => { e.preventDefault(); const [kind, v] = e.dataTransfer.getData('text/plain').split(':'); if (kind === 'section' && Number(v) !== i) commit(() => { const [x] = def.sections.splice(Number(v), 1); if (course) x.module = s.module; def.sections.splice(i, 0, x); si = i; qi = -1; tab = 'Section'; }); else if (kind === 'move' && i !== si) toSection(Number(v), i); else e.currentTarget.classList.remove('over'); } }, h('b', null, course ? i + 1 : letter(i)), s.title),
        i === si && section().questions.some(q => q.type === 'group') && h('div.outline', null, section().questions.map((q, j) => q.type === 'group' && h('button', { type: 'button', 'aria-current': j === qi ? 'true' : null, onclick: () => { select(j); pane.go('form'); canvas.querySelector(`[data-i="${j}"]`)?.scrollIntoView({ block: 'center' }); } }, `${q.label || 'End of group'} (${span(j) - 1})`)))])),
      h('div', { style: 'margin-top:10px' }, course ? lessonMenu(() => si + 1, section().module) : btn('Add section', () => commit(() => { def.sections.splice(si + 1, 0, { id: sectionId(), title: 'New section', description: '', questions: [] }); si++; qi = -1; tab = 'Section'; }), '.small'), ' ', course && btn('New module', newModule, '.small'), !course && btn('Add content page', () => commit(() => { def.sections.splice(si + 1, 0, { id: sectionId(), title: 'New page', description: '', questions: [{ type: 'banner', name: nameFor('Banner'), label: 'Your heading', text: 'A page of its own between two sections. Add video, text, a web page or code from the left.' }] }); si++; qi = 0; tab = 'Question'; }), '.small'))];
    const jump = !course && def.sections.length > 1 && h('div', { style: 'margin-bottom:18px' }, f('Go to section', h('select', { value: si, onchange: e => goTo(Number(e.target.value)) }, def.sections.map((s, i) => h('option', { value: i }, `${letter(i)}. ${s.title}`)))));
    left.replaceChildren(finder, ...(jump ? [jump] : []), ...(course ? [...list, ...blocks, ...asks] : form.kind === 'survey' ? [...ready, ...asks, ...list, ...blocks] : [...asks, ...ready, ...blocks, ...list]).filter(Boolean)); // lessons come first in a course: they are what you manage
  }

  // ── Middle: the form itself ──
  const ruleText = c => rulesOf(c).map(r => `"${def.sections.flatMap(s => s.questions).find(q => q.name === r.name)?.label ?? r.name}" ${OPS[r.op ?? 'is']} ${['set', 'unset'].includes(r.op) ? '' : r.value ?? ''}`.trim()).join(c?.mode === 'any' ? ' or ' : ' and ');
  /** Everything at a glance: each section or lesson is a card you can drag, open, copy and delete. */
  function drawBoard() {
    const course = isCourse(def), problems = issuesOf(def), groups = course ? modules(def.sections) : [{ name: '', items: def.sections.map((s, i) => ({ i })) }], many = (n, x) => `${n} ${x}${n === 1 ? '' : 's'}`, asks = def.sections.flatMap(s => s.questions).filter(isInput);
    const dropAt = (to, module) => ({ ondragover: e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.add('over'); }, ondragleave: e => e.currentTarget.classList.remove('over'), ondrop: e => { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.remove('over'); const [kind, v] = e.dataTransfer.getData('text/plain').split(':'); if (kind === 'section' && (Number(v) !== to || module !== def.sections[to]?.module)) moveSection(Number(v), to, module); } });
    const card = ({ i }) => { const s = def.sections[i], x = lessonOf(s), bad = problems.filter(p => p.section === s.id), image = course && safeUrl(x.thumb), n = s.questions.filter(isInput).length, module = course ? s.module ?? '' : undefined;
      return h('article.bcard', { draggable: 'true', ondragstart: e => e.dataTransfer.setData('text/plain', 'section:' + i), ...dropAt(i, module) }, course && h('div.bcover', { style: image ? `background-image:url("${image.replace(/["\\]/g, encodeURIComponent)}")` : null }, h('span', null, x.kind)),
        h('button.btitle', { type: 'button', onclick: () => openAt(s.id) }, `${course ? i + 1 : letter(i)}. ${s.title}`), h('p.muted', null, [n ? many(n, 'question') : course ? '' : 'Content only', course && length(s.minutes), s.questions.some(q => q.correct?.length) && 'answers checked', s.questions.some(q => q.mustWatch) && 'must be watched'].filter(Boolean).join(', ')),
        rulesOf(s.showIf).length > 0 && h('p.when', null, 'Shown when ' + ruleText(s.showIf)), bad.length > 0 && h('button.fix', { type: 'button', onclick: () => openAt(bad[0].section, bad[0].question) }, bad.length === 1 ? bad[0].text : `${bad.length} things to fix`),
        h('div.row', null, [btn('Edit', () => openAt(s.id), '.small'), i > 0 && btn('Earlier', () => moveSection(i, i - 1, course ? def.sections[i - 1].module : undefined), '.small'), i < def.sections.length - 1 && btn('Later', () => moveSection(i, i + 2, course ? def.sections[i + 1].module : undefined), '.small'), btn('Copy', () => copySection(i), '.small'), def.sections.length > 1 && btn('Delete', () => dropSection(i), '.small.danger')].map(b => b && named(b, s.title)))); };
    canvas.replaceChildren(h('div.board', null, h('div.row', null, h('p', null, [course && many(groups.length, 'module'), many(def.sections.length, course ? 'lesson' : 'section'), many(asks.length, 'question'), course && length(def.sections.reduce((a, s) => a + (Number(s.minutes) || 0), 0)), !course && `${asks.filter(q => q.required).length} required`].filter(Boolean).join(', ')), h('span.grow'), course && btn('Add videos or pictures', addMedia, '.primary'), course ? btn('New module', newModule) : btn('Add section', () => { commit(() => { def.sections.push({ id: sectionId(), title: 'New section', description: '', questions: [] }); si = def.sections.length - 1; qi = -1; }); openAt(section().id); })),
      problems.length > 0 && h('p.muted', null, `${many(problems.length, 'thing')} to fix before you can publish.`),
      groups.map((m, n) => { const end = m.items.at(-1).i + 1; return h('section.bmodule', dropAt(end, course ? m.name : undefined), course && h('div.row', null, h('input.bname', { value: m.name, placeholder: 'Name this module', 'aria-label': `Name of module ${n + 1}`, onchange: e => nameModule(n, e.target.value) }), h('span.muted', null, [many(m.items.length, 'lesson'), length(m.items.reduce((a, s) => a + (Number(s.minutes) || 0), 0))].filter(Boolean).join(', ')), h('span.grow'), lessonMenu(() => end, m.name), n > 0 && btn('Module up', () => swapModule(n, -1), '.small'), n < groups.length - 1 && btn('Module down', () => swapModule(n, 1), '.small'), groups.length > 1 && named(btn('Delete module', () => dropModule(n), '.small.danger'), m.name || `module ${n + 1}`)),
        h('div.bcards', null, m.items.map(card))); })));
  }
  /** The real client page on this draft. Nothing is saved, sent or counted. */
  function drawTry(from) {
    try { localStorage.removeItem('onboarding:try'); } catch { /* private mode */ }
    window.tryApi = tryForm(def, lookOf(def.design, (kind, id) => partDef(id, kind), widgets, settings.language));
    const src = (kind, at = '') => `${page(kind, 'try')}&${Date.now()}${at}`, frame = h('iframe', { title: 'Preview', src: from === undefined ? src('f') : src('r', '#' + (from + 1)) });
    canvas.replaceChildren(h('div.tryout', null, h('div.row', null, btn('From the start page', () => drawTry(), '.small'), btn(`From "${section().title.slice(0, 40)}"`, () => drawTry(si), '.small'), h('span.muted', null, 'Works like the real page. Nothing is saved or sent.')), frame));
  }
  function drawCanvas() {
    if (view === 'try') return drawTry();
    if (view === 'board') { theme(canvas, { primary: settings.primary, background: '' }); return drawBoard(); }
    theme(canvas, def.design);
    const s = section(), top = canvas.scrollTop, client = { company: 'Example Company', name: 'Example Client' };
    const style = def.design.css && h('style', null, `@scope (.canvas) { ${def.design.css} }`), head0 = partDef(def.design.header, 'header'), foot0 = partDef(def.design.footer_id, 'footer');
    const frame = sheet => canvas.replaceChildren(...[style, head0 && h('div', { inert: true }, headerBar(head0, { widgets, builder: true })), sheet, foot0 && h('div', { inert: true }, footerBar(foot0, { widgets, builder: true }))].filter(Boolean));
    if (tab === 'Finish') return frame(h('div.sheet', { inert: true }, h('p.brand', null, 'Start page'), h('h3.sec', null, def.title), h('p', null, def.description), h('div.blocks', null, content(def.startBlocks, { widgets, client, builder: true })), h('div.item', null, h('p.muted', null, 'Their name, email and the Start button go here.')),
      h('p.brand', { style: 'margin-top:40px' }, 'After they submit'), h('h3.sec', null, def.finish.title), h('p', null, def.finish.message), h('div.blocks', null, content(def.finish.blocks, { widgets, client, builder: true }))));
    if (tab === 'Cover') { const c = def.course ?? {}, lessons = sectionsOf(def), cover = coverOf(c, lessons);
      if (!isCourse(def)) return frame(h('div.sheet', { inert: true }, cover ? hero({ title: def.title, label: labelOf(c), meta: length(lessons.reduce((a, x) => a + x.minutes, 0)), image: cover, slim: true }) : [labelOf(c) && h('p.brand', null, labelOf(c)), h('h3.sec', null, def.title)], h('p', { style: 'margin:18px 0' }, def.description), lessonsPanel(lessons, { cover })));
      return frame(h('div.sheet', { inert: true, style: 'max-width:1000px' }, hero({ title: def.title, label: labelOf(c), meta: [lessonsText(lessons.length), length(lessons.reduce((a, x) => a + x.minutes, 0)), c.host].filter(Boolean).join(' · '), image: cover, play: () => {}, playLabel: 'Start' }), tabs({ description: def.description, course: c, lessons }, { cover }), glance(c, lessons), lessonsPanel(lessons, { cover }))); }
    const head = [h('p.brand', { style: 'margin-bottom:8px' }, isCourse(def) ? [s.module, `Lesson ${si + 1}`].filter(Boolean).join(' · ') : `Section ${letter(si)}`), h('h3.sec', null, s.title), h('p', null, s.description), rulesOf(s.showIf).length > 0 && h('p.muted', { style: 'margin:-10px 0 16px' }, 'Shown when ' + ruleText(s.showIf))];
    const clear = () => canvas.querySelectorAll('[class*=drop-]').forEach(x => x.classList.remove('drop-before', 'drop-after', 'drop-left', 'drop-right'));
    const items = s.questions.map((q, i) => {
      const label = h('span', { contenteditable: 'plaintext-only', role: 'textbox', 'aria-label': 'Question text', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } },
        onblur: e => { const v = e.target.textContent.trim(); if (v !== q.label) commit(() => { section().questions[i].label = v; }); } }, q.label);
      const what = q.label || { ...INPUTS, ...BLOCKS }[q.type], node = field(q, { data: {}, client, widgets, builder: true, label }) ?? h('p', null, 'Unknown element');
      node.querySelector('.control')?.setAttribute('inert', '');
      const box = h(`div.item${i === qi ? '.sel' : ''}${q.type === 'group' ? '.grouped' : groupOf(s, i) ? '.ingroup' : ''}`, { 'data-i': i, onclick: e => { if (i !== qi && !e.target.closest('button, [contenteditable]')) select(i); } },
        h('div.tools', null, h('span.grip', { draggable: 'true', title: 'Drag to move', ondragend: () => { dragged = null; }, ondragstart: e => { dragged = i; e.dataTransfer.setData('text/plain', 'move:' + i); e.dataTransfer.setDragImage(box, 20, 20); } }, 'Drag'), { ...INPUTS, ...BLOCKS }[q.type], q.type === 'group' && ` of ${span(i) - 1}`, rulesOf(q.showIf).length > 0 && ', conditional', h('span.grow'),
          moveButtons(s.questions, i, what, way => shift(i, way)),
          [h('button', { type: 'button', onclick: () => { select(i); pane.go('settings'); } }, 'Edit'), h('button', { type: 'button', onclick: () => duplicate(i) }, 'Duplicate'), h('button', { type: 'button', onclick: () => remove(i) }, 'Delete')].map(b => named(b, what))), node);
      return box;
    });
    // Near the left or right edge of an item means beside it, as long as its line has room
    const spot = e => { const el = e.target.closest?.('.item'), at = s.questions[el?.dataset.i]; if (!at) return {}; const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width;
      return { el, at, side: (x < 0.25 || x > 0.75) && canJoin(s.questions, at, s.questions[dragged]) ? x < 0.25 ? 'left' : 'right' : e.clientY > r.top + r.height / 2 ? 'below' : 'above' }; };
    const sheet = h('div.sheet', { style: 'min-height:100%', ondragover: e => { e.preventDefault(); clear(); const p = spot(e); p.el?.classList.add({ left: 'drop-left', right: 'drop-right', above: 'drop-before', below: 'drop-after' }[p.side]); }, ondragleave: clear,
      ondrop: e => { e.preventDefault(); clear(); const [kind, v] = e.dataTransfer.getData('text/plain').split(':'), { at, side } = spot(e); if (kind === 'new' && v in { ...INPUTS, ...BLOCKS, ...PRESETS }) add(v, at ?? null, side); else if (kind === 'move') move(Number(v), at, side); } },
    head, items.length ? inLines(s.questions, q => items[s.questions.indexOf(q)]) : h('div.item.placeholder', { 'data-i': 0 }, 'Nothing here yet. Press a question or some content to add it, or drag it here.'),
    def.sections.length > 1 && h('nav.between', { 'aria-label': 'Sections' }, [[si - 1, 'Back to'], [si + 1, 'Next:']].map(([i, word]) => def.sections[i] && h('button.btn.small', { type: 'button', style: word === 'Next:' ? 'margin-left:auto' : null, onclick: () => goTo(i) }, `${word} ${def.sections[i].title}`))));
    frame(sheet); canvas.scrollTop = top;
  }

  // ── Right: properties ──
  const bind = (obj, key, label, opt = {}) => {
    const target = obj(), set = e => { const v = opt.parse ? opt.parse(e.target.value) : e.target.value; commit(() => { if (v === undefined) delete obj()[key]; else obj()[key] = v; }, `${si}.${qi}.${label}`); opt.after?.(); };
    const value = opt.show ? opt.show(target[key]) : target[key] ?? '';
    const control = opt.options ? h('select', { value, onchange: set }, opt.options.map(o => Array.isArray(o) ? h('option', { value: o[0] }, o[1]) : h('option', null, o))) : h(opt.rows ? 'textarea' : 'input', { rows: opt.rows, type: opt.rows ? null : opt.type ?? 'text', value, placeholder: opt.placeholder, oninput: set });
    return f(label, control, opt.hint);
  };
  const num = { type: 'number', parse: v => v === '' ? undefined : Number(v) };
  const linkList = { rows: 3, parse: v => v.split('\n').map(l => l.split('|').map(x => x.trim())).filter(l => l[0]).map(([label, url]) => ({ label, url: url ?? '' })), show: v => (v ?? []).map(l => `${l.label} | ${l.url}`).join('\n'), hint: 'One per line: Label | https://link' };
  const uploader = (accept, set, what) => { const b = btn('Upload a file', () => pickFile(accept, async ([file]) => { set(await upload(file), file); toast('Uploaded'); }), '.small'); return what ? named(b, what) : b; };

  /** Conditions for a question, or for a whole section, which is how surveys branch. */
  function showWhen(get, stop) {
    const before = [];
    for (const s of def.sections) { if (s === stop) break; let end = false; for (const x of s.questions) { if (x === stop) { end = true; break; } if (isInput(x)) before.push(x); } if (end) break; }
    const rules = rulesOf(get().showIf), mode = get().showIf?.mode === 'any' ? 'any' : 'all';
    /** Every change rewrites the condition in its current form, so old single-answer conditions upgrade on first edit. */
    const put = (list, m = mode) => commit(() => { if (list.length) get().showIf = { mode: m, rules: list }; else delete get().showIf; });
    const first = x => ({ name: x.name, op: valuesOf(x) ? 'is' : 'set', value: valuesOf(x)?.[0] ?? '' });
    const ruleBox = (r, i) => {
      const parent = before.find(x => x.name === r.name), op = r.op ?? 'is', change = patch => put(rules.map((x, j) => j === i ? { ...x, ...patch } : x));
      const value = ['set', 'unset'].includes(op) ? null : parent && valuesOf(parent) && ['is', 'not'].includes(op)
        ? h('select', { 'aria-label': 'Answer', value: r.value, onchange: e => change({ value: e.target.value }) }, valuesOf(parent).map(o => h('option', null, o)))
        : h('input', { 'aria-label': 'Answer', value: r.value ?? '', type: ['gt', 'lt'].includes(op) ? 'number' : 'text', onchange: e => change({ value: e.target.value }) });
      return h('div.rule', null,
        h('select', { 'aria-label': 'Question', value: r.name, onchange: e => { const x = before.find(y => y.name === e.target.value); change(first(x)); } }, !parent && h('option', { value: r.name }, `Missing: ${r.name}`), before.map(x => h('option', { value: x.name }, x.label.slice(0, 70)))),
        h('select', { 'aria-label': 'Check', value: op, onchange: e => change({ op: e.target.value }) }, Object.entries(OPS).map(([k, v]) => h('option', { value: k }, v))),
        value, h('button.btn.small.quiet', { type: 'button', onclick: () => put(rules.filter((_, j) => j !== i)) }, 'Remove this rule'));
    };
    if (!before.length) return [h('h2', null, 'Show only when'), h('p.muted', null, 'Add a question before this one to make it conditional.')];
    return [h('h2', null, 'Show only when'),
      rules.length > 1 && f('Match', h('select', { value: mode, onchange: e => put(rules, e.target.value) }, h('option', { value: 'all' }, 'All of these rules'), h('option', { value: 'any' }, 'Any one of them'))),
      h('div.rules', null, rules.length ? rules.map(ruleBox) : h('p.muted', null, 'Always shown.')),
      btn(rules.length ? 'Add another rule' : 'Add a rule', () => put([...rules, first(before.at(-1))]), '.small')];
  }
  const lessonQuestions = () => [h('h2', null, 'Questions for this lesson'), h('p.muted', null, 'Clients answer them under the video. Give a choice question a right answer to check what they learned.'),
    h('div.asked', null, section().questions.map((q, i) => isInput(q) && h('button', { type: 'button', onclick: () => select(i) }, h('span', null, q.label || INPUTS[q.type]), h('small', null, [INPUTS[q.type], q.correct?.length && 'checked', q.required && 'required'].filter(Boolean).join(', '))))),
    h('div.row', null, [['radio', 'Add a choice question'], ['textarea', 'Add a written answer'], ['file', 'Ask for a file']].map(([type, label]) => btn(label, () => add(type, section().questions.length), '.small')))];
  /** Right answers of a choice question. Clients never receive them. */
  const rightAnswer = q => { const put = list => commit(() => { if (list.length) question().correct = list; else delete question().correct; });
    return [h('h2', null, 'Right answer'), h('p.muted', null, 'Optional. Clients can only go on with the right answer, and you see their wrong tries in the submission.'),
      q.type === 'checkbox' ? h('div', null, q.options.map(o => h('label.check', null, h('input', { type: 'checkbox', checked: !!q.correct?.includes(o), onchange: e => put(q.options.filter(x => x === o ? e.target.checked : q.correct?.includes(x))) }), o)))
        : h('select', { 'aria-label': 'Right answer', value: q.correct?.[0] ?? '', onchange: e => put(e.target.value ? [e.target.value] : []) }, h('option', { value: '' }, 'Not checked'), q.correct?.[0] && !q.options.includes(q.correct[0]) && h('option', { value: q.correct[0] }, `Missing: ${q.correct[0]}`), q.options.map(o => h('option', null, o)))]; };
  /** One line per option, row or column. A new text for one carries over to right answers and conditions. */
  function choiceList(key, label, one, hint) {
    const list = () => question()?.[key] ?? [], id = `${si}.${qi}.${key}`, tidy = text => text.split('\n').map(x => x.trim()).filter(Boolean);
    const put = (next, at) => { commit(() => setChoices(def, question(), key, [...new Set(next)])); const x = right.querySelectorAll(`[data-list=${key}] input`)[at]; x?.focus(); x?.select(); };
    const fresh = () => { let n = list().length + 1; while (list().includes(`${one} ${n}`)) n++; return `${one} ${n}`; }, insert = (at, ...more) => put([...list().slice(0, at), ...more.filter(x => !list().includes(x)), ...list().slice(at)], at);
    const swap = (i, j) => { const next = [...list()]; [next[i], next[j]] = [next[j], next[i]]; put(next, j); };
    const small = (sign, name, x, off, fn) => h('button', { type: 'button', title: name, 'aria-label': `${name}: ${x}`, disabled: off, onclick: fn }, sign);
    const all = () => { const text = h('textarea', { rows: 14, value: list().join('\n') }), d = dialog(label, f('One per line', text), [btn('Use this list', () => { const next = tidy(text.value); if (!next.length) throw new Error('Write at least one line.'); put(next, 0); d.close(); }, '.primary')]); text.focus(); };
    return h('div.choicelist', { role: 'group', 'aria-label': label, 'data-list': key }, h('span', null, label), list().map((x, i) => h('div', null, h('input', { value: x, 'aria-label': `${one} ${i + 1}`,
      oninput: e => { const v = e.target.value.trim(), bad = !v || list().some((y, j) => j !== i && y === v); e.target.setAttribute('aria-invalid', String(bad)); if (bad || v === list()[i]) return; commit(() => setChoices(def, question(), key, list().map((y, j) => j === i ? v : y)), id + i); right.querySelector('.rightanswer')?.replaceChildren(...rightAnswer(question())); },
      onblur: e => { if (e.target.getAttribute('aria-invalid') !== 'true' || !e.target.isConnected) return; toast(e.target.value.trim() ? `"${e.target.value.trim()}" is already in the list, so the earlier text is back.` : 'It needs a text, so the earlier one is back. Press × to remove it.', true); e.target.value = list()[i] ?? ''; e.target.removeAttribute('aria-invalid'); },
      onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); insert(i + 1, fresh()); } },
      onpaste: e => { const lines = tidy(e.clipboardData.getData('text')); if (lines.length > 1) { e.preventDefault(); insert(i + 1, ...lines); } } }),
      small('↑', 'Move up', x, i === 0, () => swap(i, i - 1)), small('↓', 'Move down', x, i === list().length - 1, () => swap(i, i + 1)), small('×', 'Remove', x, list().length === 1, () => put(list().filter((_, j) => j !== i), Math.max(0, i - 1))))),
      h('div.row', null, btn(`Add ${one.toLowerCase()}`, () => insert(list().length, fresh()), '.small'), CHOICES.includes(question().type) && !list().includes('Other') && btn('Add "Other"', () => insert(list().length, 'Other'), '.small'), btn('Edit as a list', all, '.small')), h('small', null, hint));
  }
  const PANELS = {
    Question() {
      const q = question();
      if (!q) { const list = section().questions; return list.length ? [h('p.muted', null, 'Select a question in the form, or here, to change it.'), h('div.asked', null, list.map((x, i) => h('button', { type: 'button', onclick: () => select(i) }, h('span', null, x.label || { ...INPUTS, ...BLOCKS }[x.type]), h('small', null, { ...INPUTS, ...BLOCKS }[x.type]))))] : h('p.muted', null, `"${section().title}" is empty. Add a question or some content first.`); }
      const get = question, out = [];
      if (q.type === 'group') out.push(bind(get, 'label', 'Group heading', { hint: 'The questions below belong to this group until the next group. Empty the heading to end the group above instead.' }), bind(get, 'text', 'Description', { rows: 3 }), h('p.muted', null, 'Moving, duplicating or hiding the group does the same to its questions. Deleting it keeps them.'));
      else if (!isInput(q)) {
        for (const [key, label, o = {}] of FIELDS[q.type] ?? []) {
          if (o.type === 'checkbox') out.push(h('label.check', null, h('input', { type: 'checkbox', checked: !!q[key], onchange: e => commit(() => { question()[key] = e.target.checked; }) }), label));
          else out.push(bind(get, key, label, { ...o, ...(o.type === 'number' && num), ...(o.from && { show: v => v ?? '', parse: v => Number(v) || undefined }), options: o.from ? [['', 'Choose one'], ...saved('widget').map(w => [w.id, w.name])] : o.options && Object.entries(o.options) }));
          if (o.upload) out.push(uploader(o.upload, url => commit(() => { question()[key] = url; }), label));
        }
        if (q.type === 'note') out.push(h('p.muted', null, 'Use **bold** and [link text](https://...).'));
      } else {
        out.push(bind(get, 'label', 'Question', { rows: 2, hint: 'Use {{company}}, {{name}} or a field name in double braces to insert an answer.' }),
          f('Type', h('select', { value: q.type, onchange: e => commit(() => { const x = question(); x.type = e.target.value; if (LISTS.includes(x.type)) x.options ??= ['Option 1', 'Option 2']; else delete x.options; if (x.type === 'matrix') x.columns ??= ['Poor', 'Fine', 'Great']; else delete x.columns; delete x.correct; }) }, Object.entries(INPUTS).map(([k, v]) => h('option', { value: k }, v)))),
          h('label.check', null, h('input', { type: 'checkbox', checked: !!q.required, onchange: e => commit(() => { question().required = e.target.checked; }) }), 'Required'), bind(get, 'help', 'Help text'));
        if (q.type === 'matrix') out.push(choiceList('options', 'Rows', 'Row', 'Each row gets one answer.'), choiceList('columns', 'Columns', 'Column'));
        if (q.type === 'rank') out.push(choiceList('options', 'Options to put in order', 'Option'));
        if (CHOICES.includes(q.type)) out.push(choiceList('options', 'Options', 'Option', 'Enter adds the next one, and you can paste a whole list. "Other" gives clients a text box.'), h('div.stack.rightanswer', null, rightAnswer(q)));
        if (['text', 'textarea', 'email', 'tel', 'url', 'number', 'sign'].includes(q.type)) out.push(bind(get, 'placeholder', 'Example answer'));
        if (['number', 'slider'].includes(q.type)) out.push(h('div.grid2', null, bind(get, 'min', 'Lowest', num), bind(get, 'max', 'Highest', num)));
        if (q.type === 'rating') out.push(h('div.grid2', null, bind(get, 'min', 'Starts at', { options: [['', '1'], ['0', '0']], show: v => v === 0 ? '0' : '', parse: v => v === '0' ? 0 : undefined }), bind(get, 'max', 'Ends at', { ...num, hint: 'Up to 10' })), h('div.grid2', null, bind(get, 'low', 'Words at the low end'), bind(get, 'high', 'Words at the high end')), h('p.muted', null, 'From 0 to 10, the results also show your Net Promoter Score.'));
      }
      out.push(...showWhen(question, q), def.sections.length > 1 && f(isCourse(def) ? 'Move to lesson' : 'Move to section', h('select', { value: si, onchange: e => { toSection(qi, Number(e.target.value)); } }, def.sections.map((s, i) => h('option', { value: i }, `${isCourse(def) ? i + 1 : letter(i)}. ${s.title}`)))), h('p.muted', null, `Field name: ${q.name}`));
      return out;
    },
    Section() {
      const last = def.sections.length - 1, shift = d => commit(() => { const [s] = def.sections.splice(si, 1); si += d; def.sections.splice(si, 0, s); });
      const course = isCourse(def), main = section().questions[0], bare = course && !section().questions.some(q => Object.hasOwn(BLOCKS, q.type));
      return [bind(section, 'title', course ? 'Lesson title' : 'Section title', { after: drawLeft }), bare && [h('p.muted', null, 'Nothing to watch or read in this lesson yet. Add:'), h('div.row', null, ['video', 'image', 'note', 'pdf'].map(k => btn(LESSONS[k][0], () => commit(() => place(section().questions, 0, LESSONS[k][2])), '.small')))], course && FIELDS[main?.type]?.some(x => x[0] === 'url') && [bind(() => section().questions[0], 'url', FIELDS[main.type].find(x => x[0] === 'url')[1], FIELDS[main.type].find(x => x[0] === 'url')[2]), uploader(FIELDS[main.type].find(x => x[0] === 'url')[2].upload, async (url, file) => { const s = si, { minutes, poster } = ['video', 'audio'].includes(main.type) ? await look(file) : {}; commit(() => { const to = def.sections[s]; to.questions[0].url = url; if (minutes) to.minutes = minutes; if (poster) to.questions[0].poster = poster; }); }), main.type === 'video' && main.url?.startsWith('/files/') && h('label.check', null, h('input', { type: 'checkbox', checked: !!main.mustWatch, onchange: e => commit(() => { section().questions[0].mustWatch = e.target.checked; }) }), 'Must be watched to the end')], course && lessonQuestions(), course && [bind(section, 'module', 'Module', { after: drawLeft, hint: 'Lessons next to each other with the same module are shown together.' }), bind(section, 'minutes', 'Length in minutes', num), bind(section, 'thumb', 'Small picture', { placeholder: '/files/... or https://', hint: 'Empty uses the YouTube picture or the first image of the lesson.' }), uploader('image/*', url => commit(() => { section().thumb = url; }), 'Small picture'), bind(section, 'transcript', 'Transcript', { rows: 5, hint: 'Optional. What is said in the video, for clients who would rather read. Shown in a tab of its own.' })], !course && bind(section, 'minutes', 'Minutes needed', { ...num, hint: 'Optional. Clients see the total before they start.' }), bind(section, 'description', 'Description', { rows: 4 }), ...showWhen(section, section()), h('div.row', null, si > 0 && btn('Move up', () => shift(-1), '.small'), si < last && btn('Move down', () => shift(1), '.small'),
        btn('Duplicate', () => copySection(si), '.small'),
        last > 0 && btn('Delete', () => dropSection(si), '.small.danger'))];
    },
    Design() {
      const d = () => def.design;
      return [f('Look', h('select', { value: d().look ?? '', onchange: e => { commit(() => { Object.assign(def.design, e.target.value ? { look: 'course', primary: settings.primary || '#dc2626', background: '', font: 'Rajdhani' } : { look: '', primary: settings.primary || '#dc2626', background: '#f4f4f2', font: settings.font || 'Rajdhani' }); }); } }, Object.entries(LOOKS).map(([k, v]) => h('option', { value: k }, v))), 'Changing it also sets matching colours and font, which you can change below.'), bind(d, 'brand', 'Brand name'), bind(d, 'logo', 'Logo link', { placeholder: '/files/... or https://' }), uploader('image/*', url => commit(() => { def.design.logo = url; }), 'Logo'),
        h('div.grid2', null, bind(d, 'primary', 'Main colour', { type: 'color' }), bind(d, 'background', 'Background', { type: 'color' })), bind(d, 'mode', 'Light and dark', { options: Object.entries(MODES), hint: 'Your background colour is used on the side it suits.' }), bind(d, 'backgroundImage', 'Background image link', { placeholder: '/files/... or https://' }), uploader('image/*', url => commit(() => { def.design.backgroundImage = url; }), 'Background image'), bind(d, 'font', 'Font', { options: FONTS, show: v => FONTS.includes(v) ? v : FONTS[0] }), bind(d, 'width', 'Form width in pixels', { type: 'number', parse: v => Number(v) || 760, hint: '480 to 1200' }),
        bind(d, 'progress', 'Progress style', { options: [['bar', 'Bar'], ['steps', 'Steps'], ['dots', 'Dots'], ['percent', 'Percentage']] }), bind(d, 'booking', 'Booking button on top', { options: [['', 'Shown'], ['off', 'Hidden']], hint: 'Opens your booking link, or lets them ask for a time that lands under Bookings.' }), form.kind !== 'guide' && bind(d, 'prefill', '"Fill this in for me"', { options: [['', 'Offered on the first section'], ['off', 'Hidden']], hint: 'Suggests answers from the client\'s website, files and earlier forms. They check each one.' }), bind(d, 'language', 'Language of buttons and messages', { options: [['', 'Same as Settings'], ...Object.entries(LANGUAGES)] }), h('div.grid2', null, bind(d, 'nextLabel', 'Continue button', { placeholder: 'Save and continue' }), bind(d, 'submitLabel', 'Submit button', { placeholder: 'Submit my answers' })),
        h('h2', null, 'Saved header and footer'), bind(d, 'header', 'Header', { options: [['', ALL('header')], ['none', 'No header on this form'], ...saved('header').map(x => [x.id, x.name])], hint: 'Make these under Headers and Footers. One can show everywhere at once.' }), bind(d, 'footer_id', 'Footer', { options: [['', ALL('footer')], ['none', 'No footer on this form'], ...saved('footer').map(x => [x.id, x.name])] }),
        h('h2', null, 'Simple header and footer'), bind(d, 'headerLinks', 'Header links', linkList), bind(d, 'footer', 'Footer text', { rows: 2 }), bind(d, 'footerLinks', 'Footer links', linkList), bind(d, 'css', 'Your own CSS', { rows: 5, placeholder: '.card { border-radius: 0; }' })];
    },
    Cover() {
      const c = () => def.course ??= {}, files = () => c().files ??= [];
      if (!isCourse(def)) return [h('h2', null, 'Start page and library card'), bind(() => def, 'title', 'Title'), bind(() => def, 'description', 'Description', { rows: 4 }), bind(c, 'cover', 'Cover picture', { placeholder: '/files/... or https://', hint: 'Empty uses the first picture or video in the form.' }), uploader('image/*', url => commit(() => { c().cover = url; }), 'Cover picture'), h('div.grid2', null, bind(c, 'topic', 'Topic', { placeholder: 'Getting started', hint: 'Clients can filter by it.' }), bind(c, 'level', 'For whom', { placeholder: 'New clients' }))];
      const addFile = up => commit(() => files().push(up));
      return [h('h2', null, 'About'), bind(() => def, 'title', 'Title'), bind(() => def, 'description', 'Description', { rows: 4 }), bind(c, 'cover', 'Cover picture', { placeholder: '/files/... or https://', hint: 'Empty uses the picture of the first lesson that has one.' }), uploader('image/*', url => commit(() => { c().cover = url; }), 'Cover picture'),
        h('div.grid2', null, bind(c, 'topic', 'Topic', { placeholder: 'Getting started' }), bind(c, 'level', 'Level', { placeholder: 'Beginner' })), bind(c, 'learn', 'What they will be able to do', { rows: 4, hint: 'One per line' }), bind(c, 'before', 'Before they start', { rows: 3, hint: 'One per line' }),
        h('label.check', null, h('input', { type: 'checkbox', checked: !!c().inOrder, onchange: e => commit(() => { c().inOrder = e.target.checked; }) }), 'Lessons open one after another'),
        h('h2', null, 'Host'), bind(c, 'host', 'Name'), bind(c, 'role', 'Role', { placeholder: 'Account manager' }), bind(c, 'bio', 'About them', { rows: 3 }), bind(c, 'photo', 'Photo', { placeholder: '/files/... or https://' }), uploader('image/*', url => commit(() => { c().photo = url; }), 'Host photo'), bind(c, 'booking', 'Booking link', { placeholder: 'https://calendly.com/...' }),
        h('h2', null, 'Guests and features'), h('p.muted', null, 'Other people in this visual onboard. They stand beside the host.'), (c().guests ?? []).map((x, i) => { const g = () => c().guests[i]; return h('div.rowitem.stack', null, h('div.grid2', null, bind(g, 'name', `Name of guest ${i + 1}`), bind(g, 'as', 'Shown as', { options: Object.entries(GUESTS) })), bind(g, 'role', 'Role', { placeholder: 'Photographer' }), bind(g, 'bio', 'About them', { rows: 2 }), bind(g, 'photo', 'Photo', { placeholder: '/files/... or https://' }), uploader('image/*', url => commit(() => { g().photo = url; }), 'Guest photo'), bind(g, 'link', 'Link', { placeholder: 'https://' }), h('div', null, btn('Remove', () => commit(() => { c().guests.splice(i, 1); }), '.small'))); }), h('div', null, btn('Add a guest', () => commit(() => { (c().guests ??= []).push({ name: 'New guest', as: '' }); }), '.small')),
        h('h2', null, 'Resources'), h('p.muted', null, 'Files and links clients can open from any lesson.'), (c().files ?? []).map((x, i) => h('div.rowitem', null, bind(() => files()[i], 'label', `Name of file ${i + 1}`), bind(() => files()[i], 'url', `Link of file ${i + 1}`, { placeholder: 'https://' }), h('div', null, btn('Remove', () => commit(() => files().splice(i, 1)), '.small')))),
        h('div.row', null, btn('Upload files', () => pickFile('', async list => { for (const file of list) addFile({ label: file.name, size: size(file.size), url: await upload(file) }); }, true), '.small'), btn('Add a link', () => addFile({ label: 'New link', url: '' }), '.small'))];
    },
    Finish() {
      const x = () => def.finish, asked = type => def.sections.flatMap(s => s.questions).filter(q => q.type === type).map(q => [q.name, q.label.slice(0, 60)]);
      def.startBlocks ??= []; def.finish.blocks ??= [];
      const more = list => blockEditor(list, CONTENT, { widgets: saved('widget') }, commit);
      return [h('h2', null, 'Start page'), bind(() => def, 'title', 'Form title'), bind(() => def, 'description', 'Start page text', { rows: 4 }), more(def.startBlocks), h('h2', null, 'After they submit'), bind(x, 'title', 'Heading'), bind(x, 'message', 'Message', { rows: 4 }), more(def.finish.blocks), h('h2', null, 'Payment'), h('p.muted', null, 'Optional. Clients pay with what you set up under ', h('a', { href: '#/payments' }, 'Payments'), ': card, Apple Pay, Cash App, PayPal, Zelle or bank transfer.'), bind(x, 'payWhen', 'When they pay', { options: [['', 'After they submit'], ['before', 'Before they can submit']] }),
        bind(x, 'payLabel', 'What it is for', { placeholder: 'Onboarding deposit' }), h('div.grid2', null, bind(x, 'payAmount', 'Amount', { placeholder: '250.00' }), bind(x, 'payCurrency', 'Currency', { options: settings.currencies, show: v => v ?? 'USD' })), bind(x, 'payUrl', 'Or a payment link of your own', { placeholder: 'https://', hint: 'You then mark it paid yourself.' }), bind(x, 'payInfo', 'Other ways to pay', { rows: 3, hint: 'For example Zelle or bank transfer instructions.' }),
        h('h2', null, 'Booking'), h('p.muted', null, 'Optional. Turns a date answer into a booking request under Bookings, where you confirm or decline it.'),
        bind(x, 'bookDate', 'Date question', { options: [['', 'No booking'], ...asked('date')] }), h('div.grid2', null, bind(x, 'bookTime', 'Time question', { options: [['', 'None, 9:00'], ...asked('time')] }), bind(x, 'bookMinutes', 'Length in minutes', { ...num, placeholder: '60' }))];
    },
  };
  function drawRight() {
    right.replaceChildren(issues.length ? h('ul.issues', { role: 'alert' }, issues.map(x => h('li', null, h('button.fix', { type: 'button', onclick: () => openAt(x.section, x.question) }, x.text)))) : '', h('div.tabs', { role: 'tablist' }, Object.keys(PANELS).map(t => h('button', { type: 'button', role: 'tab', 'aria-selected': String(t === tab), onclick: () => { const canvasToo = [tab, t].some(x => ['Finish', 'Cover'].includes(x)) && tab !== t; tab = t; drawRight(); if (canvasToo) drawCanvas(); } }, t === 'Section' && isCourse(def) ? 'Lesson' : t))), h('div.stack', null, PANELS[tab]()));
  }
  function draw() { if (issues.length) issues = issuesOf(def); if (view === 'edit') { drawLeft(); drawRight(); } drawCanvas(); }

  // ── Publishing ──
  const publish = async () => {
    issues = issuesOf(def);
    if (issues.length) { show('edit'); pane.go('settings'); right.scrollTop = 0; throw new Error(issues.length === 1 ? 'Fix one thing before publishing.' : `Fix ${issues.length} things before publishing.`); }
    drawRight(); await save();
    const { version } = await api('POST', `forms/${id}/publish`);
    form.versions.unshift({ version, at: new Date().toISOString() }); live = flat(def); state.textContent = savedText();
    toast(`Version ${version} is live. Clients already filling it in keep the version they started.`);
  };
  const history = () => {
    const d = dialog('Published versions', form.versions.length ? h('ul.feed', null, form.versions.map(v => h('li', null, h('div.row', { style: 'justify-content:space-between' }, h('span', null, `Version ${v.version}`, h('small', null, when(v.at))), btn('Load into editor', async () => { const old = await api('GET', `forms/${id}/versions/${v.version}`); d.close(); commit(() => { def = old; si = 0; qi = -1; }); toast('Loaded. Publish to make it live.'); }, '.small'))))) : h('p', null, 'Not published yet.'));
  };
  /** Everything out and back: Excel to edit, JSON as an exact copy. */
  const exportAs = () => {
    const sheet = as => btn(as === 'csv' ? 'CSV, questions only' : 'Excel', async () => { await save(); await download(`/api/admin/forms/${id}/sheet?as=${as}`); d.close(); }, as === 'csv' ? '' : '.primary');
    const d = dialog('Export', h('div.stack', null, h('p', null, 'Edit the Excel file and bring it back with ' + (form.kind === 'guide' ? 'Upload lessons' : 'Upload a sheet') + ': every question, option, rule and design setting returns as you left it.'), form.kind === 'guide' && h('p', null, 'The lessons file has only titles, modules, players and chapters. Change it and bring it back with Upload lessons.'), h('p.muted', null, 'The file for answers has one row per client, to fill in and upload under Submissions, Import. The backup file is an exact copy for the Import button. It cannot be edited in Excel.')), [form.version > 0 && btn('File for answers (Excel)', async () => { await download(`/api/admin/export/responses?form=${id}&blank=1&as=xlsx`); d.close(); }), btn('Backup file (JSON)', () => { exportJson(); d.close(); }), form.kind === 'guide' && btn('Lessons and chapters (JSON)', async () => { await save(); await download(`/api/admin/forms/${id}/sheet?as=json`); d.close(); }), sheet('csv'), sheet('xlsx')]);
  };
  const fromSheet = ([x], replace) => commit(() => {
    if (x.merged) { si = 0; qi = -1; tab = 'Section'; def.sections = x.sections; applySettings(def, x.form); return; }
    const used = new Set(replace ? [] : def.sections.map(s => s.id)), old = def.sections;
    for (const s of x.sections) { let id = replace && old.find(o => o.title === s.title && !used.has(o.id))?.id, n = old.length + 1; if (!id) { while (used.has('s' + n) || old.some(o => o.id === 's' + n)) n++; id = 's' + n; } s.id = id; used.add(id); }
    if (!replace) { si = old.length; def.sections.push(...x.sections); } else { si = 0; def.sections = x.sections; applySettings(def, x.form); if (x.form) { def.startBlocks = x.startBlocks; def.finish.blocks = x.endBlocks; } }
    qi = -1; tab = 'Section';
  });
  const exportJson = () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(def, null, 1)], { type: 'application/json' })), download: `${form.slug}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

  const pane = panes(root, { form: 'Form', add: 'Add', settings: 'Settings' });
  title.textContent = def.title; state.textContent = savedText(); undoBtn.disabled = redoBtn.disabled = true;
  document.title = `${def.title} | Builder`;
  root.append(h('div.bar', null, h('div.where', null, crumbs([['Home', '#/'], [{ guide: 'Visual Onboard', survey: 'Surveys' }[form.kind] ?? 'My Forms', '#/' + listOf(form.kind)], ...inFolder('forms', listOf(form.kind), form.folder), [title]]), state), h('div.tools', { role: 'group', 'aria-label': 'Tools' }, views, phoneBtn, undoBtn, redoBtn, btn('Save', async () => { await save(); toast('Saved. Publish to make it live.'); }, '.small'), btn('Share', async () => { if (!form.versions.length) throw new Error('Publish the form first.'); shareForm({ ...await api('GET', 'forms/' + id), title: def.title }); }, '.small'), btn('Versions', history, '.small'), btn(form.kind === 'guide' ? 'Upload lessons' : 'Upload a sheet', async () => { await save(); sheetImport({ form: id, kind: form.kind }, fromSheet); }, '.small'), btn('Export', exportAs, '.small'),
    btn(form.kind === 'guide' ? 'Open live page' : 'Open live form', () => { if (!form.versions.length) throw new Error('Publish the form first.'); open(publicUrl(openPath(form)), '_blank', 'noopener'); }, '.small')), btn('Publish', publish, '.small.primary')), left, canvas, right, pane.bar);
  app.replaceChildren(root); show(view);
}
