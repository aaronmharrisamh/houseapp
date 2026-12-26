// Load the same document and assets as the direct Studio page, keeping the
// main URL for shared links and Back. No tour input handlers have started.
export async function openStudio() {
  globalThis.houseLoading?.stop();
  const source = new URL('../build/', import.meta.url);
  const reply = await fetch(new URL('index.html', source));
  if (!reply.ok) throw Error('Cannot open House Studio (' + reply.status + ').');
  const editor = new DOMParser().parseFromString(await reply.text(), 'text/html');
  editor.body.dataset.integrated = '';
  editor.body.querySelectorAll('script, noscript').forEach(node => node.remove());

  const base = document.createElement('base');
  base.href = source.href;
  const css = editor.querySelector('link[rel="stylesheet"]');
  const loaded = new Promise((resolve, reject) => {
    css.onload = resolve;
    css.onerror = () => reject(Error('Cannot load the Studio style sheet.'));
  });
  const previous = document.head.querySelectorAll('link[rel="stylesheet"]');
  document.head.prepend(base);
  document.head.append(css);
  await loaded;
  previous.forEach(node => node.remove());
  document.title = editor.title;
  document.body.replaceWith(editor.body);
  const { startEditor } = await import('../build/studio.js');
  return startEditor();
}
