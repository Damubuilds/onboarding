// The panel to connect Claude, ChatGPT or Codex, for your team and for clients.
import { h, api, toast, when, confirmBox } from './ui.js';
import { t } from './lang.js';

/** as: 'team' or 'client'. Draws itself, and again after a change. */
export function assistantsPanel(as) {
  const box = h('section.card.panel.stack.assistants', null, h('p.loading'));
  const draw = async () => {
    const { door, list } = await api('GET', '/api/assistants?as=' + as);
    const copyBox = (label, text) => h('div.row.copyline', null, h('label.f', null, h('span', null, label), h('input.code', { value: text, readonly: true, onfocus: e => e.target.select() })), h('button.btn', { type: 'button', 'aria-label': `${t('Copy')}: ${label}`, onclick: async () => { await navigator.clipboard.writeText(text); toast(t('Copied')); } }, t('Copy')));
    const end = x => async () => { if (!await confirmBox(t('Disconnect {name}?').replace('{name}', x.name), t('It can no longer open your forms. What it filled in stays.'), t('Disconnect'))) return; await api('DELETE', `/api/assistants/${x.id}?as=${as}`); toast(t('Disconnected')); await draw(); };
    box.replaceChildren(...[h('h2', null, t('Claude, ChatGPT and Codex')),
      h('p', null, t('Connect your own assistant and ask it to fill in your forms. You sign in here, in a window of this site, and press Allow. It can read your open forms and fill in empty answers. It cannot change what you wrote and cannot send a form in: you check and send.')),
      copyBox(t('Address of this app'), door),
      h('ol.numbered', null, h('li', null, t('Copy the address.')), h('li', null, t('Claude: Settings, Connectors, Add custom connector. ChatGPT: Settings, Connectors, Create (needs developer mode). Paste the address there.')), h('li', null, t('A window of this site opens. Sign in and press Allow.')), h('li', null, t('Ask: "Fill in my open forms from our website."'))),
      h('div.row', null, h('a.btn', { href: 'https://claude.ai/settings/connectors', target: '_blank', rel: 'noopener' }, t('Open Claude')), h('a.btn', { href: 'https://chatgpt.com/#settings/Connectors', target: '_blank', rel: 'noopener' }, t('Open ChatGPT'))),
      h('details', null, h('summary', null, t('Codex and Claude Code, in a terminal')), h('div.stack', null, copyBox('Codex', `codex mcp add onboarding --url ${door}`), copyBox('Claude Code', `claude mcp add --transport http onboarding ${door}`))),
      list.length > 0 && h('h3', null, t('Connected')), list.length > 0 && h('ul.connected', null, list.map(x => h('li', null, h('div', null, h('strong', null, x.name), h('small', null, `${x.place}, ${x.used ? `${t('last used')} ${when(x.used)}` : t('not used yet')}`)), h('button.btn.small', { type: 'button', 'aria-label': `${t('Disconnect')}: ${x.name}`, onclick: end(x) }, t('Disconnect')))))].filter(Boolean));
  };
  draw().catch(e => box.replaceChildren(h('p.err', { role: 'alert' }, e.message)));
  return box;
}
