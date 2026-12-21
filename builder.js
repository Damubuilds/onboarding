import { h, toast, dialog, field, theme, when, FONTS } from './ui.js';
import { INPUTS, BLOCKS, CHOICES, OPS, isInput, letter, checkDef, hiddenNames, rulesOf, groupOf } from './rules.js';
import { LANGUAGES } from './lang.js';
import { headerBar, footerBar } from './parts.js';
import { api, act, btn, f, publicUrl, pickFile, settings, shareForm, sheetImport } from './admin.js';
import { CONTENT, FIELDS } from './blocks.js';
import { blockEditor } from './studio.js';
import { content } from './messages.js';

let leave; // saves and unhooks the previous builder when you navigate away

export async function builder(app, id) {
  await leave?.();
  const form = await api('GET', 'forms/' + id);
  let def = form.draft, rev = form.rev, si = 0, qi = -1, tab = 'Question', preview = false, previewData = {};
  let undo = [], redo = [], lastKey, timer, dirty = false, saving, issues = [];

  const left = h('aside', { 'aria-label': 'Elements and sections' }), canvas = h('div.canvas'), right = h('aside', { 'aria-label': 'Properties' });
  const state = h('span.muted', { role: 'status' }, 'All changes saved'), title = h('h1');
  const undoBtn = h('button.btn.small', { type: 'button', onclick: () => step(undo, redo) }, 'Undo'), redoBtn = h('button.btn.small', { type: 'button', onclick: () => step(redo, undo) }, 'Redo');
  const previewBtn = h('button.btn.small', { type: 'button', 'aria-pressed': 'false', onclick: () => { preview = !preview; previewData = {}; previewBtn.setAttribute('aria-pressed', preview); previewBtn.textContent = preview ? 'Back to editing' : 'Preview'; drawCanvas(); } }, 'Preview');
  const phoneBtn = h('button.btn.small', { type: 'button', 'aria-pressed': 'false', onclick: () => { phoneBtn.setAttribute('aria-pressed', canvas.classList.toggle('phone')); } }, 'Phone size');
  const saved = kind => form.parts.filter(p => p.kind === kind), partDef = id => form.parts.find(p => p.id === Number(id))?.def, widgets = Object.fromEntries(saved('widget').map(p => [p.id, p.def]));
  const section = () => def.sections[si], question = () => section().questions[qi];

  // ── Saving and history ──
  async function save() {
    clearTimeout(timer);
    while (saving) await saving.catch(() => {});
    if (!dirty) return;
    dirty = false; state.textContent = 'Saving';
    saving = api('PUT', 'forms/' + id, { draft: def, rev });
    try { rev = (await saving).rev; if (!dirty) state.textContent = 'All changes saved'; }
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
    if (!(e.ctrlKey || e.metaKey) || e.target.closest('input, textarea, [contenteditable]') || document.querySelector('dialog[open]')) return;
    if (e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? step(redo, undo) : step(undo, redo); }
  };
  const warn = e => { if (dirty) { save().catch(() => {}); e.preventDefault(); } };
  addEventListener('keydown', keys); addEventListener('beforeunload', warn);
  leave = async () => { removeEventListener('keydown', keys); removeEventListener('beforeunload', warn); leave = null; await save().catch(e => toast(e.message, true)); };
  addEventListener('hashchange', () => leave?.(), { once: true });

  // ── Editing ──
  const names = () => new Set(def.sections.flatMap(s => s.questions.map(q => q.name)));
  const nameFor = text => {
    const base = (text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^[^a-z]+|_+$/g, '').slice(0, 40) || 'question').replace(/__+/g, '_'), used = names();
    let name = base, n = 1; while (used.has(name) || name in {}) name = `${base}_${++n}`; return name;
  };
  const sectionId = () => { let n = def.sections.length; while (def.sections.some(s => s.id === 's' + n)) n++; return 's' + n; };
  function add(type, index = qi < 0 ? section().questions.length : qi + 1) {
    const label = { ...INPUTS, ...BLOCKS }[type], q = { type, name: nameFor(label), label: isInput({ type }) ? `New ${label.toLowerCase()} question` : '' };
    if (CHOICES.includes(type)) q.options = ['Option 1', 'Option 2'];
    if (type === 'rating') q.max = 5;
    if (type === 'slider') Object.assign(q, { min: 0, max: 10 });
    if (type === 'note') q.text = 'Write something helpful here.';
    if (type === 'group') q.label = 'New group of questions';
    if (type === 'banner') q.label = 'Your heading';
    commit(() => { section().questions.splice(index, 0, q); qi = index; tab = 'Question'; });
  }
/** How many items move with item i: a group takes the questions under it. */
  const span = i => { const list = section().questions; if (list[i]?.type !== 'group' || !list[i].label?.trim()) return 1; let n = 1; while (i + n < list.length && list[i + n].type !== 'group') n++; return n; };
  const move = (from, to) => { const n = span(from); if (to < 0 || to > section().questions.length || (to > from && to <= from + n)) return; commit(() => { const part = section().questions.splice(from, n); qi = to > from ? to - n : to; section().questions.splice(qi, 0, ...part); }); };
  const duplicate = i => commit(() => { const n = span(i), renamed = {}, part = structuredClone(section().questions.slice(i, i + n)); for (const q of part) q.name = renamed[q.name] = nameFor(q.label || q.type); for (const q of part) for (const r of q.showIf?.rules ?? []) r.name = renamed[r.name] ?? r.name; section().questions.splice(i + n, 0, ...part); qi = i + n; });
  const remove = i => { const group = section().questions[i].type === 'group'; commit(() => { section().questions.splice(i, 1); qi = -1; tab = 'Section'; }); toast(group ? 'Group removed. Its questions stay. Undo brings it back.' : 'Question removed. Undo brings it back.'); };
  const select = (i, t = 'Question') => { qi = i; tab = t; lastKey = null; draw(); };

  // ── Left: elements and sections ──
  function drawLeft() {
    const item = ([type, label]) => h('button', { type: 'button', draggable: 'true', onclick: () => add(type), ondragstart: e => e.dataTransfer.setData('text/plain', 'new:' + type) }, label);
    left.replaceChildren(h('h2', null, 'Questions'), h('div.palette', null, Object.entries(INPUTS).map(item)), h('h2', null, 'Content'), h('div.palette', null, Object.entries(BLOCKS).map(item)), h('h2', null, 'Sections'),
      h('div.sections', null, def.sections.map((s, i) => [h('button.pick', { type: 'button', 'aria-current': i === si ? 'true' : null, onclick: () => { si = i; select(-1, 'Section'); canvas.scrollTop = 0; },
        ondragover: e => { e.preventDefault(); e.currentTarget.classList.add('over'); }, ondragleave: e => e.currentTarget.classList.remove('over'),
        ondrop: e => { e.preventDefault(); const [kind, v] = e.dataTransfer.getData('text/plain').split(':'); if (kind === 'move' && i !== si) commit(() => { const part = section().questions.splice(Number(v), span(Number(v))); def.sections[i].questions.push(...part); si = i; qi = def.sections[i].questions.length - part.length; }); else e.currentTarget.classList.remove('over'); } }, h('b', null, letter(i)), s.title),
        i === si && section().questions.some(q => q.type === 'group') && h('div.outline', null, section().questions.map((q, j) => q.type === 'group' && h('button', { type: 'button', 'aria-current': j === qi ? 'true' : null, onclick: () => { select(j); canvas.querySelector(`[data-i="${j}"]`)?.scrollIntoView({ block: 'center' }); } }, `${q.label || 'End of group'} (${span(j) - 1})`)))])),
      h('div', { style: 'margin-top:10px' }, btn('Add section', () => commit(() => { def.sections.splice(si + 1, 0, { id: sectionId(), title: 'New section', description: '', questions: [] }); si++; qi = -1; tab = 'Section'; }), '.small'), ' ', btn('Add content page', () => commit(() => { def.sections.splice(si + 1, 0, { id: sectionId(), title: 'New page', description: '', questions: [{ type: 'banner', name: nameFor('Banner'), label: 'Your heading', text: 'A page of its own between two sections. Add video, text, a web page or code from the left.' }] }); si++; qi = 0; tab = 'Question'; }), '.small')));
  }

  // ── Middle: the form itself ──
  function drawCanvas() {
    theme(canvas, def.design);
    const s = section(), top = canvas.scrollTop, client = { company: 'Example Company', name: 'Example Client' };
    const style = def.design.css && h('style', null, `@scope (.canvas) { ${def.design.css} }`), head0 = partDef(def.design.header), foot0 = partDef(def.design.footer_id);
    const frame = sheet => canvas.replaceChildren(...[style, head0 && h('div', { inert: true }, headerBar(head0)), sheet, foot0 && h('div', { inert: true }, footerBar(foot0))].filter(Boolean));
    if (tab === 'Finish') return frame(h('div.sheet', { inert: true }, h('p.brand', null, 'Start page'), h('h3.sec', null, def.title), h('p', null, def.description), h('div.blocks', null, content(def.startBlocks, { widgets, client, builder: true })), h('div.item', null, h('p.muted', null, 'Their name, email and the Start button go here.')),
      h('p.brand', { style: 'margin-top:40px' }, 'After they submit'), h('h3.sec', null, def.finish.title), h('p', null, def.finish.message), h('div.blocks', null, content(def.finish.blocks, { widgets, client, builder: true }))));
    const head = [h('p.brand', { style: 'margin-bottom:8px' }, `Section ${letter(si)}`), h('h3.sec', null, s.title), h('p', null, s.description), rulesOf(s.showIf).length > 0 && !preview && h('p.muted', { style: 'margin:-10px 0 16px' }, 'Shown only when its conditions are met.')];
    if (preview) {
      const hiddenNow = () => hiddenNames({ ...def, sections: def.sections.map(x => x === s ? { ...x, showIf: null } : x) }, previewData);
      const nodes = s.questions.map(q => [q.name, field(q, { data: previewData, client, widgets, change: (n, v) => { previewData[n] = v; sync(); } })]).filter(x => x[1]);
      const sync = () => { const hid = hiddenNow(); nodes.forEach(([n, el]) => { el.hidden = hid.has(n); }); };
      sync();
      frame(h('div.sheet', null, head, h('div.item', null, nodes.map(x => x[1]))));
      return;
    }
    const clear = () => canvas.querySelectorAll('.drop-before, .drop-after').forEach(x => x.classList.remove('drop-before', 'drop-after'));
    const items = s.questions.map((q, i) => {
      const label = h('span', { contenteditable: 'plaintext-only', role: 'textbox', 'aria-label': 'Question text', onkeydown: e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } },
        onblur: e => { const v = e.target.textContent.trim(); if (v !== q.label) commit(() => { section().questions[i].label = v; }); } }, q.label);
      const node = field(q, { data: {}, client, widgets, builder: true, label }) ?? h('p', null, 'Unknown element');
      node.querySelector('.control')?.setAttribute('inert', '');
      const box = h(`div.item${i === qi ? '.sel' : ''}${q.type === 'group' ? '.grouped' : groupOf(s, i) ? '.ingroup' : ''}`, { 'data-i': i, onclick: e => { if (i !== qi && !e.target.closest('button, [contenteditable]')) select(i); } },
        h('div.tools', null, h('span.grip', { draggable: 'true', title: 'Drag to move', ondragstart: e => { e.dataTransfer.setData('text/plain', 'move:' + i); e.dataTransfer.setDragImage(box, 20, 20); } }, 'Drag'), { ...INPUTS, ...BLOCKS }[q.type], q.type === 'group' && ` of ${span(i) - 1}`, rulesOf(q.showIf).length > 0 && ', conditional', h('span.grow'),
          h('button', { type: 'button', disabled: i === 0, 'aria-label': 'Move up', onclick: () => move(i, i - 1) }, 'Up'), h('button', { type: 'button', disabled: i + span(i) >= s.questions.length, 'aria-label': 'Move down', onclick: () => move(i, i + span(i) + span(i + span(i))) }, 'Down'),
          h('button', { type: 'button', onclick: () => select(i) }, 'Edit'), h('button', { type: 'button', onclick: () => duplicate(i) }, 'Duplicate'), h('button', { type: 'button', onclick: () => remove(i) }, 'Delete')), node);
      return box;
    });
    const spot = e => { const el = e.target.closest?.('.item'); if (!el) return { i: s.questions.length }; const r = el.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2; return { el, after, i: Number(el.dataset.i) + (after ? 1 : 0) }; };
    const sheet = h('div.sheet', { style: 'min-height:100%', ondragover: e => { e.preventDefault(); clear(); const p = spot(e); p.el?.classList.add(p.after ? 'drop-after' : 'drop-before'); }, ondragleave: clear,
      ondrop: e => { e.preventDefault(); clear(); const [kind, v] = e.dataTransfer.getData('text/plain').split(':'), { i } = spot(e); if (kind === 'new' && v in { ...INPUTS, ...BLOCKS }) add(v, i); else if (kind === 'move') move(Number(v), i); } },
    head, items.length ? items : h('div.item.placeholder', { 'data-i': 0 }, 'Drag a question here, or click one on the left.'));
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
  const uploader = (accept, set) => btn('Upload a file', () => pickFile(accept, async ([file]) => { const up = await api('POST', 'files', null, file); set('/files/' + up.id); }), '.small');

  /** Conditions for a question, or for a whole section, which is how surveys branch. */
  function showWhen(get, stop) {
    const before = [];
    for (const s of def.sections) { if (s === stop) break; let end = false; for (const x of s.questions) { if (x === stop) { end = true; break; } if (isInput(x)) before.push(x); } if (end) break; }
    const rules = rulesOf(get().showIf), mode = get().showIf?.mode === 'any' ? 'any' : 'all';
    /** Every change rewrites the condition in its current form, so old single-answer conditions upgrade on first edit. */
    const put = (list, m = mode) => commit(() => { if (list.length) get().showIf = { mode: m, rules: list }; else delete get().showIf; });
    const first = x => ({ name: x.name, op: CHOICES.includes(x.type) ? 'is' : 'set', value: CHOICES.includes(x.type) ? x.options[0] : '' });
    const ruleBox = (r, i) => {
      const parent = before.find(x => x.name === r.name), op = r.op ?? 'is', change = patch => put(rules.map((x, j) => j === i ? { ...x, ...patch } : x));
      const value = ['set', 'unset'].includes(op) ? null : parent && CHOICES.includes(parent.type) && ['is', 'not'].includes(op)
        ? h('select', { 'aria-label': 'Answer', value: r.value, onchange: e => change({ value: e.target.value }) }, parent.options.map(o => h('option', null, o)))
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
  const PANELS = {
    Question() {
      const q = question();
      if (!q) return h('p.muted', null, 'Select a question in the form to edit it.');
      const get = question, out = [];
      if (q.type === 'group') out.push(bind(get, 'label', 'Group heading', { hint: 'The questions below belong to this group until the next group. Empty the heading to end the group above instead.' }), bind(get, 'text', 'Description', { rows: 3 }), h('p.muted', null, 'Moving, duplicating or hiding the group does the same to its questions. Deleting it keeps them.'));
      else if (!isInput(q)) {
        for (const [key, label, o = {}] of FIELDS[q.type] ?? []) {
          if (o.type === 'checkbox') out.push(h('label.check', null, h('input', { type: 'checkbox', checked: !!q[key], onchange: e => commit(() => { question()[key] = e.target.checked; }) }), label));
          else out.push(bind(get, key, label, { ...o, ...(o.type === 'number' && num), ...(o.from && { show: v => v ?? '', parse: v => Number(v) || undefined }), options: o.from ? [['', 'Choose one'], ...saved('widget').map(w => [w.id, w.name])] : o.options && Object.entries(o.options) }));
          if (o.upload) out.push(uploader(o.upload, url => commit(() => { question()[key] = url; })));
        }
        if (q.type === 'note') out.push(h('p.muted', null, 'Use **bold** and [link text](https://...).'));
      } else {
        out.push(bind(get, 'label', 'Question', { rows: 2, hint: 'Use {{company}}, {{name}} or a field name in double braces to insert an answer.' }),
          f('Type', h('select', { value: q.type, onchange: e => commit(() => { const x = question(); x.type = e.target.value; if (CHOICES.includes(x.type)) x.options ??= ['Option 1', 'Option 2']; else delete x.options; }) }, Object.entries(INPUTS).map(([k, v]) => h('option', { value: k }, v)))),
          h('label.check', null, h('input', { type: 'checkbox', checked: !!q.required, onchange: e => commit(() => { question().required = e.target.checked; }) }), 'Required'), bind(get, 'help', 'Help text'));
        if (CHOICES.includes(q.type)) out.push(bind(get, 'options', 'Options', { rows: Math.min(12, q.options.length + 1), show: v => v.join('\n'), parse: v => [...new Set(v.split('\n').map(x => x.trim()).filter(Boolean))], hint: 'One per line. An option called Other adds a text box.' }));
        if (['text', 'textarea', 'email', 'tel', 'url', 'number'].includes(q.type)) out.push(bind(get, 'placeholder', 'Example answer'));
        if (['number', 'slider'].includes(q.type)) out.push(h('div.grid2', null, bind(get, 'min', 'Lowest', num), bind(get, 'max', 'Highest', num)));
        if (q.type === 'rating') out.push(bind(get, 'max', 'Number of steps', { ...num, hint: 'Up to 10' }));
      }
      out.push(...showWhen(question, q), h('p.muted', null, `Field name: ${q.name}`));
      return out;
    },
    Section() {
      const last = def.sections.length - 1, shift = d => commit(() => { const [s] = def.sections.splice(si, 1); si += d; def.sections.splice(si, 0, s); });
      return [bind(section, 'title', 'Section title', { after: drawLeft }), bind(section, 'description', 'Description', { rows: 4 }), ...showWhen(section, section()), h('div.row', null, si > 0 && btn('Move up', () => shift(-1), '.small'), si < last && btn('Move down', () => shift(1), '.small'),
        btn('Duplicate', () => commit(() => {
          const s = structuredClone(section()), renamed = {}; s.id = sectionId(); s.title += ' (copy)'; def.sections.splice(si + 1, 0, s); const copies = s.questions; s.questions = [];
          for (const q of copies) { const old = q.name; q.name = renamed[old] = nameFor(q.label || q.type); if (q.showIf) q.showIf = { mode: q.showIf.mode ?? 'all', rules: rulesOf(q.showIf).map(r => ({ ...r, name: renamed[r.name] ?? r.name })) }; s.questions.push(q); }
          si++; qi = -1;
        }), '.small'),
        last > 0 && btn('Delete', () => { commit(() => { def.sections.splice(si, 1); si = Math.max(0, si - 1); qi = -1; }); toast('Section removed. Undo brings it back.'); }, '.small.danger'))];
    },
    Design() {
      const d = () => def.design;
      return [bind(d, 'brand', 'Brand name'), bind(d, 'logo', 'Logo link', { placeholder: '/files/... or https://' }), uploader('image/*', url => commit(() => { def.design.logo = url; })),
        h('div.grid2', null, bind(d, 'primary', 'Main colour', { type: 'color' }), bind(d, 'background', 'Background', { type: 'color' })), bind(d, 'backgroundImage', 'Background image link', { placeholder: '/files/... or https://' }), uploader('image/*', url => commit(() => { def.design.backgroundImage = url; })), bind(d, 'font', 'Font', { options: FONTS }), bind(d, 'width', 'Form width in pixels', { type: 'number', parse: v => Number(v) || 760, hint: '480 to 1200' }),
        bind(d, 'progress', 'Progress style', { options: [['bar', 'Bar'], ['steps', 'Steps'], ['dots', 'Dots'], ['percent', 'Percentage']] }), bind(d, 'language', 'Language of buttons and messages', { options: [['', 'Same as Settings'], ...Object.entries(LANGUAGES)] }), h('div.grid2', null, bind(d, 'nextLabel', 'Continue button', { placeholder: 'Save and continue' }), bind(d, 'submitLabel', 'Submit button', { placeholder: 'Submit my answers' })),
        h('h2', null, 'Saved header and footer'), bind(d, 'header', 'Header', { options: [['', 'None'], ...saved('header').map(x => [x.id, x.name])], hint: 'Make these under Headers and Footers.' }), bind(d, 'footer_id', 'Footer', { options: [['', 'None'], ...saved('footer').map(x => [x.id, x.name])] }),
        h('h2', null, 'Simple header and footer'), bind(d, 'headerLinks', 'Header links', linkList), bind(d, 'footer', 'Footer text', { rows: 2 }), bind(d, 'footerLinks', 'Footer links', linkList), bind(d, 'css', 'Your own CSS', { rows: 5, placeholder: '.card { border-radius: 0; }' })];
    },
    Finish() {
      const x = () => def.finish, asked = type => def.sections.flatMap(s => s.questions).filter(q => q.type === type).map(q => [q.name, q.label.slice(0, 60)]);
      def.startBlocks ??= []; def.finish.blocks ??= [];
      const more = list => blockEditor(list, CONTENT, { widgets: saved('widget') }, commit);
      return [h('h2', null, 'Start page'), bind(() => def, 'title', 'Form title'), bind(() => def, 'description', 'Start page text', { rows: 4 }), more(def.startBlocks), h('h2', null, 'After they submit'), bind(x, 'title', 'Heading'), bind(x, 'message', 'Message', { rows: 4 }), more(def.finish.blocks), h('h2', null, 'Payment'), h('p.muted', null, 'Optional. Shown after submitting, with the methods you set up under Payments.'),
        bind(x, 'payLabel', 'What it is for', { placeholder: 'Onboarding deposit' }), h('div.grid2', null, bind(x, 'payAmount', 'Amount', { placeholder: '250.00' }), bind(x, 'payCurrency', 'Currency', { options: settings.currencies, show: v => v ?? 'USD' })), bind(x, 'payUrl', 'Or a payment link of your own', { placeholder: 'https://', hint: 'You then mark it paid yourself.' }), bind(x, 'payInfo', 'Other ways to pay', { rows: 3, hint: 'For example Zelle or bank transfer instructions.' }),
        h('h2', null, 'Booking'), h('p.muted', null, 'Optional. Turns a date answer into a booking request under Bookings, where you confirm or decline it.'),
        bind(x, 'bookDate', 'Date question', { options: [['', 'No booking'], ...asked('date')] }), h('div.grid2', null, bind(x, 'bookTime', 'Time question', { options: [['', 'None, 9:00'], ...asked('time')] }), bind(x, 'bookMinutes', 'Length in minutes', { ...num, placeholder: '60' }))];
    },
  };
  function drawRight() {
    right.replaceChildren(issues.length ? h('ul.issues', { role: 'alert' }, issues.map(x => h('li', null, x))) : '', h('div.tabs', { role: 'tablist' }, Object.keys(PANELS).map(t => h('button', { type: 'button', role: 'tab', 'aria-selected': String(t === tab), onclick: () => { const canvasToo = (tab === 'Finish') !== (t === 'Finish'); tab = t; drawRight(); if (canvasToo) drawCanvas(); } }, t))), h('div.stack', null, PANELS[tab]()));
  }
  function draw() { drawLeft(); drawCanvas(); drawRight(); }

  // ── Publishing ──
  const publish = async () => {
    issues = checkDef(def);
    if (issues.length) { drawRight(); right.scrollTop = 0; throw new Error(issues.length === 1 ? 'Fix one thing before publishing.' : `Fix ${issues.length} things before publishing.`); }
    drawRight(); await save();
    const { version } = await api('POST', `forms/${id}/publish`);
    form.versions.unshift({ version, at: new Date().toISOString() });
    toast(`Version ${version} is live. Clients already filling it in keep the version they started.`);
  };
  const history = () => {
    const d = dialog('Published versions', form.versions.length ? h('ul.feed', null, form.versions.map(v => h('li', null, h('div.row', { style: 'justify-content:space-between' }, h('span', null, `Version ${v.version}`, h('small', null, when(v.at))), btn('Load into editor', async () => { const old = await api('GET', `forms/${id}/versions/${v.version}`); d.close(); commit(() => { def = old; si = 0; qi = -1; }); toast('Loaded. Publish to make it live.'); }, '.small'))))) : h('p', null, 'Not published yet.'));
  };
  const exportJson = () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(def, null, 1)], { type: 'application/json' })), download: `${form.slug}.json` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

  title.textContent = def.title; undoBtn.disabled = redoBtn.disabled = true;
  document.title = `${def.title} | Builder`;
  app.replaceChildren(h('div.builder', null, h('div.bar', null, h('a', { href: '#/forms' }, 'Forms'), title, state, h('span.grow'), undoBtn, redoBtn, phoneBtn, previewBtn, btn('Save', async () => { await save(); toast('Saved. Publish to make it live.'); }, '.small'), btn('Share', async () => { if (!form.versions.length) throw new Error('Publish the form first.'); shareForm({ ...await api('GET', 'forms/' + id), title: def.title }); }, '.small'), btn('Versions', history, '.small'), btn('Add from a sheet', () => sheetImport(id, sections => commit(() => { const used = new Set(def.sections.map(s => s.id)); for (const s of sections) { let n = def.sections.length + 1; while (used.has('s' + n)) n++; s.id = 's' + n; used.add(s.id); } def.sections.push(...sections); si = def.sections.length - sections.length; qi = -1; tab = 'Section'; })), '.small'), btn('Export', exportJson, '.small'),
    btn('Open live form', () => { if (!form.versions.length) throw new Error('Publish the form first.'); open(publicUrl('/f/' + form.slug), '_blank', 'noopener'); }, '.small'), btn('Publish', publish, '.small.primary')), left, canvas, right));
  draw();
}
