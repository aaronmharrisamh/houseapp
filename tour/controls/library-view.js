// Only the static controls use markup. Display file names and status messages as text.
const icon = paths => `<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths}"/></svg>`;
const home = icon('M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9');

export function libraryView(actions, toasts) {
  const dialog = document.createElement('dialog');
  dialog.dataset.ui = 'library';
  dialog.className = 'library';
  dialog.setAttribute('aria-labelledby', 'library-title');
  dialog.innerHTML = `
    <header>
      <h2 id="library-title">House library</h2>
      <button type="button" class="main" data-ui="house-open" autofocus>
        ${icon('M3 6V4h7l2 2h9v4M3 6v14h16l3-10H6L3 20')}Open file
      </button>
      <button type="button" data-ui="house-close" aria-label="Close house library">${icon('M6 6l12 12M18 6 6 18')}</button>
    </header>
    <input type="file" data-ui="house-file" accept=".png,.webp,.gz,.gzip,.json,.txt" hidden>
    <p class="library-hint">Drop a <b>blueprint PNG</b> or <b>.house.gz</b> file or press <kbd>Ctrl</kbd> + <kbd>V</kbd> to paste a copied house.</p>
    <p role="status" data-ui="house-message"></p>
    <div class="library-grid" role="group" aria-label="Available houses"></div>
    <footer ${actions.imported ? '' : 'hidden'}>
      <h3>Current house <span></span></h3>
      <div class="library-actions">
        <button type="button" data-ui="house-save">${icon('M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5')}Save file</button>
        <button type="button" data-ui="house-as">Save as…</button>
        <button type="button" data-ui="house-copy">${icon('M8 8h12v13H8zM4 16V3h11')}Copy</button>
        <button type="button" data-ui="house-restore">Restore original</button>
      </div>
      <p class="library-hint">Save or copy this house with its furniture visibility setting. The original file stays in your library.</p>
      <form hidden>
        <label for="library-name">Name the copy</label>
        <input type="text" id="library-name" data-ui="house-name" maxlength="120" required>
        <p>Restore this house to its original state? This replaces the changes saved in the library.</p>
        <button type="button" data-ui="house-cancel">Cancel</button>
        <button type="submit" class="main" data-ui="house-confirm"></button>
      </form>
    </footer>`;
  document.body.append(dialog);

  const control = key => dialog.querySelector(`[data-ui="house-${key}"]`);
  const grid = dialog.querySelector('.library-grid'), current = dialog.querySelector('h3 span');
  const file = control('file'), status = control('message'), name = control('name');
  const form = dialog.querySelector('form'), buttons = dialog.querySelector('.library-actions');
  let version = 0, busy = '', closeNotice;

  function tile(item) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'library-tile';
    button.dataset.houseKey = item.key;
    button.innerHTML = `<span class="library-picture">${home}</span><strong></strong><small></small>`;
    button.querySelector('strong').textContent = item.name;
    button.querySelector('small').textContent = item.detail;
    const picture = button.firstElementChild;
    if (item.preview?.startsWith('data:image/')) {
      const image = new Image();
      image.alt = '';
      image.loading = 'lazy';
      image.onerror = () => image.remove();
      image.src = item.preview;
      picture.append(image);
    }
    if (item.active) {
      current.textContent = item.name;
      button.setAttribute('aria-current', 'true');
      const badge = document.createElement('span');
      badge.innerHTML = icon('M5 12l4 4L19 6') + 'Open';
      picture.append(badge);
    }
    button.onclick = () => item.active ? dialog.close() : run(() => actions.select(item.key), 'Opening house…');
    return button;
  }

  async function refresh() {
    const request = ++version;
    grid.setAttribute('aria-busy', 'true');
    try {
      const items = await actions.list();
      if (request !== version) return;
      current.textContent = '';
      grid.replaceChildren(...items.map(tile));
    } catch (error) {
      if (request === version) message(error.message, true);
    } finally {
      if (request === version) grid.removeAttribute('aria-busy');
    }
  }

  function open() {
    if (dialog.open) return;
    status.replaceChildren();
    status.classList.remove('error');
    dialog.showModal();
    if (busy) message(busy, false, true);
    return refresh();
  }

  // A modal makes the rest of the page inert. While it is open, report in
  // the dialog. A file dropped into the tour should never steal focus.
  function message(text, error = false, progress = false) {
    closeNotice?.();
    if (!dialog.open) {
      closeNotice = toasts.show(text, { key: 'library', kind: error ? 'error' : progress ? 'progress' : 'success' });
      return;
    }
    status.textContent = text;
    status.classList.toggle('error', error);
    if (text) status.scrollIntoView({ block: 'nearest' });
  }

  async function run(action, progress, success) {
    if (busy) return;
    busy = progress;
    dialog.setAttribute('aria-busy', 'true');
    message(progress, false, true);
    try {
      await action();
      edit(null);
      if (dialog.open && success && status.textContent === progress) message(success);
    } catch (error) {
      message(error.message || 'The action failed. Try again.', true);
    } finally {
      busy = '';
      dialog.removeAttribute('aria-busy');
    }
  }

  function edit(mode) {
    buttons.hidden = !!mode;
    form.hidden = !mode;
    if (!mode) return;
    const copy = mode === 'copy';
    form.querySelector('label').hidden = name.hidden = name.disabled = !copy;
    form.querySelector('p').hidden = copy;
    control('confirm').textContent = copy ? 'Save copy' : 'Restore';
    if (copy) {
      name.value = current.textContent.slice(0, 115) + ' copy';
      name.focus();
      name.select();
    } else control('cancel').focus();
  }

  control('close').onclick = () => dialog.close();
  dialog.onclose = () => {
    if (dialog.open) return;
    version++;
    status.replaceChildren();
    status.classList.remove('error');
    edit(null);
    if (busy) message(busy, false, true);
  };
  dialog.onkeydown = event => event.stopPropagation();
  dialog.oncancel = event => {
    if (!form.hidden) { event.preventDefault(); control('cancel').click(); }
  };
  control('open').onclick = () => { if (!busy) file.click(); };
  function receive(getFile) {
    return run(() => actions.openFile(getFile()), 'Checking house file…');
  }
  file.onchange = () => {
    const [selected] = file.files;
    file.value = '';
    if (selected) receive(() => selected);
  };
  control('save').onclick = () => run(() => actions.save(), 'Preparing file…', 'House file ready. Check your downloads.');
  control('copy').onclick = () => run(() => actions.copy(), 'Copying house…', 'House copied to the clipboard.');
  control('as').onclick = () => edit('copy');
  control('restore').onclick = () => edit('restore');
  control('cancel').onclick = () => {
    const returnTo = name.disabled ? 'restore' : 'as';
    edit(null);
    control(returnTo).focus();
  };
  form.onsubmit = event => {
    event.preventDefault();
    if (name.disabled) return run(() => actions.restore(), 'Restoring house…', 'Original house restored.');
    const title = name.value.trim();
    if (!title) { message('Enter a name for the house.', true); name.focus(); return; }
    run(() => actions.saveAs(title), 'Saving a copy…', 'Copy added to the library.');
  };
  return { open, refresh, message, receive, get shown() { return dialog.open; } };
}
