"""Read House Studio cards or rewrap their unchanged data as a native PNG.

Keep puttypng.py 2.38.3 beside this file. Python 3.8+, standard library only.
Use House Studio or HousePNG.mjs to compile, restore and validate a tour.
"""
import argparse
import hashlib
import json
from pathlib import Path
import struct
import zlib

import puttypng

MAX_PNG = 4 << 20
NAMES = ("home.house.gz", "furniture.pack.gz", "house.json", "furniture.json", "update.json")
SIGNATURE = b"\x89PNG\r\n\x1a\n"


def _check(ok, problem="Invalid blueprint pixels. Open the original PNG file."):
    if not ok:
        raise puttypng.PuttyPNGError(problem)


def _pixels(png, side, channels):
    """Read non-interlaced 8-bit PNG rows as RGB, as in blueprint/rgb.js."""
    at, parts = 33, []
    while True:
        _check(at + 12 <= len(png))
        size, tag = struct.unpack_from(">I4s", png, at)
        end = at + 8 + size
        _check(end + 4 <= len(png))
        _check(zlib.crc32(png[at+4:end]) == struct.unpack_from(">I", png, end)[0])
        if tag == b"IEND":
            _check(not size and end + 4 == len(png) and parts)
            break
        if tag == b"IDAT":
            _check(len(parts) < 4096)
            parts.append(png[at+8:end])
        else:
            _check(tag == b"PLTE" or tag[0] & 32)  # Skip ancillary chunks.
        at = end + 4

    width = side * channels
    want = side * (width + 1)
    stream = zlib.decompressobj()
    raw = stream.decompress(b"".join(parts), want + 1)
    _check(len(raw) == want and stream.eof and not stream.unused_data)
    rgb = bytearray()
    above = bytes(width)
    for start in range(0, want, width + 1):
        kind = raw[start]
        _check(kind <= 4)
        row = bytearray(raw[start+1:start+1+width])
        if kind:
            for x in range(width):
                a = row[x-channels] if x >= channels else 0
                b = above[x]
                if kind == 4:  # Paeth
                    c = above[x-channels] if x >= channels else 0
                    left, up, corner = abs(b-c), abs(a-c), abs(a+b-2*c)
                    predictor = a if left <= up and left <= corner else b if up <= corner else c
                else:
                    predictor = a if kind == 1 else b if kind == 2 else (a+b)//2
                row[x] = (row[x] + predictor) & 255
        above = row
        if channels == 4:
            row = row.copy()
            del row[3::4]
        rgb.extend(row)
    return rgb


def _packet(rgb, side):
    """Reverse blueprint/pixels.js. The first 64 pixels are reserved."""
    header = bytearray(42)
    for i in range(4 * len(header)):
        header[i//4] |= (rgb[i] & 3) << (2 * (i % 4))
    magic, bits, scale, size = struct.unpack_from(">4sBBI", header)
    _check(magic == b"PPB1" and scale == side//256 and 1 <= bits <= 5)
    _check(0 < size <= (side*side - 64)*3*bits//8)
    mask = (1 << bits) - 1
    packet = bytearray()
    value = count = 0
    for channel in memoryview(rgb)[64*3:]:
        value |= (channel & mask) << count
        count += bits
        if count >= 8:
            packet.append(value & 255)
            if len(packet) == size:
                break
            value >>= 8
            count -= 8
    _check(hashlib.sha256(packet).digest() == header[10:])
    return bytes(packet)


def read(png):
    """Return one puttypng.File(name, data). Verify transport, not house geometry."""
    _check(getattr(puttypng, "__version__", None) == "2.38.3",
           "Download both housepng.py and puttypng.py 2.38.3 from the same release.")
    _check(45 <= len(png) <= MAX_PNG and png[:16] == SIGNATURE + b"\0\0\0\rIHDR",
           "Use an original House Studio PNG up to 4 MiB.")
    side, height, depth, color = struct.unpack_from(">IIBB", png, 16)
    _check(side == height and side in (256, 512) and png[26:29] == bytes(3))
    _check(zlib.crc32(png[12:29]) == struct.unpack_from(">I", png, 29)[0])
    try:
        if depth == 16 and color == 6:
            files = puttypng.read(png)
        else:
            _check(depth == 8 and color in (2, 6))
            pixels = _pixels(png, side, 3 if color == 2 else 4)
            # The pinned core has no public packet reader. Reuse its file and digest checks.
            files = puttypng._unpack(_packet(pixels, side))
    except (zlib.error, struct.error, IndexError) as error:
        raise puttypng.PuttyPNGError("Invalid card. Open the original PNG file.") from error
    _check(len(files) == 1 and files[0].name in NAMES and files[0].data,
           "Expected one house, furniture or update file.")
    return files[0]


def rewrap(png, side=512):
    """Write the same file in a new 16-bit solid PNG. The artwork will change."""
    item = read(png)
    output = puttypng.make([item], type="png", side=side, solid=True, strong=False)
    _check(read(output) == item, "The new PNG failed verification.")
    return output


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="action", required=True)
    for name, help_text in (("inspect", "Show the format, file name, size and SHA-256."),
                            ("read", "Extract the original file to a new folder."),
                            ("rewrap", "Copy the enclosed data to a new native PNG.")):
        command = commands.add_parser(name, help=help_text)
        command.add_argument("png", type=Path)
        if name == "read":
            command.add_argument("folder", type=Path)
        elif name == "rewrap":
            command.add_argument("output", type=Path)
    args = parser.parse_args()
    try:
        with args.png.open("rb") as src:
            png = src.read(MAX_PNG + 1)
        if args.action == "rewrap":
            _check(args.output.suffix.lower() == ".png", "Use a new .png output name.")
            result = rewrap(png)
            with args.output.open("xb") as dest:
                dest.write(result)
            print("Saved native PNG", args.output)
            return
        name, data = read(png)
        if args.action == "read":
            args.folder.mkdir()
            with (args.folder / name).open("xb") as dest:
                dest.write(data)
        print(json.dumps(dict(carrier="PPB1" if png[24] == 8 else "native",
                              side=struct.unpack_from(">I", png, 16)[0], name=name,
                              bytes=len(data), sha256=hashlib.sha256(data).hexdigest())))
    except FileExistsError:
        parser.exit(1, "Choose a new output name or folder.\n")
    except (ValueError, OSError) as error:
        parser.exit(1, f"HousePNG: {error}\n")


if __name__ == "__main__":
    main()
