import { h, toast, safeUrl } from './ui.js';
import { api, btn, f, pickFile, refresh, isAdmin, upload, settings } from './admin.js';

const SIZES = [['Favicon', 32], ['Small', 100], ['Medium', 200], ['Large', 512]];

export function logoEditor(show) {
  let img, name = 'logo', turn = 0, flipX = 1, flipY = 1;
  const level = { brightness: 100, contrast: 100, saturate: 100 };
  const stage = h('canvas', { 'aria-label': 'Logo preview', role: 'img' }), previews = SIZES.map(([, n]) => h('canvas', { width: n, height: n, 'aria-hidden': 'true' }));
  const hint = h('p.muted', null, 'Choose a PNG, JPG, WebP or SVG file to start.');

  function draw() {
    if (!img) return;
    const w = img.naturalWidth || 512, ht = img.naturalHeight || 512, side = turn % 180 !== 0;
    stage.width = side ? ht : w; stage.height = side ? w : ht;
    const c = stage.getContext('2d');
    c.filter = `brightness(${level.brightness}%) contrast(${level.contrast}%) saturate(${level.saturate}%)`;
    c.translate(stage.width / 2, stage.height / 2); c.scale(flipX, flipY); c.rotate(turn * Math.PI / 180);
    c.drawImage(img, -w / 2, -ht / 2, w, ht);
    for (const p of previews) {
      const x = p.getContext('2d'), k = p.width / Math.max(stage.width, stage.height);
      x.clearRect(0, 0, p.width, p.width); x.imageSmoothingQuality = 'high';
      x.drawImage(stage, (p.width - stage.width * k) / 2, (p.width - stage.height * k) / 2, stage.width * k, stage.height * k);
    }
  }
  const blob = canvas => new Promise(done => canvas.toBlob(done, 'image/png'));
  const use = async file => {
    const next = new Image(), url = URL.createObjectURL(file);
    next.src = url;
    try { await new Promise((ok, bad) => { next.onload = ok; next.onerror = bad; }); } catch { throw new Error('That file is not an image this browser can read.'); } finally { URL.revokeObjectURL(url); }
    img = next; name = file.name.replace(/\.\w+$/, ''); hint.hidden = true; for (const x of controls.querySelectorAll(':disabled')) x.disabled = false; draw();
  }, choose = () => pickFile('image/*', ([file]) => use(file));
  const slider = (key, label) => f(label, h('input', { type: 'range', min: 0, max: 200, value: 100, style: 'width:100%', oninput: e => { level[key] = e.target.value; draw(); } }));
  const controls = h('div.panel.stack', null, btn('Choose a logo', choose, '.primary'), slider('brightness', 'Brightness'), slider('contrast', 'Contrast'), slider('saturate', 'Saturation'),
    h('div.row', null, btn('Rotate', () => { turn = (turn + 90) % 360; draw(); }, '.small'), btn('Flip across', () => { flipX *= -1; draw(); }, '.small'), btn('Flip down', () => { flipY *= -1; draw(); }, '.small')),
    btn('Reset', () => { turn = 0; flipX = flipY = 1; for (const k in level) level[k] = 100; controls.querySelectorAll('input').forEach(i => { i.value = 100; }); draw(); }),
    btn('Save to Files', async () => { const b = await blob(stage); await api('POST', 'files', null, new File([b], `${name}-edited.png`)); toast('Saved. Add it to a form under Design.'); }),
    isAdmin() && btn('Use as my company logo', async () => { const b = await blob(stage); await api('PUT', 'settings', { logo: await upload(new File([b], `${name}-logo.png`)) }); await refresh(); toast('Saved. It shows here and on new forms, headers and portals.'); }),
    btn('Download all sizes', async () => {
      for (const [i, [label, n]] of SIZES.entries()) { const a = h('a', { href: URL.createObjectURL(await blob(previews[i])), download: `${name}-${label.toLowerCase()}-${n}.png` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
    }));
  show('Logo editor', null, h('div.logoed', null, controls, h('div', null, h('div.stage', null, stage, hint), h('div.sizes', null, SIZES.map(([label, n], i) => h('div', null, previews[i], `${label}, ${n} px`))))));
  stage.width = stage.height = 1;
  for (const x of controls.querySelectorAll('input, button:not(.primary)')) x.disabled = true; // until there is a logo to work on
  const now = safeUrl(settings.logo); if (now) fetch(now).then(r => r.ok ? r.blob() : null).then(b => b && !img && use(new File([b], 'logo'))).catch(() => {}); // a logo on another site may not allow it: choose the file instead
}
