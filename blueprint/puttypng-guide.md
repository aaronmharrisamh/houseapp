# PuttyPNG Mark 2 core 2.38.1: guide for LLMs and developers

PuttyPNG puts files into a PNG or GIF and gets them back, byte for byte. You need only this guide. Do not read or retype the minified code. Copy the file.

| File | Use |
|---|---|
| `puttypng-core.mjs` | Makes and reads pictures. No dependencies, no network. |
| `puttypng-strong.mjs` | Optional. Smaller pictures for text. Needs WebAssembly and 160 MB of memory. |

Download: https://puttypng.com/core/puttypng-core.mjs and https://puttypng.com/core/puttypng-strong.mjs

## Node 20+, Deno, Bun

```js
import {readFile, writeFile} from 'node:fs/promises'
import {PuttyPNG} from './puttypng-core.mjs'

const picture = await PuttyPNG.make([{name: 'report.pdf', data: await readFile('report.pdf')}])
await writeFile('report.gif', picture)

const {files, text} = await PuttyPNG.read(await readFile('report.gif'))
for (const f of files) await writeFile('copy-of-' + f.name, f.data)
```

## Web page (https or localhost)

```html
<input type="file" id="pick" multiple> <a id="save">Save</a>
<script type="module">
import {PuttyPNG} from './puttypng-core.mjs'
pick.onchange = async () => {
  try {
    const picture = await PuttyPNG.make(pick.files, {type: 'png'})
    save.href = URL.createObjectURL(new Blob([picture], {type: 'image/png'}))
    save.download = 'files.png'
  } catch (e) { alert(e.message) }
}
</script>
```

One offline HTML file (a double-click, no server): put the complete text of `puttypng-core.mjs` in a `<script type="module">`, without an import line. Write your code below it in the same script and use `PuttyPNG`. For strong pictures, put the text of `puttypng-strong.mjs` there too and call `PuttyPNG.use(strong)`. Let a program copy the text. The export lines at the end of the engine text are correct in this script.

## Large files on a web page

`make` and `read` stop the page while they work: about 1 second for 1 MiB and 3 seconds for 5 MiB. For more than 1 MiB, use a web worker. File `puttypng-worker.mjs`:

```js
import {PuttyPNG} from './puttypng-core.mjs'
onmessage = async e => {
  try { postMessage({picture: await PuttyPNG.make(e.data.files, e.data.options)}) }
  catch (error) { postMessage({error: error.message}) }
}
```

In the page:

```js
const worker = new Worker('./puttypng-worker.mjs', {type: 'module'})
worker.onmessage = e => e.data.error ? alert(e.data.error) : usePicture(e.data.picture)
worker.postMessage({files: [...pick.files], options: {type: 'gif'}})
```

If the website has a Content-Security-Policy, the core needs only `script-src 'self'`. The strong compression also needs `'wasm-unsafe-eval'`. Without it, use the core alone.

## Functions

- `make(input, options)` returns a `Uint8Array`. Input: text, `Uint8Array`, `ArrayBuffer`, `Blob`, `File`, or a list of `File` or `{name, data}`. Text without a name becomes `note.txt`. Bytes without a name become `data.bin`. The function reads its own result before it returns.
- Options: `type` is `'gif'` (default, animated, holds more) or `'png'` (one still picture). `side` is `256` (default) or `512`. `solid: true` makes an opaque PNG with a clearer drawing. If the data does not fit in a 256 PNG, the function makes a 512 PNG.
- `read(input)` returns `{files, text, type, side}`. Each file has `name` and `data` (`Uint8Array`). `text` is the first file as text. It is `null` if that file is not UTF-8 text.
- `PuttyPNG.use(strong)` turns on the optional compression for all later calls: `import {strong} from './puttypng-strong.mjs'`. `PuttyPNG.use(null)` turns it off. It helps with text. `make` compares both methods and keeps the smaller result. It does not run for packed files (ZIP, JPEG, video), because they cannot become smaller. `read` needs it for each picture that was made with it.
- Errors are normal `Error` objects without codes. Show `error.message` to the user. A frequent cause: a message app or website changed the picture, for example to JPEG or video. Then only the original file helps.

## Rules

1. Tell the user: the data is not encrypted. Anyone can read the picture.
2. Keep the exact bytes. Do not use a canvas, resize, take a screenshot, optimize or convert. Send the picture as a file.
3. Limits: 1 to 128 files, 16 MiB in total, different names without folders. After compression, a GIF holds at most 12 MiB and a PNG about 0.4 MB (256) or 1.6 MB (512). Packed files (ZIP, JPEG, video) do not become smaller, so use at most 12 MiB of them. A GIF grows with the data: about 1.4 bytes for each compressed byte, and at least 36 KB.
4. `read` cannot open every picture from puttypng.com. If the error names the full app, tell the user to open it there.
5. A chat without code tools cannot make a picture. Give the user the code or https://puttypng.com.
