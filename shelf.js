// A client's own folders in the portal, for their library and their files. Folders made by the agency are locked: what is in them stays together.
import { h, dialog, icon, toast, confirmBox } from './ui.js';
import { t } from './lang.js';

const START = { library: ['Do first', 'Watch later', 'Finished'], files: ['Brand', 'Contracts', 'Invoices'] }; // shown until they make their own; kept once they use one
/** kind: 'library' or 'files'. all: everything kept for this client, changed here and sent whole. save(all) stores it, changed() draws again. */
export function shelves(kind, all, save, changed) {
  const mine = () => all[kind] ??= { folders: [], at: {} }, folders = () => mine().folders.length || all[kind].used ? mine().folders : START[kind].map(x => t(x)); let queue = Promise.resolve();
  const keep = () => { all[kind].used = true; changed(); queue = queue.then(() => save(all)).catch(e => toast(e.message, true)); }, own = () => { mine().folders = folders(); return mine(); };
  const name = (title, value, done) => {
    const box = h('input', { id: 'foldername', value, maxlength: 60, required: true }), d = dialog(title, h('form', { id: 'folderform', onsubmit: e => { e.preventDefault(); const x = box.value.trim().replaceAll('/', ' '); if (!x) return; if (x !== value && folders().includes(x)) return toast(t('You already have a folder with that name.'), true); d.close(); done(x); } }, h('div.q', null, h('label', { for: 'foldername' }, t('Name')), box)), [h('button.btn.primary', { form: 'folderform' }, t('Save'))]);
    box.select();
  };
  const S = {
    get folders() { return folders(); }, of: key => folders().includes(mine().at[key]) ? mine().at[key] : '', keys: folder => Object.keys(mine().at).filter(k => S.of(k) === folder),
    put(key, folder) { const x = own(); if (folder) x.at[key] = folder; else delete x.at[key]; keep(); toast(folder ? t('Moved to {folder}', { folder }) : t('Taken out of the folder')); },
    add: then => name(t('New folder'), '', x => { own().folders.push(x); keep(); then?.(x); }),
    rename: (old, then) => name(t('Rename folder'), old, x => { const m = own(); m.folders[m.folders.indexOf(old)] = x; for (const k in m.at) if (m.at[k] === old) m.at[k] = x; then?.(x); keep(); }),
    async remove(old, then) { if (!await confirmBox(t('Delete this folder?'), t('What is in it stays, outside the folder.'), t('Delete folder'))) return; const m = own(); m.folders = m.folders.filter(x => x !== old); for (const k in m.at) if (m.at[k] === old) delete m.at[k]; then?.(); keep(); },
    /** Makes something draggable onto a folder. */
    drag: key => ({ draggable: 'true', ondragstart: e => { e.dataTransfer.setData('text/shelf', key); e.dataTransfer.effectAllowed = 'move'; e.stopPropagation(); document.body.classList.add('dragging'); }, ondragend: () => document.body.classList.remove('dragging') }),
    /** Makes something take what is dropped on it. */
    drop: folder => ({ ondragover: e => { if (!e.dataTransfer.types.includes('text/shelf')) return; e.preventDefault(); e.currentTarget.classList.add('over'); }, ondragleave: e => e.currentTarget.classList.remove('over'), ondrop: e => { const key = e.dataTransfer.getData('text/shelf'); if (!key) return; e.preventDefault(); document.body.classList.remove('dragging'); S.put(key, folder); } }),
    /** The same with a tap, for phones and keyboards. */
    move: (key, title) => h('button.btn.icon.tofolder', { type: 'button', title: t('Move to a folder'), 'aria-label': `${t('Move to a folder')}: ${title}`, onclick: () => {
      const now = S.of(key), go = x => { d.close(); S.put(key, x); }, d = dialog(t('Move to a folder'), h('div.folderpick', null, folders().map(x => h('button', { type: 'button', 'aria-pressed': String(x === now), onclick: () => go(x) }, icon('folder'), x)), now && h('button', { type: 'button', onclick: () => go('') }, icon('back'), t('Take out of the folder')), h('button', { type: 'button', onclick: () => { d.close(); S.add(x => S.put(key, x)); } }, icon('plus'), t('New folder'))));
    } }, icon('folder')),
  };
  return S;
}
