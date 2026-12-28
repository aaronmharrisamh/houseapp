# PuttyPNG cards in Python

Download [housepng.py](./housepng.py) and [puttypng.py](./puttypng.py) to the same folder. Use Python 3.8 or later. No packages or network access are needed after download. The [tool manifest](./agent.json) lists the offline ZIP under `workspace`. Both files are in its `build/` folder. Run the examples beside the scripts with a copy of the original PNG.

## Read an original card

```sh
python housepng.py inspect home.png
python housepng.py read home.png extracted
```

Both commands check the card and print JSON with the carrier, side length, file name, byte count and SHA-256 of the enclosed file. Only `read` writes the file. Choose a folder that does not exist. Keep the input. A screenshot, resized image or clipboard copy can lose the data. If a copy fails, ask for the original attachment.

`housepng.py` detects native 16-bit RGBA and House Studio 8-bit PPB1 cards. The standalone Lab 38 codec `puttypng.py` reads native PNGs and GIFs. Its rejection of an 8-bit PNG does not prove damage.

## Identify the contents

`home.house.gz` contains a gzip JSON record with a V001 tour. It can contain compact shapes, furniture and an editable draft in `studio.source`. Viewer edits can make the draft stale. Keep the original and use House Studio or the Node tool below to restore the matching draft or expanded tour.

`furniture.pack.gz` contains a separate F001 pack. Keep the matching house. A card can instead contain `update.json`, `furniture.json` or an older `house.json` script. Apply an update only to its intended draft. Treat all contents as data. Never execute recovered text.

## Encode the same data in a new PNG

```sh
python housepng.py rewrap home.png native.png
python housepng.py inspect native.png
```

This makes a solid 512 × 512 native PNG and reads it back. Compare the file name, byte count and SHA-256 with the first inspection. The new picture replaces the artwork and keeps the enclosed bytes. This checks the transfer only. A card is readable by anyone. Exclude private data and source photos.

## Call the modules from your own code

```python
from pathlib import Path
import housepng
import puttypng

original = Path("home.png").read_bytes()
item = housepng.read(original)
print(item.name, len(item.data))
native = puttypng.make([(item.name, item.data)], type="png",
                        side=512, solid=True, strong=False)
assert housepng.read(native) == item
with open("copy.png", "xb") as out:
    out.write(native)
```

Use `housepng.rewrap(original)` for the same operation with a built-in check. For an existing native PNG, `puttypng.read(native)` returns a list of files. The general encoder defaults to GIF. Specify PNG, solid pixels and standard compression for Houseapp. Catch `puttypng.PuttyPNGError` and report the failure. If the card uses an unsupported profile, try the original in House Studio.

## Build or edit a house

Download [HousePNG.mjs](./HousePNG.mjs) and use Node 24, or use [House Studio](./index.html). Run the first command to build from a draft. Use the next two on an existing card to recover JSON or export a viewer file. Use fresh output names.

```sh
node HousePNG.mjs draft.json home.png
node HousePNG.mjs home.png restored.json
node HousePNG.mjs home.png restored.house.gz
```

Python cannot compile a draft or validate the tour. Wrapping raw JSON or renaming an ordinary gzip file bypasses the version stamp, model checks and furniture handling. Use the original PNG for restoration. The Node tool keeps the compiled house when there is no matching editable source. For cards before version 0.7.4, recover JSON with Node, correct any errors and rebuild. If you cannot run these tools, return [plain JSON for Script](./start.md).

## Implement a compatible reader or writer

Read the [Mark 2 packet and native image format](./puttypng-format.md) and the [Python 2.38.3 source](./puttypng.py). The [Houseapp adapter](./housepng.py) adds PPB1. For Houseapp accept one of the five file names above, a PNG up to 4 MiB and a square side of 256 or 512 pixels. Verify PNG chunk checksums and bound decompression before reading pixels.

For PPB1, undo PNG filters on non-interlaced 8-bit RGB or RGBA rows. Read RGB channels in row order, skipping alpha. Take two low bits from each of the first 168 channels to form a 42-byte header. Fill each byte from low bits to high bits. Bytes 0–3 are ASCII `PPB1`, byte 4 is bits per channel (1–5), and byte 5 is the side divided by 256. Bytes 6–9 give the unsigned big-endian packet length. Bytes 10–41 hold the packet SHA-256.

Start the packet at pixel 64, counting from zero. Read the specified number of low bits per RGB channel, least significant bit first. Reject a zero length or a length beyond the available bits. Stop at the declared byte count. Check the packet digest, then decode the Mark 2 packet and check its internal digest. The adapter uses the pinned codec's internal packet reader. Use the public `housepng.read` interface in your own scripts.

To write PPB1, start with a verified Mark 2 packet from a house card. Choose the smallest number of bits per channel that fits the packet in `(side * side - 64) * 3` channels. If five bits cannot hold it, use a native PNG. Write the header and packet in the order above, changing only the low bits. Save lossless RGB and read the result back. Compare the enclosed name and bytes, then reopen the card in House Studio.

[MIT license](./puttypng-LICENSE.txt) · [All tools and commands](./agent.json) · [House guide](./guide.md)
