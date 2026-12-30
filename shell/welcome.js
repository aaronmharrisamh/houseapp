import { houseTransfer, holdsBlueprint, listen, paste, receive as acceptBlueprint } from '../blueprint/receive.js';
import { pasteShortcut } from '../blueprint/clipboard.js';
import { showShare } from '../blueprint/panel.js';
import { catalogue, fromText, demoHome, remember } from '../blueprint/catalogue.js';
import { blueprint } from '../tour/controls/blueprint.js';
import { houseIcon } from '../tour/controls/house-icons.js';

function recentCard(card) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'recent-house';
  button.dataset.recent = card.key;
  const image = document.createElement('span');
  image.className = 'house-tile';
  image.setAttribute('aria-hidden', 'true');
  if (card.preview?.startsWith('data:image/jpeg;base64,')) {
    const photo = new Image();
    photo.src = card.preview;
    photo.alt = '';
    photo.loading = 'lazy';
    image.append(photo);
  } else image.innerHTML = houseIcon(card.key);
  const text = document.createElement('span'), name = document.createElement('strong'), detail = document.createElement('small');
  name.textContent = card.name;
  text.append(name);
  if (card.detail && card.detail !== card.name) {
    detail.textContent = card.detail;
    text.append(detail);
  }
  button.append(image, text);
  button.title = [card.name, detail.textContent].filter(Boolean).join(' · ');
  return button;
}

function pasteMenu(home, on, action) {
  const menu = home.querySelector('.home-menu'), item = menu.querySelector('button');
  item.querySelector('kbd').textContent = pasteShortcut;
  let previous;
  const hide = () => { menu.hidden = true; };
  function dismiss() {
    hide();
    previous?.focus({ preventScroll: true });
  }
  on(home, 'contextmenu', e => {
    if (e.target.closest('a, input, textarea, select, [contenteditable], dialog') || home.hasAttribute('aria-busy')) return;
    e.preventDefault();
    if (menu.contains(e.target)) return;
    previous = e.target.closest('button, [tabindex]') ?? document.activeElement;
    menu.hidden = false;
    menu.style.left = Math.max(8, Math.min(e.clientX, innerWidth - menu.offsetWidth - 8)) + 'px';
    menu.style.top = Math.max(8, Math.min(e.clientY, innerHeight - menu.offsetHeight - 8)) + 'px';
    item.focus({ preventScroll: true });
  });
  on(item, 'click', () => { dismiss(); action(); });
  on(menu, 'keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); dismiss(); }
  });
  on(menu, 'focusout', hide);
  on(window, 'pointerdown', e => { if (!menu.hidden && !menu.contains(e.target)) hide(); });
  on(window, 'blur', hide);
  on(window, 'resize', hide);
  on(home, 'scroll', hide, true);
  on(window, 'paste', hide, true);
  on(window, 'dragover', hide);
}

function footer(home, on) {
  const terms = home.querySelector('.home-terms');
  on(home.querySelector('.home-info'), 'click', () => terms.showModal());
  const area = home.querySelector('.home-share');
  const button = area.querySelector('button'), link = area.querySelector('input'), status = area.querySelector('[role=status]');
  const updated = home.querySelector('[data-updated]');
  home.querySelector('.home-version').textContent = 'V' + globalThis.HOUSE_VERSION + ' Alpha';
  updated.textContent = new Date(updated.dateTime).toLocaleDateString('en-US', {
    month:'short', day:'numeric', year:'numeric', timeZone:'UTC'
  });

  let timer;
  const dismiss = () => {
    clearTimeout(timer);
    status.textContent = '';
    link.hidden = true;
  };
  on(button, 'click', async () => {
    if (home.hasAttribute('aria-busy')) return;
    dismiss();
    try {
      // This is always the public viewer. A local house ID must stay private.
      await navigator.clipboard.writeText(link.value);
      status.textContent = 'Link copied';
      timer = setTimeout(dismiss, 2000);
    } catch {
      status.textContent = 'Copy this link';
      link.hidden = false;
      link.focus();
      link.select();
    }
  });
  on(link, 'click', () => link.select());
  on(area, 'keydown', e => {
    if (e.key === 'Escape') { dismiss(); button.focus(); }
  });
  on(area, 'focusout', e => { if (!area.contains(e.relatedTarget)) dismiss(); });
  on(home, 'pointerdown', e => { if (!area.contains(e.target)) dismiss(); });
}

export async function welcome(home, open) {
  const find = selector => home.querySelector(selector);
  const file = find('#welcome-file'), drop = find('[data-home=file]'), message = find('#welcome-status');
  const listeners = new AbortController();
  const on = (target, event, handler, capture = false) => target.addEventListener(event, handler, { signal: listeners.signal, capture });
  let busy = false;
  footer(home, on);
  find('.home-sky').innerHTML = blueprint();
  function choose(selection) {
    listeners.abort();
    return open(selection);
  }
  async function check(action) {
    if (busy || listeners.signal.aborted) return;
    busy = true;
    home.setAttribute('aria-busy', 'true');
    message.textContent = 'Checking house file…';
    try {
      await action();
    } catch (error) {
      message.textContent = error.message || 'Cannot open this house. Choose another file.';
    } finally {
      busy = false;
      home.removeAttribute('aria-busy');
    }
  }
  async function openHouse(input) {
    const source = typeof input === 'string' ? fromText(input) : input;
    if (!source) throw Error('Choose a .house.gz file.');
    const {data, file:portable} = await houseTransfer(source);
    const { preflight } = await import('../tour/controls/library.js');
    await preflight(data);
    let key;
    try { key = await remember(portable, data); }
    catch { key = 'temporary-' + crypto.randomUUID(); }
    await choose({ key, data, furnished: data.settings?.furnished !== false });
  }
  const receive = input => check(() => openHouse(input));
  const receiveFile = async file => await holdsBlueprint(file)
    ? acceptBlueprint([file],callbacks).catch(e=>callbacks.report(e.message)) : receive(file);
  const callbacks = {
    decode:async(...args)=>(await import('../build/imports.js')).viewerInput(...args),
    open:receive,
    show:pack=>showShare({pack},callbacks),
    report:text=>{ message.textContent=text; }
  };
  const pasteHouse = () => check(() => paste({ ...callbacks, open: openHouse }));
  pasteMenu(home, on, pasteHouse);
  listen(window,callbacks,listeners.signal);
  on(home, 'click', e => {
    if (busy) { e.preventDefault(); return; }
    const button = e.target.closest('button');
    if (button === drop) file.click();
    if (button?.dataset.home === 'clipboard') pasteHouse();
    if (button?.dataset.home === 'demo') choose(demoHome.key);
    if (button?.dataset.recent) choose(button.dataset.recent);
  });
  on(file, 'change', () => {
    const chosen = file.files[0];
    file.value = '';
    if (chosen) receiveFile(chosen);
  });
  on(window, 'dragover', e => {
    e.preventDefault();
    home.classList.add('receiving');
    e.dataTransfer.dropEffect = 'copy';
  });
  on(window, 'dragleave', e => { if (!e.relatedTarget) home.classList.remove('receiving'); });
  function transfer(e) {
    home.classList.remove('receiving');
    const data = e.dataTransfer ?? e.clipboardData;
    const source = data?.files[0] || data?.getData('text/plain')?.trim();
    if (e.type === 'paste' && !data?.files.length && !source?.startsWith('HARRISXR-HOUSE:')) return;
    e.preventDefault();
    if (data?.files.length > 1) { message.textContent = 'Open one house at a time.'; return; }
    typeof source === 'string' ? receive(source) : receiveFile(source);
  }
  on(window, 'drop', transfer);
  on(window, 'paste', transfer);
  const recent = (await catalogue()).filter(card => card.key !== demoHome.key);
  const list = find('#recent-list');
  find('#recent-count').textContent = recent.length;
  if (recent.length) {
    list.replaceChildren(...recent.map(recentCard));
    find('.home-recent').hidden = false;
  }
}
