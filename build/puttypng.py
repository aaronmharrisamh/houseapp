"""PuttyPNG Mark 2 for Python, version 2.38.3. Puts files into a PNG or GIF and gets them back, byte for byte.
MIT License, (c) 2026 Aaron M. Harris. https://puttypng.com - one file, Python 3.8 or later, no packages, no network.

    import puttypng

    picture = puttypng.make("hello")                                      # bytes of a GIF
    picture = puttypng.make([("a.pdf", data), ("b.txt", "text")], type="png")
    for name, data in puttypng.read(picture):                             # data is bytes
        print(name, len(data))

make(files, type="gif", side=256, solid=False, strong=False) -> bytes
    files   text, bytes, a dict {name: data}, or a list of (name, data). data is text or bytes.
    type    "gif" (animated, holds up to 12 MiB after compression) or "png" (one still picture, up to 1.6 MB).
    side    256 or 512. A PNG changes to 512 when 256 is too small.
    solid   an opaque PNG with a clearer drawing. It does not survive the color conversion of a message app.
    strong  smaller pictures for text, but slow: about 25 seconds for 1 MB. The JavaScript core then needs its strong file.
read(picture) -> list of File(name, data)
Both raise PuttyPNGError (a ValueError) with a message for the user. Limits: 1 to 128 files, 16 MiB in total.

MP4 is experimental and not in this file: it needs an additional library for video, such as PyAV or FFmpeg.
type="mp4" and MP4 files give a clear error. See PuttyVideo in https://puttypng.com/core/guide.md

NOT ENCRYPTED: anyone can read a picture. Keep the exact bytes: no resize, screenshot, optimizer or conversion.
Command line:  python puttypng.py make out.gif FILE...   (or out.png)
               python puttypng.py read picture.gif FOLDER
The file format: https://puttypng.com/core/format.md
"""
import base64
import hashlib
import math
import re
import struct
import sys
import unicodedata
import zlib
from array import array
from bisect import bisect_left, bisect_right
from itertools import accumulate
from pathlib import Path
from typing import NamedTuple

__version__ = "2.38.3"
__all__ = ["make", "read", "File", "PuttyPNGError"]

MOST_INPUT = 16 << 20       # bytes of all files together
MOST_PACKET = 12 << 20      # bytes in one GIF, after compression
MOST_PIXELS = 42_000_000    # of all frames of one GIF
MIB = 1 << 20
NO_VIDEO = ("MP4 is experimental and needs an additional library for video, such as PyAV or FFmpeg. "
            "This Python file does not include it. Use puttypng.com or puttypng-video.mjs in a browser.")


class PuttyPNGError(ValueError):
    """The message is written for the user."""


class File(NamedTuple):
    name: str
    data: bytes


def _check(ok, message="The picture is damaged. Use the original file."):
    if not ok:
        raise PuttyPNGError(message)


# ---------------------------------------------------------------- the two functions

def make(files, type="gif", side=256, solid=False, strong=False):
    _check(type != "mp4", NO_VIDEO)         # stub: a video library would encode the clip here
    _check(type in ("gif", "png"), "Use the type gif or png.")
    _check(side in (256, 512), "Use the side 256 or 512.")
    files = _files(files)
    packet = _pack(files, strong)
    picture = _write_gif(packet, side) if type == "gif" else _write_png(packet, side, solid)
    _check(read(picture) == files, "The finished picture did not pass its check.")
    return picture


def read(picture):
    _check(isinstance(picture, (bytes, bytearray, memoryview)), "Give the bytes of the picture, for example Path('picture.gif').read_bytes().")
    picture = bytes(picture)
    if picture[:3] == b"GIF":
        return _unpack(_read_gif(picture))
    if picture[:4] == b"\x89PNG":
        return _unpack(_read_png(picture))
    # stub: a video library would decode the clip here. HEIC and AVIF pictures start in the same way, but they are no videos.
    _check(picture[4:8] != b"ftyp" or picture[8:11] in (b"hei", b"hev", b"mif", b"msf", b"avi"), NO_VIDEO)
    raise PuttyPNGError("This is not a PNG or GIF. A message app or website can change a picture to another format. Use the original file.")


# ---------------------------------------------------------------- packet P28F: names, sizes, method, SHA-256, data

_SPACES = " \t\n\v\f\r\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"
_FORBIDDEN = re.compile(r'[<>:"/\\|?*\x00-\x1f]|\.\Z|^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|\Z)', re.I | re.A)


def _name_ok(name):
    try:
        size = len(name.encode())
    except UnicodeEncodeError:
        return False
    return 0 < size <= 240 and name == name.strip(_SPACES) and not _FORBIDDEN.search(name)


def _files(files):
    """Every accepted input as a list of File."""
    if isinstance(files, str):
        files = [("note.txt", files)]
    elif isinstance(files, (bytes, bytearray, memoryview)):
        files = [("data.bin", files)]
    elif isinstance(files, dict):
        files = files.items()
    out, seen = [], set()
    try:
        for name, data in files:
            out.append(File(name, data.encode() if isinstance(data, str) else bytes(memoryview(data))))
    except (TypeError, ValueError) as e:
        raise PuttyPNGError("Use text, bytes, a dict {name: data} or a list of (name, data).") from e
    _check(1 <= len(out) <= 128, "Use 1 to 128 files.")
    for name, _ in out:
        _check(isinstance(name, str) and _name_ok(name), f"The file name {name!r} is not allowed. Use a plain name without folders.")
        key = unicodedata.normalize("NFC", name).lower()
        _check(key not in seen, f"Two files have the name {name!r}. Use different names.")
        seen.add(key)
    _check(sum(len(f.data) for f in out) <= MOST_INPUT, "Use at most 16 MiB of files.")
    return out


def _pack(files, strong):
    raw = b"".join(f.data for f in files)
    method, body = 0, raw
    if len(raw) > 8:
        packed = zlib.compress(raw, 9)
        if len(packed) < len(body):
            method, body = 1, packed
        # PPMd is slow and cannot help with packed files such as ZIP or JPEG
        if strong and (len(raw) < 65536 or len(packed) < .99*len(raw)):
            packed = _ppmd_encode(raw)
            if len(packed) < len(body):
                method, body = 2, packed
    folder = b"".join(struct.pack(">BI", len(f.name.encode()), len(f.data))+f.name.encode() for f in files)
    head = b"P28F"+bytes([1, method, len(files), 0])+struct.pack(">IHH", len(raw), len(folder), 0)
    return head+hashlib.sha256(head+folder+raw).digest()+folder+body


def _unpack(p):
    _check(len(p) >= 54 and p[:5] == b"P28F\1" and p[7] == 0 and p[5] < 4,
           "This picture uses a compression method of the full PuttyPNG app. Open it at puttypng.com.")
    method, count = p[5], p[6]
    total, a, b = struct.unpack(">IHH", p[8:16])
    folder, params, body = p[48:48+a], p[48+a:48+a+b], p[48+a+b:]
    _check(len(folder) == a and len(params) == b and total <= MOST_INPUT)
    sizes, at = [], 0
    while at < a:
        _check(at+5 <= a and len(sizes) < 128)
        n, size = struct.unpack_from(">BI", folder, at)
        name = folder[at+5:at+5+n]
        at += 5+n
        _check(at <= a)
        try:
            sizes.append((name.decode(), size))
        except UnicodeDecodeError:
            _check(False)
    _check(len(sizes) == count and count and sum(size for _, size in sizes) == total)
    _check(all(_name_ok(name) for name, _ in sizes))
    _check(len({unicodedata.normalize("NFC", name).lower() for name, _ in sizes}) == count)
    width = 0
    if method == 3:     # equal lines, stored column by column
        _check(b == 3)
        method, width = params[0], params[1] << 8 | params[2]
        _check(width > 1 and total % width == 0 and method < 3)
    if method == 0:
        raw = body
    elif method == 1:
        raw = _inflate(body, total)
    else:
        raw = _ppmd_decode(body, total)
    _check(len(raw) == total)
    if width:
        lines = total//width
        raw = b"".join(raw[i::lines] for i in range(lines))
    _check(hashlib.sha256(p[:16]+p[48:48+a+b]+raw).digest() == p[16:48])
    files, at = [], 0
    for name, size in sizes:
        files.append(File(name, raw[at:at+size]))
        at += size
    return files


def _inflate(data, size):
    """zlib data with exactly this many bytes. A longer result stops early."""
    engine = zlib.decompressobj()
    try:
        out = engine.decompress(data, size+1)
    except zlib.error:
        out = b""
    _check(len(out) == size and (engine.eof or not engine.decompress(engine.unconsumed_tail, 1)) and engine.eof)
    return out


# ---------------------------------------------------------------- small helpers

def _xor(a, b):
    """Two equally long byte strings. Python does this fast with one large number."""
    return (int.from_bytes(a, "little") ^ int.from_bytes(b, "little")).to_bytes(len(a), "little")


class _Field:
    """The numbers 0 to 2^m-1 with the multiplication of Reed-Solomon codes."""

    def __init__(self, m, polynomial):
        self.order = order = (1 << m)-1
        self.exp, self.log = exp, log = [0]*(2*order), [0]*(order+1)
        x = 1
        for i in range(order):
            exp[i] = exp[i+order] = x
            log[x] = i
            x <<= 1
            if x > order:
                x ^= polynomial

    def mul(self, a, b):
        return self.exp[self.log[a]+self.log[b]] if a and b else 0

    def generator(self, parity):
        """Coefficients of (x-1)(x-2)(x-4)... below the highest power."""
        g = [1]
        for i in range(parity):
            g = [a ^ b for a, b in zip(g+[0], [0]+[self.mul(v, self.exp[i]) for v in g])]
        return g[1:]

    def correct(self, syndromes, n, gaps):
        """Corrections {place: value} of one word with n symbols. gaps are the known wrong places. None: too much damage."""
        exp, log, order, mul = self.exp, self.log, self.order, self.mul
        parity = len(syndromes)
        if len(gaps) > parity:
            return None
        known = [1]                                         # product of (1 - 2^(n-1-place) x)
        for p in gaps:
            known = [a ^ b for a, b in zip(known+[0], [0]+[mul(v, exp[n-1-p]) for v in known])]
        # Berlekamp and Massey: the shortest polynomial that explains the syndromes. It also finds unknown places.
        now, old, size = known, known, len(gaps)
        for r in range(len(gaps), parity):
            d = 0
            for i, v in enumerate(now[:r+1]):
                d ^= mul(v, syndromes[r-i])
            old = [0]+old
            if d:
                longer = [a ^ b for a, b in zip(now+[0]*(len(old)-len(now)), [mul(v, d) for v in old]+[0]*(len(now)-len(old)))]
                if 2*size <= r+len(gaps):
                    size, back = r+1+len(gaps)-size, exp[order-log[d]]
                    old = [mul(v, back) for v in now]
                now = longer
        while now[-1] == 0:
            now = now[:-1]
        if len(now)-1 != size or 2*(size-len(gaps)) > parity-len(gaps):
            return None
        value = lambda poly, e: _fold(exp[(log[v]+i*e) % order] for i, v in enumerate(poly) if v)
        places = gaps if size == len(gaps) else [p for p in range(n) if not value(now, order-(n-1-p))]
        if len(places) != size:
            return None
        top = [_fold(mul(now[j], syndromes[i-j]) for j in range(min(i, size)+1)) for i in range(parity)]
        slope = [v if i & 1 == 0 else 0 for i, v in enumerate(now[1:])]
        fix = {}
        for p in places:
            e = order-(n-1-p)
            a, b = value(top, e), value(slope, e)
            if not b:
                return None
            fix[p] = exp[(log[a]+n-1-p+order-log[b]) % order] if a else 0
        return fix


def _fold(values):
    out = 0
    for v in values:
        out ^= v
    return out


_FIELDS = {}


def _field(m):
    if m not in _FIELDS:
        _FIELDS[m] = _Field(m, {8: 0x11d, 11: 0x805, 12: 0x1053, 13: 0x201b}[m])
    return _FIELDS[m]


# ---------------------------------------------------------------- GIF: repair data. All words are processed at the same time.
# A word has 255 bytes. Byte i of word w is at i*words+w.

def _times(b):
    field = _field(8)
    return bytes(field.mul(a, b) for a in range(256))


def _protect(body, parity=16):
    data = 255-parity
    words = -(-len(body)//data)
    body = body.ljust(words*data, b"\0")
    tables = [_times(v) for v in _field(8).generator(parity)]
    rest = [bytes(words)]*parity
    for i in range(data):
        top = _xor(body[i*words:(i+1)*words], rest[0])
        rest = [_xor(r, top.translate(t)) for r, t in zip(rest[1:]+[bytes(words)], tables)]
    return body+b"".join(rest)


def _repair(coded, words, parity, missing):
    """Fill the missing ranges (start, end). The check of each frame proves that the other bytes are correct."""
    field, out = _field(8), bytearray(coded)
    syndromes = []
    for j in range(parity):
        table, s = _times(field.exp[j]), bytes(words)
        for i in range(255):
            s = _xor(s.translate(table), coded[i*words:(i+1)*words])
        syndromes.append(s)
    # Between two cuts, all words have the same missing places
    cuts = sorted({0, words, *(p % words for pair in missing for p in pair)})
    for a, b in zip(cuts, cuts[1:]):
        gaps = [i for i in range(255) if any(start <= i*words+a < end for start, end in missing)]
        if not gaps:
            continue
        # The answer is linear. One word for each syndrome gives the factors for all words.
        factors = [field.correct([int(i == j) for i in range(len(gaps))], 255, gaps) for j in range(len(gaps))] if len(gaps) <= parity else []
        _check(factors, "Too many frames are missing or damaged. The repair data cannot replace them. Use the original file.")
        for p in gaps:
            v = bytes(b-a)
            for factor, s in zip(factors, syndromes):
                v = _xor(v, s[a:b].translate(_times(factor[p])))
            out[p*words+a:p*words+b] = _xor(out[p*words+a:p*words+b], v)
    return bytes(out)


def _mix(b):
    """A fixed pattern makes all data look random. The same function removes it."""
    out, mask = array("I", bytes(-(-len(b)//4)*4)), 0xffffffff
    for i in range(len(out)):
        h = (4*i+0x27b)*0x9e3779b1 & mask
        h = (h ^ h >> 15)*0x85ebca77 & mask
        h = (h ^ h >> 13)*0xc2b2ae3d & mask
        out[i] = h ^ h >> 16
    if sys.byteorder == "big":
        out.byteswap()
    return _xor(b, out.tobytes()[:len(b)])


# ---------------------------------------------------------------- GIF: write
# Each pixel has one of two colors in 128 almost equal shades. The color is the drawing. The shade is 7 bits of data.

def _write_gif(packet, side):
    _check(len(packet) <= MOST_PACKET, f"The files need {math.ceil(len(packet)/MIB*10)/10:.1f} MiB after compression. One GIF holds at most 12 MiB. Use fewer files.")
    digest = hashlib.sha256(packet).digest()
    wire = _mix(_protect(b"S27B"+struct.pack("<I", len(packet))+digest+packet))
    room = (side*side-2)*7//8-32
    frames = max(16, -(-len(wire)//room))
    turns = max(1, int(frames/38+.5))
    delay = max(6, min(16, int(270*turns/frames+.5)))
    out = [b"GIF89a", struct.pack("<HH", side, side), bytes([0xf0, 0, 0, 8, 16, 32, 255, 255, 255]), b"\x21\xff\x0bNETSCAPE2.0\x03\x01\0\0\0"]
    for f in range(frames):
        start, end = len(wire)*f//frames, len(wire)*(f+1)//frames
        part = wire[start:end]
        mark = struct.pack("<2sBBHHIII4sI", b"S7", 1, 16, f, frames, len(wire)//255, 8*start, 8*(end-start), digest[:4], zlib.crc32(part))
        phase = f*turns % frames/frames
        pixels = _pixels(_cube(side, phase), mark+struct.pack("<I", zlib.crc32(mark))+part)
        colors = b"".join(bytes((r+(i >> 1 & 1)+(i >> 3 & 2), g+(i >> 2 & 1)+(i >> 4 & 2), b+(i & 1)+(i >> 2 & 2)+(i >> 4 & 4)))
                          for r, g, b in _cube_colors(phase) for i in range(128))
        # Full frames look random. Then the shortest codes are the best ones.
        widths = (9,) if len(part) > .6*room else (9, 10, 11, 12)
        code = min((_lzw(pixels, w) for w in widths), key=len)
        out += [b"\x21\xf9\4\4", struct.pack("<H", delay), b"\0\0\x2c\0\0\0\0", struct.pack("<HH", side, side), b"\x87", colors, b"\x08"]
        out += [bytes([len(code[i:i+255])])+code[i:i+255] for i in range(0, len(code), 255)]
        out.append(b"\0")
    return b"".join(out)+b"\x3b"


def _pixels(drawing, data):
    """The color numbers of one frame: 128 x color + shade."""
    stop = len(drawing)-2
    eighths = -(-stop//8)
    data = data.ljust(7*eighths, b"\0")
    wide = bytearray(8*eighths)
    for i in range(7):
        wide[i::8] = data[i::7]
    x = int.from_bytes(wide, "little")
    for bits, low in _lanes(8*eighths)[::-1]:           # 56 bits become 2 x 28, 4 x 14 and 8 x 7 bits
        x = x & low | (x & low << bits) << bits//7
    shades = x.to_bytes(8*eighths, "little")[:stop]
    pixels = bytearray(_xor(shades, bytes(drawing[:stop]).translate(bytes([0, 128])+bytes(254)))+b"\0\0")
    # The reader must see the last shade of each color. The last two pixels have no data.
    for color in (0, 1):
        if 128*color+127 not in pixels:
            pixels[stop+color] = 128*color+127
    return bytes(pixels)


def _lanes(size, cache={}):
    """Masks for the conversion between 8 bytes with 7 bits and 7 full bytes, for many bytes at the same time."""
    if size not in cache:
        repeat = lambda v, width: int.from_bytes(v.to_bytes(width, "little")*(size//width), "little")
        cache[size] = [(7, repeat(0x7f, 2)), (14, repeat(0x3fff, 4)), (28, repeat(0xfffffff, 8))]
    return cache[size]


def _lzw(pixels, widest):
    """GIF compression. The dictionary starts again before a code needs more than 'widest' bits."""
    most = 4096 if widest == 12 else (1 << widest)-1
    out, acc, n, size, table, following, now = bytearray(), 256, 9, 9, {}, 258, pixels[0]
    for c in memoryview(pixels)[1:]:
        key = now << 8 | c
        if key in table:
            now = table[key]
            continue
        acc |= now << n
        n += size
        now = c
        if following < most:
            table[key] = following
            if following == 1 << size and size < 12:
                size += 1
            following += 1
        else:
            acc |= 256 << n
            n += size
            table = {}
            following, size = 258, 9
        if n > 4000:
            k = n >> 3
            out += (acc & (1 << 8*k)-1).to_bytes(k, "little")
            acc >>= 8*k
            n -= 8*k
    acc |= now << n
    n += size
    if following == 1 << size and size < 12:
        size += 1
    acc |= 257 << n
    n += size
    return bytes(out)+acc.to_bytes((n+7)//8, "little")


def _cube_colors(phase):
    a = 2*math.pi*phase
    return (4, 8, 24), (44+int(20*(1+math.sin(a))+.5)*4, 180+int(9*(1+math.cos(a))+.5)*4, 248)


def _cube(side, phase=0.):
    """The turning cube: 1 for a bright pixel. You can draw something else here. The reader does not need the drawing."""
    scale, out, a = side/256, bytearray(side*side), 2*math.pi*phase

    def line(x, y, X, Y, width):
        x, y, X, Y = x*scale, y*scale, X*scale, Y*scale
        dx, dy, r = X-x, Y-y, max(.52, width*scale/2)
        length = dx*dx+dy*dy or 1
        columns = range(max(0, math.floor(min(x, X)-r)), min(side, math.ceil(max(x, X)+r)))
        for j in range(max(0, math.floor(min(y, Y)-r)), min(side, math.ceil(max(y, Y)+r))):
            v = j+.5-y
            for i in columns:
                u = i+.5-x
                q = max(0, min(1, (u*dx+v*dy)/length))
                if (u-q*dx)**2+(v-q*dy)**2 <= r*r:
                    out[j*side+i] = 1

    az, el, roll = .68+a, .46+.19*math.cos(a-.5), .09*math.sin(a)
    ca, sa, ce, se, cr, sr = math.cos(az), math.sin(az), math.cos(el), math.sin(el), math.cos(roll), math.sin(roll)
    view, corners = (ce*ca, ce*sa, se), []
    for i in range(8):
        x, y, z = p = [1 if i >> b & 1 else -1 for b in range(3)]
        depth = view[0]*x+view[1]*y+view[2]*z
        h, k, b = -sa*x+ca*y, se*(ca*x+sa*y)-ce*z, 66*11/(11-depth)
        corners.append((128+b*(h*cr-k*sr), 128+b*(h*sr+k*cr), depth, [v*w*11 > 1 for v, w in zip(p, view)]))
    for i in range(8):
        for j in range(3):
            if i >> j & 1:
                continue
            (x, y, _, lit), (X, Y, _, _) = corners[i], corners[i | 1 << j]
            dx, dy, front = X-x, Y-y, sum(v for b, v in enumerate(lit) if b != j)
            cuts = 1 if front else max(1, int(math.hypot(dx, dy)/8+.5))         # a rear edge is dashed
            for k in range(cuts):
                p, q = k/cuts, (k+(1 if front else .4))/cuts
                line(x+p*dx, y+p*dy, x+q*dx, y+q*dy, (1, 1.5, 1.95)[front])
    for x, y, depth, lit in corners:
        if any(lit):
            line(x, y, x, y, 2*(2.1+.28*depth))
    return out


# ---------------------------------------------------------------- GIF: read

def _read_gif(b):
    _check(len(b) <= 32*MIB, "The GIF is larger than 32 MiB.")
    facts, found = None, {}
    for side, pixels, colors in _frames(b):
        data = _shades(pixels, colors)
        mark = data[:32]
        if mark[:3] != b"S7\1" or struct.unpack("<I", mark[28:])[0] != zlib.crc32(mark[:28]):
            continue
        parity, frame, frames, words, start, bits, clip, crc = struct.unpack("<BHHIII4sI", mark[3:28])
        part = data[32:32+bits//8]
        if start & 7 or bits & 7 or not words or words*(255-parity) > MOST_PACKET+4096 or start+bits > words*2040 or frame >= frames or zlib.crc32(part) != crc:
            continue
        now = side, parity, frames, words, clip
        _check(facts in (None, now), "This file contains two different archives. Use one original file.")
        facts = now
        found[start//8] = part
    _check(facts, "No PuttyPNG data in this GIF. If an app or website changed the picture, use the original file.")
    _, parity, _, words, _ = facts
    coded, at, missing = bytearray(words*255), 0, []
    for start in sorted(found):
        if start > at:
            missing.append((at, start))
        coded[start:start+len(found[start])] = found[start]
        at = max(at, start+len(found[start]))
    if at < len(coded):
        missing.append((at, len(coded)))
    body = _mix(bytes(coded))
    if missing:
        for start, end in missing:
            body = body[:start]+bytes(end-start)+body[end:]
        body = _repair(body, words, parity, missing)
    size, = struct.unpack("<I", body[4:8])
    packet = body[40:40+size]
    _check(body[:4] == b"S27B" and hashlib.sha256(packet).digest() == body[8:40], "The GIF is damaged. Use the original file.")
    return packet


_NEXT_FRAME = re.compile(rb"\x21\xf9\x04.{4}\x00\x2c", re.S)


def _frames(b):
    """Every complete frame as (side, color numbers, RGB table). After damage, look for the start of the next frame."""
    _check(len(b) > 13 and b[:4] == b"GIF8", "This is not a complete GIF.")
    width, height, flags = struct.unpack("<HHB", b[6:11])
    at, common, area, clear = 13, b"", 0, False
    if flags & 128:
        at += 3 << (flags & 7)+1
        common = b[13:at]
    while at < len(b) and b[at] != 0x3b:
        start, kind = at, b[at]
        try:
            if kind == 0x21:
                label, first = b[at+1], b[at+3]
                at, _ = _blocks(b, at+2)
                if label == 0xf9:
                    clear = bool(first & 1)
                continue
            if kind == 0x2c:
                w, h, flags = struct.unpack("<HHB", b[at+5:at+10])
                at, colors = at+10, common
                if flags & 128:
                    size = 3 << (flags & 7)+1
                    colors = b[at:at+size]
                    at += size
                bits = b[at]
                at, code = _blocks(b, at+1)
                area += w*h
                _check(area <= MOST_PIXELS, "This GIF has too many frames.")
                skip, clear = clear, False
                if (w, h) != (width, height) or w != h or w not in (256, 512) or skip or flags & 64:
                    continue
                pixels = _unlzw(code, bits, w*h) if 2 <= bits <= 8 else None
                if pixels and max(pixels) < len(colors)//3:
                    yield w, pixels, colors
                if pixels:
                    continue
        except (IndexError, struct.error):
            pass
        found = _NEXT_FRAME.search(b, start+1)
        if not found:
            return
        at, clear = found.start(), False


def _blocks(b, at):
    parts = []
    while b[at]:
        parts.append(b[at+1:at+1+b[at]])
        at += 1+b[at]
        if at >= len(b):            # the file is cut off
            break
    return at+1, b"".join(parts)


def _unlzw(code, bits, want):
    clear = 1 << bits
    base = [bytes([i]) for i in range(clear)]+[b"", b""]
    out, acc, n, at, size, table, old, got = [], 0, 0, 0, bits+1, list(base), None, 0
    while got < want:
        if n < size:
            if at >= len(code):
                return None
            more = code[at:at+64]
            acc |= int.from_bytes(more, "little") << n
            n += 8*len(more)
            at += 64
            if n < size:
                return None
        value = acc & (1 << size)-1
        acc >>= size
        n -= size
        if value == clear:
            size, table, old = bits+1, list(base), None
            continue
        if value < len(table) and value != clear+1:
            now = table[value]
        elif old is not None and value == len(table):
            now = old+old[:1]
        else:
            return None
        if old is not None and len(table) < 4096:
            table.append(old+now[:1])
            if len(table) == 1 << size and size < 12:
                size += 1
        out.append(now)
        got += len(now)
        old = now
    return b"".join(out) if got == want else None


def _shades(pixels, colors):
    """The bits in the shades of one frame. Colors with equal high bits belong together. The low bits are the shade number."""
    top, family, shade = {}, [0]*256, bytearray(256)
    for i in set(pixels):
        r, g, b = colors[3*i:3*i+3]
        family[i] = r >> 2 << 11 | g >> 2 << 5 | b >> 3
        shade[i] = b & 1 | (r & 1) << 1 | (g & 1) << 2 | (b >> 1 & 1) << 3 | (r >> 1 & 1) << 4 | (g >> 1 & 1) << 5 | (b >> 2 & 1) << 6
        top[family[i]] = max(top.get(family[i], 0), shade[i]+1)
    if set(top.values()) == {128}:                          # exactly 7 bits in each pixel
        x = int.from_bytes(pixels.translate(shade), "little")
        for bits, low in _lanes(len(pixels)):
            x = x & low | x >> bits//7 & low << bits
        out = bytearray(x.to_bytes(len(pixels), "little"))
        del out[7::8]
        return bytes(out)
    # Other pictures of the site: a block of pixels is one number with mixed bases, at most 2^52
    count = [top.get(f, 1) for f in family]
    out, acc, n, i = bytearray(), 0, 0, 0
    while i < len(pixels):
        base, value = 1, 0
        while i < len(pixels) and base*count[pixels[i]] <= 1 << 52:
            value += shade[pixels[i]]*base
            base *= count[pixels[i]]
            i += 1
        bits = base.bit_length()-1
        acc |= (value & (1 << bits)-1) << n
        n += bits
        if n > 4000:
            k = n >> 3
            out += (acc & (1 << 8*k)-1).to_bytes(k, "little")
            acc >>= 8*k
            n -= 8*k
    return bytes(out)+acc.to_bytes((n+7)//8, "little")


# ---------------------------------------------------------------- PNG: write and read 16-bit RGBA pictures

def _write_png(packet, side, solid):
    side = next((s for s in (side, 512) if len(packet) <= _room(s, 45 if solid else 50, 16)), None)
    _check(side, "The data is too large for one PNG. Use the type gif.")
    samples = (_write_solid if solid else _write_card)(packet, side)
    if sys.byteorder == "little":
        samples.byteswap()
    data, row = samples.tobytes(), 8*side
    raw = b"".join(b"\0"+data[i:i+row] for i in range(0, len(data), row))
    chunk = lambda tag, d: struct.pack(">I", len(d))+tag+d+struct.pack(">I", zlib.crc32(tag+d))
    return b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR", struct.pack(">IIBBBBB", side, side, 16, 6, 0, 0, 0))+chunk(b"IDAT", zlib.compress(raw, 6))+chunk(b"IEND", b"")


def _read_png(b):
    _check(len(b) <= 16*MIB and b[:8] == b"\x89PNG\r\n\x1a\n" and len(b) > 45, "This is not a complete PNG of at most 16 MiB.")
    _check(b[24] == 16, "This is not a Mark 2 PNG. A Mark 1 PuttyPNG opens at puttypng.com. If an app changed the picture, use the original file.")
    at, parts, side = 8, [], 0
    while True:
        _check(at+12 <= len(b), "The PNG is cut off. Use the original file.")
        size, = struct.unpack(">I", b[at:at+4])
        tag, data = b[at+4:at+8], b[at+8:at+8+size]
        _check(at+12+size <= len(b) and struct.pack(">I", zlib.crc32(tag+data)) == b[at+8+size:at+12+size], "The PNG is damaged. Use the original file.")
        at += 12+size
        if tag == b"IHDR":
            side, height, *kind = struct.unpack(">IIBBBBB", data)
            _check(side == height and side in (256, 512) and kind == [16, 6, 0, 0, 0], "This is not a Mark 2 PNG. It needs 256 or 512 pixels on each side, 16-bit RGBA.")
        elif tag == b"IDAT":
            parts.append(data)
        elif tag == b"IEND":
            break
    _check(side)
    row = 8*side
    raw = _inflate(b"".join(parts), side*(row+1))
    lines, above = [], bytes(row)
    for y in range(side):
        kind, line = raw[y*(row+1)], bytearray(raw[y*(row+1)+1:(y+1)*(row+1)])
        _check(kind < 5)
        if kind == 1:
            for i in range(8, row):
                line[i] = line[i]+line[i-8] & 255
        elif kind == 2:
            line = bytearray((v+w) & 255 for v, w in zip(line, above))
        elif kind == 3:
            for i in range(row):
                line[i] = line[i]+((line[i-8] if i > 7 else 0)+above[i] >> 1) & 255
        elif kind == 4:
            for i in range(row):
                a, b_, c = (line[i-8], above[i], above[i-8]) if i > 7 else (0, above[i], 0)
                p, q, r = abs(b_-c), abs(a-c), abs(a+b_-2*c)
                line[i] = line[i]+(a if p <= q and p <= r else b_ if q <= r else c) & 255
        lines.append(line)
        above = line
    samples = array("H", b"".join(lines))
    if sys.byteorder == "little":
        samples.byteswap()
    n = side*side
    labels = [samples[4*p:4*p+68] for p in (0, n//2, n-17)]
    solid = any(list(s[:3])+[s[4]] == [257*v for v in b"P36C"] for s in labels)
    return (_read_solid if solid else _read_card)(samples, labels, side)


# Both PNG layouts: 128 pixels hold three copies of a 48-byte label. The other pixels hold one number each, the "rank".
# The packet fills the ranks from the start. The last pixels hold repair data. The pixels between them only show the drawing.

def _room(side, bits, parity):
    """Bytes in one PNG."""
    words = side*side//2048
    return ((side*side-128)//words-parity)*words*bits//8


def _place(i, n):
    """Pixel number of rank i."""
    p = i+64
    return p if p < n//2 else p+32


def _label(name, bits, side, packet, parity=16):
    head = name+bytes([1, bits, parity, 0])+struct.pack(">HHI", side, 0, len(packet))
    return head+hashlib.sha256(head+packet).digest()


def _label_samples(label):
    """48 bytes in 16 opaque pixels, and one pixel with a fixed color."""
    out = array("H")
    for i in range(0, 48, 3):
        out.extend([257*label[i], 257*label[i+1], 257*label[i+2], 65535])
    out.extend([2651, 21693, 61108, 65535])
    return out


def _facts(label, side, sizes):
    """Bits in a rank, repair symbols and packet length, from a label that was found two times."""
    bits, parity, rows, width, zero, length = struct.unpack(">BBBHHI", label[5:16])
    _check(label[4] == 1 and bits in sizes and parity in (16, 32) and not rows and width == side and not zero and 0 < length <= _room(side, bits, parity))
    used = -(-8*length//bits)
    return bits, parity, length, used, side*side-128-side*side//2048*parity


def _to_ranks(data, bits):
    """Cut the bytes into numbers with this many bits, highest bit first."""
    n = 8//math.gcd(8, bits)
    size, mask, out = n*bits//8, (1 << bits)-1, []
    shifts = [bits*i for i in range(n)][::-1]
    count = -(-8*len(data)//bits)
    data = data.ljust(-(-len(data)//size)*size, b"\0")
    for i in range(0, len(data), size):
        v = int.from_bytes(data[i:i+size], "big")
        out += [v >> s & mask for s in shifts]
    return out[:count]


def _to_bytes(ranks, bits, length):
    n = 8//math.gcd(8, bits)
    size, out = n*bits//8, []
    ranks = ranks+[0]*(-len(ranks) % n)
    for i in range(0, len(ranks), n):
        v = 0
        for r in ranks[i:i+n]:
            v = v << bits | r
        out.append(v.to_bytes(size, "big"))
    return b"".join(out)[:length]


class _Code:
    """Repair data for the ranks of one PNG. Each word has one rank from every row. A rank is cut into four lanes of 11 to 13 bits,
    lowest bits first. Each lane is a Reed-Solomon code with the roots 1, 2, 4 and so on."""

    def __init__(self, side, bits, parity, used):
        self.words = side*side//2048
        self.rows = max(1, -(-used//self.words))
        self.total = (side*side-128)//self.words
        self.side, self.parity = side, parity
        self.lanes, low = [], 0
        for i in range(4):
            width = bits//4+(i < bits % 4)
            self.lanes.append((low, (1 << width)-1, _field(width), self._table(width)))
            low += width

    def _table(self, width, cache={}):
        """What one symbol adds to all repair symbols, as one large number."""
        key = width, self.parity
        if key not in cache:
            unit = 0
            for v in _field(width).generator(self.parity):
                unit = unit << 16 | v
            table, field = [0], _field(width)
            for bit in range(width):
                step = 0
                for j in range(self.parity):
                    step |= field.mul(unit >> 16*j & 65535, 1 << bit) << 16*j
                table += [v ^ step for v in table]
            cache[key] = table
        return cache[key]

    def _turn(self, row, back=False):
        """Each row starts at another word, so a damaged area touches all words equally."""
        shift = (47 if self.side == 512 else 7)*(row*self.words//self.side) % self.words
        return -shift % self.words if back else shift

    def _columns(self, ranks):
        """The data ranks of each word."""
        c, rows = self.words, []
        ranks = ranks+[0]*(self.rows*c-len(ranks))
        for row in range(self.rows):
            line, k = ranks[row*c:row*c+c], self._turn(row, True)
            rows.append(line[k:]+line[:k])
        return list(zip(*rows))

    def _rest(self, column, lane):
        low, mask, _, table = lane
        top, keep, rest = 16*(self.parity-1), (1 << 16*(self.parity-1))-1, 0
        for v in column:
            rest = (rest & keep) << 16 ^ table[rest >> top ^ v >> low & mask]
        return rest

    def protect(self, ranks):
        """The repair ranks, row by row."""
        c, r = self.words, self.parity
        out = [0]*(r*c)
        for word, column in enumerate(self._columns(ranks)):
            rests = [(lane[0], self._rest(column, lane)) for lane in self.lanes]
            for j in range(r):
                row = self.total-r+j
                out[j*c+(word-self._turn(row)) % c] = sum((rest >> 16*(r-1-j) & 65535) << low for low, rest in rests)
        return out

    def restore(self, ranks, repair, lost):
        """The correct data ranks. lost: numbers of the ranks that are not readable. The numbers of the repair ranks follow after the data rows."""
        c, r, n = self.words, self.parity, self.rows+self.parity
        out = ranks+[0]*(self.rows*c-len(ranks))
        place = lambda word, i: i*c+(word-self._turn(i if i < self.rows else i-n+self.total)) % c
        lost = set(lost)
        for word, column in enumerate(self._columns(ranks)):
            tail = [repair[place(word, self.rows+j)-self.rows*c] for j in range(r)]
            gaps = [i for i in range(n) if place(word, i) in lost] if lost else []
            for lane in self.lanes:
                low, mask, field, _ = lane
                rest = self._rest(column, lane)
                rests = [rest >> 16*(r-1-j) & 65535 ^ v >> low & mask for j, v in enumerate(tail)]
                if not any(rests):
                    continue
                syndromes = [_fold(field.exp[(field.log[v]+(r-1-i)*j) % field.order] for i, v in enumerate(rests) if v) for j in range(r)]
                fix = field.correct(syndromes, n, gaps)
                _check(fix is not None, "Too many pixels are damaged. Use the original file.")
                for i, v in fix.items():
                    if i < self.rows:
                        out[place(word, i)] ^= v << low
        return out


# The solid layout "P36C": the low 15 bits of red, green and blue hold a rank of 45 bits. The high bit belongs to the drawing.

def _write_solid(packet, side):
    n, bits, half = side*side, 45, 32768
    ranks = _to_ranks(packet, bits)
    code = _Code(side, bits, 16, len(ranks))
    drawing = _cube(side)
    paint = [[257*v for v in rgb]+[65535] for rgb in _cube_colors(0)]
    out = array("H")
    for color in drawing:
        out.extend(paint[color])
    tail = n-128-16*code.words
    for i, v in [*enumerate(ranks), *enumerate(code.protect(ranks), tail)]:
        p = _place(i, n)
        high = half if drawing[p] else 0
        out[4*p] = v >> 30
        out[4*p+1] = v >> 15 & 32767 | high
        out[4*p+2] = v & 32767 | high
    label = _label_samples(_label(b"P36C", bits, side, packet))
    for p in (0, n//2, n-17):
        out[4*p:4*p+68] = label
    return out


def _read_solid(samples, labels, side):
    n = side*side
    read = [bytes(v >> 8 for i, v in enumerate(s[:64]) if i % 4 < 3) for s in labels]
    good = [b for b, s in zip(read, labels) if b[:4] == b"P36C" and _label_samples(b) == s]
    label = next((b for b in good if good.count(b) > 1), None)
    _check(label and set(samples[3::4]) == {65535}, "The solid PNG was changed. Use the original file.")
    bits, parity, length, used, tail = _facts(label, side, (45,))

    def rank(i):
        p = 4*_place(i, n)
        return (samples[p] & 32767) << 30 | (samples[p+1] & 32767) << 15 | samples[p+2] & 32767

    code = _Code(side, bits, parity, used)
    ranks = code.restore([rank(i) for i in range(used)], [rank(i) for i in range(tail, n-128)], ())
    return _checked(_to_bytes(ranks[:used], bits, length), label)


def _checked(packet, label):
    _check(hashlib.sha256(label[:16]+packet).digest() == label[16:], "The PNG is damaged. Use the original file.")
    return packet


# The normal layout "P30C": a rank below 2^51 selects an opacity and three colors from a fixed list. The list has only colors
# that stay different when a message app converts the picture, once or twice. The conversion uses 32-bit floating point numbers,
# so this part must round exactly like the app. The format page explains each step.

def _single(values):
    """Round to 32-bit floating point numbers."""
    return array("f", values)


def _half(values):
    """Round to 16-bit floating point numbers."""
    return struct.unpack(f"<{len(values)}e", struct.pack(f"<{len(values)}e", *values))


def _power(values, y):
    """The fast power function of the conversion, for values from 0 to 1. Its small errors matter."""
    c = _single([124.225514990, 1.498030302, 1.725879990, 0.3520887068, 121.274057500, 1.490129070, 27.728023300, 4.84252568])
    n = len(values)
    bits = struct.unpack(f"<{n}I", struct.pack(f"<{n}f", *values))
    e = _single(v/8388608 for v in _single(bits))
    m = struct.unpack(f"<{n}f", struct.pack(f"<{n}I", *(b & 0x7fffff | 0x3f000000 for b in bits)))
    log = _single(v-w for v, w in zip(_single(v-c[0] for v in e), _single(c[1]*v for v in m)))
    log = _single(v-w for v, w in zip(log, _single(c[2]/v for v in _single(c[3]+v for v in m))))
    x = _single(v*y for v in log)
    f = _single(v-math.floor(v) for v in x)
    a = _single(v-w for v, w in zip(_single(v+c[4] for v in x), _single(c[5]*v for v in f)))
    a = _single(v+w for v, w in zip(a, _single(c[6]/v for v in _single(c[7]-v for v in f))))
    out = struct.unpack(f"<{n}f", struct.pack(f"<{n}I", *(int(v) for v in _single(8388608*v for v in a))))
    return [v if v in (0, 1) else w for v, w in zip(values, out)]


def _curve(values, g, a, b, c, d, e, f):
    straight = _single(v+f for v in _single(c*v for v in values))
    bent = _single(v+e for v in _power([max(0., v) for v in _single(v+b for v in _single(a*v for v in values))], g))
    return [v if x < d else w for x, v, w in zip(values, straight, bent)]


# How many colors each opacity has: 2,354 numbers of two bytes, all low bytes first. The format page tells how to calculate them.
_COUNTS = """
c-rliSx}Q%8iwr_Y(=ZJ)e!+j5zuzjW>Iz;L_`p9p%E8a6qJ1rk;Om=fh2?wNJ1h60wg970?1~7kg$av0z}z5gf)N=Rz(4ot?l2Lsk!oMF1mVVeCyO-
b?RLF=RM#1J>TT!!u+&!=GBx`Dw&Xs4h{{7`g&jXyyz6RceXaPH8(WW)bhDp4u@S<R8)|cmz$lFMa!V3r4k8ABz!_V8Xbp5L?NQXABO~ofP=uk0lwaD?k@N5yWYKb=a$3m
s}7fKuUTEXWNCWA)Wq08U&la4PhayV%~J|LsvcE6p?u`9veKag3J3Q7uxH;cIk}y(vOBhXT3_4zePeZX<<0L)uNP-
t&reET&5TKg1_njq{@$Lh9)VEM+f`G~ZxK}2R`P2&<rPJ2-t&@@va<X<GOLJL!pq9dWo9!O&zN*-L3niz^GRkhEjfiiB&6a=si~xR5-
|angp0<+^5bw=BnFR;iHix3M8V*&h)6^@6!s`AJTw9Z340U@2E)7{5ul(Da4;w^*xw^4I4~g4*AE=%>+2uj>gVYS_Ve-fa`o`?a(DOjb@O#|cXPYv?CI_4;^E`z<Ll?@?d
<R66%^nX6zK2e0|Gtr2@LcP^aA+@hJpe@gFQk+Lc$>75#iA2$Vf;SGzuC4MM9zQCp3I)Gy=E*C^*2w*U!bn{h`}kmpk{IZr!lEb^Y@7t2TBvR+g8{tt^a9OfUR=(bCMw#M
so>P+vzw`<&KUO+AC3w6(Q0HMCBh)6&p6tM{{(uCAuOj-IiumL5<614Coe^ZFLL_PQ5MEX)lJO)p(EvASk)>9V<v%@s=vtIIalHdc0aSL|%<uKi+v%l@|GFZPa(*Fvoy*g
O4t-~FMpyNk1{tGk=0x0jcn4`2u!1Oh?8j~<6XLLrdIsEBAN3W<zGqcCweLL!ljC6Us|=^3<i2Az?U^(?ozpoGIN=W?srb#<-
HO>G^57hOHw{h|ShWOQn5LMoko^JeA4$F;T1k6SmlZQs2)x@Wxi<Mto+?w0$0m)us_?_^|le7AL*?E2QtEi&JH+E`y-TU}mRSzcaRd^fkSxHva6D+MAwB^j4YjY-
BvNBhNtqW;0&{@(7so|m1%PJytap+!*NRn*+n*ut-AtmoC%R95n;E4dZCrt)%5Ik%EmTV7pN$FFawZmwx*YvMPybqG6JTVG^LI)rWAy+eHieIjx1(8#D*@@i;!Vsv^|GCM
OlIWsjiJFzhLZsEiH(%X0MmOrelzTeoo_I_oH+=6Ir<J)c9w{PDn^Zj1H%)Y(5emt;WQDOg)!wQOrkEtoEsj90V|GS3f8BGmsZM}2ahWbXvh7WBonp&D$T3cVSwYh%H{Ki
eYTla7Lde_Or{(+0Do0o@Mke?SQ;8ECPP}pNA6cz(RqGEA4ERIM@c|yocq0y-{IwOx&RLJ3!Rn%A3@*A34g)h6sLz3}@>5+{&@!b6M#DrKpFf!cN)7L8$2-
=!DS{fRvxfSIVoU-B~7K@peU(8}Mp3<pQA~l(uModh^#AC1+910%|fklQxAdpa?L%`nt0p6YuJzVd*I^T1?<8=4-9ec+M*DhPzSeRK|{8`^j-^j>7U-
yjmS&h>t)K96Zs2)){d`MAo?>-gz{kwL{?b-3oZkcV{WMntrZ*E!pxbar<VSRn&?dyf{IqBTY!lGnsa(GHSARg|2+223cF8r;dv!$)AMOe>k;`17-`P`c7s%IQ-
A%|O5T#)mOnU&4TWHF*1rzK~k(KAw$Dd{*;EG~&iz~XT@3_cNu#pcCf<B=E)0TF|K6qAUKM#A9mXaq6}frLjz!jXvBNOZVQItm(tjzc0)a8wKe1$^UUP|>kyBpM!rLd8a7
;FvgUA__~uVhQMk1UxQ26Q4j#1^|OgBa_ldNh!%GNt9GFB{MUNlts%)qcBplva)H6?EE|`lU0;gP*9McQ&3u7%q}i0;&ORq?8@q4T3cRe9<wk%mzAGQO`}m#NI2pX5-
t%LkA=aaAdz5ykf*ngw~O;b*W15108jvUaNgR?{DPi|F3{}fPikwPK7Cw6{l^pP$CZ>-<du#pDIZokAiqypO-*T!{K3D;A5~QPL3HMzlJX(tW9q8vYRbno)l^iDT-
Q2zN?S)$<NUePI_C@wH1!Nk^o`8SEYBO6KQO#vW_iiN_PW*8n^&(p+;ntsv~#-
UeE)%qvz@bxw>v;8kf)!I9~kT#6cPdn3yla5g+{`Vu~CRv3>ujbPmIGS6G%@|D3r`BDxJY#(sD|Q*Z{bBRlFL0Q+-
prp#4Q>Z?~v#P$H3zNhEVquNRkQKa7p+8mW3Sys@_W@%`K7*~Qg&uNM}jQ!|sZlQXX-
Cnv_nr^ZGG21bX5Mn%8%^o#nsUv>kly<H&aXcIOy^6RT>>g#HOzf^H}<($%z(&F+$cENKN{aFr+mHR9w`ziftI)lofQOIO6iI|d{N+FVxk_h-Xd_0i!I8+=Og+*boa10@k
2y8yr8>nwWGJ!zE5z<L1Y3Y>I3@VkLMtRE2VbZc$xdqJp?A)T~WzS2vY<^v7C7)Nh$Sba@YizD<X=!Y4ZEf!qbc%brdwRM=BZH!WA@Ruk^egGq)cow++vT@QOP|(1eJd;T
-Spbd?|1Cnt#I(r{$s~fkDfev;>;O6t+V<%78lN2*xFj#I^4K<$Hnni7Y|Q=&j4^hNHF|yG!hXX3&cD<gF()uJ<WXzq%6O*ycD2XCGZM$^_^Ya;<<^DK0ynY!^&q+$%$Be
Bm^Ab;p}988R*k9r&U!H<>hwEY;LT-mM#v9`-Lq+KEJB4n3)Om6N!jR%tIn#kkN?9Sf3a~3><|7UWb6jB_xrPk|?CKECw|%zr2uFomZGo18@WZdAr(KnVINnYN)Fy9Z-
`$DpFQgR?z|?W@u(~#p0@iqqDQOpN}sj9EL!~ktlQ;o5yeO?32zdjl5Z1ekYxs93L3!>3%5?*4OdMOWAZ*b~=rmOv1;buy7(aDH)fNN(ZKXQAr)IxVf=i+%qVCHNX5xc5U
Y&)e~A4whk^H0l`Q@293q8<g^Wr47OF|B%?q94i?%fa$Dwyh4uMaSSZ-Z&Pwm7{H|{gE=-
S){?;XIZL6(mtSGHvbIWRSpFoxVf>Qjdull!?6#o&4&#CxARQ`4P*EjL`_KIKh@Ks+Tz*h?VDN^|F!NC6|{Qk+l|H)yj@MjK?|HP=m7xf2tNAey
"""


class _Colors:
    """The list of colors. It is made once, when the first PNG needs it, and only for the opacities that the picture uses."""

    def __init__(self):
        one = lambda v: _single([v])[0]
        g, a, b, c, d, e, f = srgb = _single([2.4, 1/1.055, 0.055/1.055, 1/12.92, 0.04045, 0, 0])
        k = one(_power([a], -g)[0])
        back = [one(1/g), k, one(-k*e), one(1/c), one(one(c*d)+f), one(-b/a), one(-f/c)]
        back[5] = one(1-_power([one(one(k*_curve([1.], *srgb)[0])+back[2])], back[0])[0])
        unit = one(1/65535)
        # The color of each 16-bit code after sRGB -> linear -> sRGB
        self.color = _curve(_curve(list(_single(x*unit for x in range(65536))), *srgb), *back)
        self.exact = [65535*v for v in self.color]
        self.limits = [(v+w)/2 for v, w in zip(self.exact, self.exact[1:])]
        codes = range(65535, 0, -1)
        self.scale = dict(zip(codes, _single(x*unit for x in codes)))
        opacity = _half(list(self.scale.values()))
        self.inverse = {x: v for x, v, w in zip(codes, _single(1/v if v else 0 for v in opacity), self._codes(opacity)) if x == w}
        # The number of colors for each opacity gives the first rank of each opacity
        packed = zlib.decompress(base64.b85decode("".join(_COUNTS.split())))
        counts = [v | w << 8 for v, w in zip(packed, packed[2354:])]
        self.opacities, self.starts, self.sizes, sizes, total = [], [], [], {}, 0
        for x in self.inverse:
            size = sizes.setdefault(self._key(x), counts[min(len(sizes), 2353)])
            self.opacities.append(x)
            self.starts.append(total)
            self.sizes.append(size)
            total += size**3
            if total >= 1 << 51:
                break
        self.level = {x: i for i, x in enumerate(self.opacities)}
        self.rows = {}

    @staticmethod
    def _codes(values):
        return [int(v+.5) for v in _single([65535*v for v in _single(values)])]

    @staticmethod
    def _key(opacity):
        """Opacities with the same odd factor have the same colors. Very low opacities are an exception."""
        return opacity//(opacity & -opacity) if opacity >= 512 else 65536+opacity

    def convert(self, codes, opacity):
        """What a message app makes from these color codes."""
        scale, inverse, color = self.scale[opacity], self.inverse[opacity], self.color
        return self._codes([v*inverse for v in _half(_single([color[x]*scale for x in codes]))])

    def row(self, opacity, passes=0):
        """The colors for one opacity in increasing order, before or after conversions."""
        key = self._key(opacity), passes
        if key not in self.rows:
            if passes:
                self.rows[key] = array("H", self.convert(self.row(opacity, passes-1), opacity))
            else:
                self.rows[key] = self._row(opacity)
        return self.rows[key]

    def _nearest(self, v):
        """The code with the nearest color. Above 60,900 the color does not always increase, so the direction of the search matters."""
        exact, x = self.exact, int(v)
        while exact[x] > v:
            x -= 1
        while x < 65535 and exact[x+1] < v:
            x += 1
        return x+1 if x < 65535 and v-exact[x] > exact[x+1]-v else x

    def _row(self, opacity):
        step, first, codes = 65535**2/(opacity*16777216), 0, []
        if step < 1:
            while step < 1:
                step *= 2
            codes, first = list(range(int(step*1024+.5))), 1024
        same, targets = len(codes), []
        while first*step < 65535:
            targets += [j*step for j in range(first, 2048) if j*step < 65535]
            first, step = 1024, 2*step
        codes += [bisect_left(self.limits, v, 0, 60900) if v < 60800 else self._nearest(v) for v in targets]+[65535]
        # A color stays only if it is larger than all colors before it, also after two conversions.
        # Only colors from 1,000 to 10,240 and the last ones can fail this test, and small ones for very low opacities.
        low, high = min(same, 1000) if opacity >= 512 else 0, len(codes)-4
        middle = bisect_right(codes, 10240, low, high)
        keep = codes[:low]
        for part, test in ((codes[low:middle], True), (codes[middle:high], False), (codes[high:], True)):
            if test:
                after = self.convert(self.convert(part, opacity), opacity)
                before = [self.convert(self.convert(keep[-1:], opacity), opacity)[0] if keep else -1, *after]
                part = [x for x, v, w in zip(part, after, accumulate(before, max)) if v > w]
            keep += part
        return array("H", keep)

    def split(self, rank):
        """Opacity and three colors of one rank."""
        i = bisect_right(self.starts, rank)-1
        opacity, n = self.opacities[i], self.sizes[i]
        row = self.row(opacity)
        rank, c = divmod(rank-self.starts[i], n)
        a, b = divmod(rank, n)
        return row[a], row[b], row[c], opacity

    def join(self, red, green, blue, opacity, passes):
        """The rank of one pixel, or -1 for a color that is not in the list."""
        i = self.level.get(opacity)
        if i is None:
            return -1
        row, rank = self.row(opacity, passes), 0
        n = len(row)
        for v in (red, green, blue):
            k = bisect_left(row, v)
            if k == n or row[k] != v:
                return -1
            rank = rank*n+k
        return rank+self.starts[i]


_colors = []


def _all_colors():
    if not _colors:
        _colors.append(_Colors())
    return _colors[0]


def _write_card(packet, side):
    n, bits, size = side*side, 50, 1 << 50
    colors, ranks = _all_colors(), _to_ranks(packet, bits)
    code = _Code(side, bits, 16, len(ranks))
    drawing, tail = _cube(side), n-128-16*code.words
    out = array("H", bytes(8*n))
    # A rank has 51 bits and the data only 50. The highest bit selects the pixel that looks more like the drawing.
    looks = []
    for rgb in _cube_colors(0):
        r, g, b = (257*v/65535 for v in rgb)
        middle, top = (r+g+b)/3, max(r, g, b)
        looks.append((r-middle, g-middle, b-middle, min(.88, max(0, (top-.16)*1.18)), array("H", [257*v for v in rgb]+[65535]), 540 if top < .2 else 40000))
    for i, v in [*enumerate(ranks), *enumerate(code.protect(ranks), tail)]:
        p = _place(i, n)
        dr, dg, db, opacity, _, _ = looks[drawing[p]]
        pixel = colors.split(v+size)
        if opacity:
            best = None
            for choice in (colors.split(v), pixel):
                r, g, b, a = (x/65535 for x in choice)
                light = .213*r+.715*g+.072*b
                score = 3.5*a*(dr*r+dg*g+db*b)-1.05*abs(a-opacity)+a*(.36-abs(light-.39))
                if best is None or score > best:
                    best, pixel = score, choice
        out[4*p], out[4*p+1], out[4*p+2], out[4*p+3] = pixel
    much = tail-len(ranks) > n*.21
    for i in range(len(ranks), tail):
        p = _place(i, n)
        _, _, _, _, paint, faint = looks[drawing[p]]
        out[4*p:4*p+4] = paint
        if not much:
            out[4*p+3] = faint
    label = _label_samples(_label(b"P30C", bits, side, packet))
    for p in (0, n//2, n-17):
        out[4*p:4*p+68] = label
    return out


def _read_card(samples, labels, side):
    n, colors, found = side*side, None, []
    for s in labels:
        label = bytes((v+128)//257 for i, v in enumerate(s[:64]) if i % 4 < 3)
        if label[:4] != b"P30C":
            continue
        colors = _all_colors()
        expected = _label_samples(label)
        for passes in range(3):
            if s == expected:
                found.append((label, passes))
            changed = iter(colors.convert([v for i, v in enumerate(expected) if i % 4 < 3], 65535))
            expected = array("H", [v if i % 4 == 3 else next(changed) for i, v in enumerate(expected)])
    label, passes = next((f for f in found if found.count(f) > 1), (None, 0))
    _check(label, "This is not a Mark 2 PNG, or an app changed it. Use the original file.")
    bits, parity, length, used, tail = _facts(label, side, (48, 49, 50, 51))
    ranks, lost = [], []
    for i in [*range(used), *range(tail, n-128)]:
        p = 4*_place(i, n)
        v = colors.join(*samples[p:p+4], passes)
        if not 0 <= v < 1 << 51:
            lost.append(i)
            v = 0
        ranks.append(v & (1 << bits)-1)
    code = _Code(side, bits, parity, used)
    # The repair ranks are the last rows of the picture
    first = code.rows*code.words
    lost = [i if i < used else i-tail+first for i in lost]
    ranks = code.restore(ranks[:used], ranks[used:], lost)
    return _checked(_to_bytes(ranks[:used], bits, length), label)


# ---------------------------------------------------------------- PPMd variant I, order 9, 96 MiB, restart when the memory is full
# After the public domain code of Dmitry Shkarin (PPMd), Dmitry Subbotin (range coder) and Igor Pavlov (7-Zip).
# The memory of the original has units of 12 bytes. A unit holds two states or one context. Here a unit is two places in these lists:
#   symbol, freq, link     state: symbol, frequency, successor
#   context at place c     symbol[c+1]: number of states - 1, freq[c+1]: flags, link[c+1]: shorter context, total[c >> 1]: sum
#                          one state is in place c itself. More states start at link[c].
# A successor below TEXT is a context. From TEXT on, it is a position in the text. Zero is no successor.

_TEXT = 1 << 24
_SIZES = [1, 2, 3, 4, 6, 8, 10, 12, 15, 18, 21, 24, *range(28, 129, 4)]     # units in one block
_INDEX = [bisect_left(_SIZES, n) for n in range(129)]
_ESCAPE = (25, 14, 9, 7, 5, 5, 4, 4, 4, 3, 3, 3, 2, 2, 2, 2)
_START = (0x3cdd, 0x1f3f, 0x59bf, 0x48f3, 0x64a1, 0x5abc, 0x6632, 0x6051)
_BY_STATES = [0, 2]+[4]*9+[6]*245
_STEPS = list(range(5))
while len(_STEPS) < 260:
    _STEPS += [_STEPS[-1]+1]*(_STEPS[-1]-3)


def _ppmd_encode(raw, units=8 << 20):
    return b"\x09"+struct.pack(">I", len(raw))+_ppmd(raw, len(raw), True, units)


def _ppmd_decode(body, size):
    _check(len(body) >= 9 and body[0] == 9 and body[1:5] == struct.pack(">I", size))
    return _ppmd(body[5:], size, False)


def _ppmd(data, size, encode, units=8 << 20):
    places = 2*units
    symbol, freq, text = bytearray(places), bytearray(places), bytearray(units//8*12)
    link, total = memoryview(bytearray(4*places)).cast("I"), memoryview(bytearray(2*units)).cast("H")
    order = 9
    free = nodes = binary = sums = shifts = counts = None           # blocks that are free, and the adaptive tables
    end = low_unit = high_unit = first_unit = glue = 0              # text end and memory limits
    now = longest = found = fall = run = escape = hit = 0           # contexts, state and history

    def restart():
        nonlocal free, nodes, binary, sums, shifts, counts, end, low_unit, high_unit, first_unit, glue, now, longest, found, fall, run, hit
        free, nodes = [[] for _ in _SIZES], {}
        end, glue, high_unit = 0, 0, units-1
        first_unit = units-units//8*7
        low_unit = first_unit+128
        fall, run, hit = order, -order-1, 0
        now = longest = 2*high_unit
        found = s = 2*first_unit
        symbol[now+1], freq[now+1], total[now >> 1], link[now], link[now+1] = 255, 0, 257, s, 0
        for i in range(256):
            symbol[s+i], freq[s+i], link[s+i] = i, 1, 0
        binary = []
        for m in range(25):
            i = max(k for k, v in enumerate(_STEPS) if v == m)+1
            binary += [(16384-v//(i+1)) for v in _START]*8
        sums = []
        for m in range(24):
            i = max(k for k, v in enumerate(_STEPS) if v == m+3)-2
            sums += [2*i+5 << 3]*32
        sums.append(0)
        shifts, counts = [3]*768+[7], [7]*768+[64]

    # Memory blocks. A free block is in the list for its size and in "nodes". Lists work as stacks.
    def give(unit, i):
        free[i].append(unit)
        nodes[unit] = _SIZES[i]

    def take(i):
        unit = free[i].pop()
        del nodes[unit]
        return unit

    def split(unit, n):
        """Give back n units, in one or two blocks."""
        i = _INDEX[n]
        if _SIZES[i] != n:
            i -= 1
            give(unit+_SIZES[i], n-_SIZES[i]-1)
        give(unit, i)

    def allocate(i):
        nonlocal low_unit, first_unit, glue
        n = _SIZES[i]
        if free[i]:
            return take(i)
        if high_unit-low_unit >= n:
            low_unit += n
            return low_unit-n
        if not glue:
            join_blocks()
            if free[i]:
                return take(i)
        for k in range(i+1, len(_SIZES)):
            if free[k]:
                unit = take(k)
                split(unit+n, _SIZES[k]-n)
                return unit
        glue -= 1
        if 12*first_unit-end > 12*n:
            first_unit -= n
            return first_unit
        return 0

    def join_blocks():
        nonlocal glue, free, nodes
        glue = 1 << 13
        chain = [unit for stack in free for unit in reversed(stack)]
        for unit in chain:
            n = nodes[unit]
            while n and unit+n in nodes:
                after = unit+n
                n += nodes[after]
                nodes[after] = 0
            nodes[unit] = n
        old, free, nodes = nodes, [[] for _ in _SIZES], {}
        for unit in chain:
            n = old[unit]
            while n > 128:
                give(unit, 37)
                unit += 128
                n -= 128
            if n:
                split(unit, n)

    def move(s, n, unit):
        """Copy n units of states."""
        t = 2*unit
        symbol[t:t+2*n], freq[t:t+2*n], link[t:t+2*n] = symbol[s:s+2*n], freq[s:s+2*n], link[s:s+2*n]
        return t

    def successors(skip, s, c):
        """Make the missing contexts for the found symbol. Zero: the memory is full."""
        nonlocal high_unit
        up, sym, states = link[found], symbol[found], [] if skip else [found]
        while link[c+1]:
            c = link[c+1]
            if not s:
                if symbol[c+1]:
                    s = symbol.find(sym, link[c])
                    if freq[s] < 115:
                        freq[s] += 1
                        total[c >> 1] += 1
                else:
                    s = c
                    if freq[s] < 24 and not symbol[link[c+1]+1]:
                        freq[s] += 1
            if link[s] != up:
                c = link[s]
                if not states:
                    return c
                break
            states.append(s)
            s = 0
        new = text[up-_TEXT]
        flags = (16 if sym >= 64 else 0)+(8 if new >= 64 else 0)
        if symbol[c+1]:
            f = freq[symbol.find(new, link[c])]-1
            rest = total[c >> 1]-symbol[c+1]-f
            f = 1+((5*f > rest) if 2*f <= rest else (f+2*rest-3)//rest) & 255
        else:
            f = freq[c]
        for s in reversed(states):
            if high_unit != low_unit:
                high_unit -= 1
                unit = high_unit
            else:
                unit = take(0) if free[0] else allocate(0)
                if not unit:
                    return 0
            t = 2*unit
            symbol[t], freq[t], link[t], symbol[t+1], freq[t+1], link[t+1] = new, f, up+1, 0, flags, c
            link[s] = c = t
        return c

    def shorten(s, c):
        """The found symbol has no successor yet. Look in shorter contexts."""
        nonlocal fall, found, end
        first, up, sym = c, _TEXT+end, symbol[found]
        link[found] = up
        fall += 1
        while True:
            if s:
                c = link[c+1]
            else:
                if not link[c+1]:
                    return c
                c = link[c+1]
                if symbol[c+1]:
                    s = symbol.find(sym, link[c])
                    if freq[s] < 115:
                        freq[s] += 2
                        total[c >> 1] += 2
                else:
                    s = c
                    if freq[s] < 32:
                        freq[s] += 1
            if link[s]:
                break
            link[s] = up
            fall += 1
            s = 0
        if link[s] >= _TEXT:
            keep, found = found, s
            link[s] = successors(False, 0, c)
            found = keep
        if fall == 1 and first == longest:
            link[found] = link[s]
            end -= 1
        return link[s]

    def update():
        """Learn the found symbol in all contexts from the longest one down to the present one."""
        nonlocal now, longest, fall, end
        f, sym, next_, s = freq[found], symbol[found], link[found], 0
        c = link[now+1]
        if f < 31 and c:
            if symbol[c+1]:
                first = link[c]
                s = symbol.find(sym, first)
                if s != first and freq[s] >= freq[s-1]:
                    swap(s)
                    s -= 1
                if freq[s] < 115:
                    freq[s] += 2
                    total[c >> 1] += 2
            else:
                s = c
                if freq[s] < 32:
                    freq[s] += 1
        if fall == 0 and next_:
            c = successors(True, s, now)
            if not c:
                return restart()
            link[found] = now = longest = c
            return
        text[end] = sym
        end += 1
        if end >= 12*first_unit:
            return restart()
        far = _TEXT+end
        if not next_:
            next_ = shorten(s, now)
        elif next_ >= _TEXT:
            next_ = successors(False, s, now)
        if not next_:
            return restart()
        fall -= 1
        if not fall:
            far = next_
            end -= longest != now
        flag, states, c = 8 if sym >= 64 else 0, symbol[now+1], longest
        others = total[now >> 1]-states-f
        while c != now:
            n = symbol[c+1]
            if n:
                if n & 1:                                   # the block needs one more unit
                    used = n+1 >> 1
                    i = _INDEX[used]
                    if i != _INDEX[used+1]:
                        unit = allocate(i+1)
                        if not unit:
                            return restart()
                        old = link[c]
                        link[c] = move(old, used, unit)
                        give(old >> 1, i)
                all_ = total[c >> 1]+(3*n+1 < states)
            else:
                unit = allocate(0)
                if not unit:
                    return restart()
                s, g = 2*unit, freq[c]
                g = 2*g if g < 30 else 120
                symbol[s], freq[s], link[s] = symbol[c], g, link[c]
                link[c] = s
                all_ = g+escape+(states > 2)
            s = link[c]+n+1
            a, b = 2*(all_+6)*f, others+all_
            if a < 6*b:
                g = 1+(a > b)+(a >= 4*b)
                all_ += 4
            else:
                g = 4+(a > 9*b)+(a > 12*b)+(a > 15*b)
                all_ += g
            symbol[s], freq[s], link[s] = sym, g, far
            symbol[c+1] = n+1
            freq[c+1] |= flag
            total[c >> 1] = all_ & 65535
            c = link[c+1]
        now = longest = next_

    def swap(s):
        for part in (symbol, freq, link):
            part[s-1], part[s] = part[s], part[s-1]

    def rescale():
        """Halve the frequencies of the present context and sort its states."""
        nonlocal found
        first, n, add = link[now], symbol[now+1]+1, fall != 0
        states = [(freq[s], symbol[s], link[s]) for s in range(first, first+n)]
        rest = total[now >> 1]-sum(s[0] for s in states)
        states.insert(0, states.pop(found-first))
        states[0] = (states[0][0]+4, *states[0][1:])
        states = sorted(((f+add >> 1, sym, next_) for f, sym, next_ in states), key=lambda s: -s[0])
        left = [s for s in states if s[0]]
        rest += n-len(left)
        if len(left) == 1:
            f, sym, next_ = left[0]
            symbol[now], freq[now], link[now] = sym, min(41, (2*f+rest-1)//rest), next_
            symbol[now+1], freq[now+1] = 0, freq[now+1] & 16 | (8 if sym >= 64 else 0)
            found = now
            return give(first >> 1, _INDEX[n+1 >> 1])
        old, new = n+1 >> 1, len(left)+1 >> 1
        i, k = _INDEX[old], _INDEX[new]
        if i != k:                                          # the block became too large
            if free[k]:
                unit = take(k)
                give(first >> 1, i)
                first = 2*unit
            else:
                split((first >> 1)+_SIZES[k], _SIZES[i]-_SIZES[k])
        for s, (f, sym, next_) in enumerate(left, first):
            symbol[s], freq[s], link[s] = sym, f, next_
        link[now] = found = first
        symbol[now+1] = len(left)-1
        freq[now+1] |= 4
        total[now >> 1] = sum(s[0] for s in left)+rest-(rest >> 1)

    restart()
    low, width, at, code, out = 0, 0xffffffff, 4, 0, bytearray()
    if not encode:
        code = int.from_bytes(data[:4], "big")
    data = bytes(data)
    masked, wanted = b"", -1
    for position in range(size+1):
        if encode:
            wanted = data[position] if position < size else -1
        seen = states = symbol[now+1]
        if states:
            # Several known symbols in this context
            first = link[now]
            all_ = min(total[now >> 1], width)
            width //= all_
            start, f, s = 0, freq[first], first
            if encode:
                s = symbol.find(wanted, first, first+states+1) if wanted >= 0 else -1
                if s < 0:
                    start, f = sum(freq[first:first+states+1]), 0
                elif s != first:
                    start, f = sum(freq[first:s]), freq[s]
            else:
                count = code//width
                if count >= all_:
                    break
                while count >= start+f:
                    start += f
                    s += 1
                    if s > first+states:
                        s, f = -1, 0
                        break
                    f = freq[s]
            if s >= 0:
                low, code, width = low+start*width, code-start*width, width*f
                if s == first:
                    hit = 2*f >= total[now >> 1]
                    run += hit
                else:
                    hit = 0
                total[now >> 1] = total[now >> 1]+4 & 65535
                found = s
                freq[s] = f+4
                if s > first and f+4 > freq[s-1]:
                    swap(s)
                    found = s-1
                if f+4 > 124 and (s == first or found < s):
                    rescale()
            else:
                low, code, width = low+start*width, code-start*width, width*(all_-start)
                masked, hit = symbol[first:first+states+1], 0
        else:
            # One known symbol: a yes or no decision
            s, f = now, freq[now]
            i = 64*_STEPS[f-1]+hit+(run >> 26 & 32)+_BY_STATES[symbol[link[now+1]+1]]+freq[now+1]
            p = binary[i]
            part = (width >> 14)*p
            p -= p+32 >> 7
            if symbol[now] == wanted if encode else code < part:
                binary[i], width = p+128, part
                found, hit = now, 1
                run += 1
                if f < 196:
                    freq[now] = f+1
            else:
                binary[i], escape = p, _ESCAPE[p >> 10]
                low, code, width = low+part, code-part, (width & ~16383)-part
                masked, hit, s = symbol[now:now+1], 0, -1
        if s >= 0:
            next_ = link[found]
            if fall == 0 and 0 < next_ < _TEXT:
                now = longest = next_
                next_ = -1
        else:
            next_ = 0
        ready = s >= 0
        while True:
            # Send or read the bytes that are certain
            low &= 0xffffffff
            while (low ^ low+width & 0xffffffff) < 0x1000000 or width < 0x8000:
                if (low ^ low+width & 0xffffffff) >= 0x1000000:
                    width = -low & 0x7fff
                if encode:
                    out.append(low >> 24)
                else:
                    _check(at < len(data))
                    code = (code << 8 | data[at]) & 0xffffffff
                    at += 1
                width, low = width << 8 & 0xffffffff, low << 8 & 0xffffffff
            if ready:
                break
            # The symbol is new here. Use a shorter context and skip the symbols that were already refused.
            while True:
                fall += 1
                if not link[now+1]:
                    now = 0
                    break
                now = link[now+1]
                states = symbol[now+1]
                if states != seen:
                    break
            if not now:
                break
            first = link[now]
            if states != 255:
                i = 32*(_STEPS[states+2]-3)+(total[now >> 1] > 11*(states+1))+2*(2*states < symbol[link[now+1]+1]+seen)+freq[now+1]
                v = sums[i] >> shifts[i]
                sums[i] -= v
                v = v or 1
            else:
                i, v = 768, 1
            open_ = [k for k in range(first, first+states+1) if symbol[k] not in masked]
            known = sum(freq[k] for k in open_)
            all_ = min(known+v, width)
            width //= all_
            start, s = 0, -1
            if encode:
                for k in open_:
                    if symbol[k] == wanted:
                        s = k
                        break
                    start += freq[k]
            else:
                count = code//width
                _check(count < all_)
                for k in open_:
                    if count < start+freq[k]:
                        s = k
                        break
                    start += freq[k]
            if s >= 0:
                f = freq[s]
                low, code, width = low+start*width, code-start*width, width*f
                if shifts[i] < 7:
                    counts[i] -= 1
                    if not counts[i]:
                        sums[i] = sums[i] << 1 & 65535
                        counts[i] = 3 << shifts[i] & 255
                        shifts[i] += 1
                found, run = s, -order-1
                total[now >> 1] = total[now >> 1]+4 & 65535
                freq[s] = f+4
                if f+4 > 124:
                    rescale()
                next_, ready = 0, True
            else:
                low, code, width = low+known*width, code-known*width, width*(all_-known)
                sums[i] = sums[i]+known+v & 65535
                masked, seen = symbol[first:first+states+1], states
        if not ready:
            break                                           # the end mark
        if not encode:
            _check(len(out) < size)
            out.append(symbol[found])
        if next_ >= 0:
            update()
    if encode:
        return bytes(out)+low.to_bytes(4, "big")
    _check(len(out) == size and at == len(data) and code == 0 and now == 0)
    return bytes(out)


# ---------------------------------------------------------------- command line

def _main(arguments):
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(errors="backslashreplace")       # some terminals cannot show all file names
    try:
        if len(arguments) > 2 and arguments[0] == "make":
            out = Path(arguments[1])
            _check(out.suffix.lower() in (".gif", ".png", ".mp4"), "The name of the picture must end with .gif or .png.")
            out.write_bytes(make([(Path(f).name, Path(f).read_bytes()) for f in arguments[2:]], type=out.suffix.lower()[1:]))
            print("Made", out)
        elif len(arguments) == 3 and arguments[0] == "read":
            folder = Path(arguments[2])
            files = read(Path(arguments[1]).read_bytes())
            folder.mkdir(parents=True, exist_ok=True)
            for name, data in files:
                (folder/name).write_bytes(data)
                print(name, len(data), "bytes")
        else:
            print(__doc__)
    except (PuttyPNGError, OSError) as e:
        sys.exit(f"PuttyPNG: {e}")


if __name__ == "__main__":
    _main(sys.argv[1:])
