# PuttyPNG Mark 2: the file format

Version 2.38.3. Use this page to write a reader or a writer in another language. If your language is JavaScript, Python or C++, use the finished code: https://puttypng.com/developers.html

A picture is made in three steps. Files become one **packet**. The packet gets repair data. The result goes into the pixels of a GIF or a PNG. A reader does the same steps backward and compares each SHA-256.

Rules for this page: numbers are big endian in the packet and in PNG labels, and little endian in the GIF. `^` is XOR. `>>` shifts right and puts zeros at the left. CRC-32 is the CRC of ZIP and PNG. Pixels are in rows from the top, and from left to right in each row.

## 1. Packet

| Position | Bytes | Contents |
|---:|---:|---|
| 0 | 4 | `P28F` |
| 4 | 1 | Version, 1 |
| 5 | 1 | Method |
| 6 | 1 | Number of files, 1 to 128 |
| 7 | 1 | 0 |
| 8 | 4 | Total number of file bytes, at most 16 MiB (16,777,216) |
| 12 | 2 | Bytes in the directory |
| 14 | 2 | Bytes in the parameters |
| 16 | 32 | SHA-256 of bytes 0 to 15, the directory, the parameters and all file bytes |
| 48 | | The directory, then the parameters, then the body |

The website can also make packets that start with other letters, for example `N34B`. Only the website opens them. Give the same message for each unknown start and for each method above 3.

The directory has one entry for each file: length of the name (1 byte), size of the file (4 bytes), and the name in UTF-8. The file bytes follow each other in the same order without a separator.

| Method | Body |
|---:|---|
| 0 | The file bytes |
| 1 | The file bytes, compressed with zlib (RFC 1950) |
| 2 | The file bytes, compressed with PPMd. See section 5 |
| 3 | Columns. The other methods have no parameters. Here they are the method of the body (0, 1 or 2) and the line width `w` in 2 bytes. All lines have `w` bytes, so the total is a multiple of `w`. The body has byte 0 of each line, then byte 1 of each line, and so on |
| 4 and more | Only the website puttypng.com opens these. Tell the user to open the picture there |

Refuse a name that is empty, longer than 240 bytes or not UTF-8, that starts or ends with a space, ends with a period, has a character below 32 or one of `< > : " / \ | ? *`, or has `con`, `prn`, `aux`, `nul`, `com0` to `com9` or `lpt0` to `lpt9` as the part before the first period. Refuse two names that are equal in small letters after Unicode NFC.

## 2. GIF

The picture is 256 × 256 or 512 × 512 pixels. Each frame is a full picture, not interlaced and not transparent. Skip other frames. The packet has at most 12 MiB (12,582,912 bytes).

### Coded stream

1. The body is `S27B`, the packet length (4 bytes), the SHA-256 of the packet (32 bytes) and the packet. Zeros fill the body until its length is `words × 239`.
2. Repair data makes `words × 255` bytes. Byte `i` of word `w` is at position `i × words + w`. Each word is a Reed-Solomon word over GF(256) with the polynomial 11D (hexadecimal) and the base element 2. Byte `i` belongs to the power `x^(254 − i)`. The last 16 bytes are repair data. The generator has the roots `2^0` to `2^15`.
3. A fixed pattern makes all data look random. For `i = 0, 4, 8, …`, with 32-bit multiplication:

   ```
   h = (i + 0x27B) × 0x9E3779B1
   h = (h ^ (h >> 15)) × 0x85EBCA77
   h = (h ^ (h >> 13)) × 0xC2B2AE3D
   h = h ^ (h >> 16)
   ```

   XOR the bytes `i` to `i + 3` with `h`, lowest byte first.

Each frame has a part of the coded stream. The writer uses at least 16 frames, so one missing frame is never a problem.

### Shades

Each color is a base and a shade number.

- Base: `R >> 2`, `G >> 2`, `B >> 3`.
- Shade number: the low bits, from bit 0 to bit 6: `B` bit 0, `R` bit 0, `G` bit 0, `B` bit 1, `R` bit 1, `G` bit 1, `B` bit 2.
- `count` of a base is its largest shade number in this frame, plus 1. Use only colors that pixels use, not all colors of the table.

Read the pixels in order. Start with `p = 1`. Multiply `p` by the count of each next pixel. A block ends before the pixel that makes `p` larger than 2^52, or at the last pixel. A block has `b` bits, the largest number with `2^b ≤ p`. Its value is `s1 + n1 × (s2 + n2 × (s3 + …))`, with shade numbers `s` and counts `n`. Put the lowest `b` bits in the bit stream of the frame, lowest bit first.

The usual writer has two bases with 128 shades each. Then each pixel holds 7 bits, and the choice between the two bases is the drawing. The last two pixels hold no data. The writer uses them to show shade 127 of a base that does not show it elsewhere.

### Frame

| Position | Bytes | Contents |
|---:|---:|---|
| 0 | 2 | `S7` |
| 2 | 1 | Version, 1 |
| 3 | 1 | Repair bytes in each word, 16 |
| 4 | 2 | Number of this frame, from 0 |
| 6 | 2 | Number of frames |
| 8 | 4 | `words` |
| 12 | 4 | First bit in the coded stream, a multiple of 8 |
| 16 | 4 | Number of data bits, a multiple of 8 |
| 20 | 4 | The first four bytes of the SHA-256 of the packet |
| 24 | 4 | CRC-32 of the data |
| 28 | 4 | CRC-32 of bytes 0 to 27 |
| 32 | | The data. Ignore all bits after it |

Skip a frame if a CRC-32 is wrong. Its bytes are missing bytes for the repair. Each word can replace 16 missing bytes. Frames can be in any order, and more than one time. Refuse a file with frames of two packets.

## 3. PNG

The picture is 256 × 256 or 512 × 512 pixels with 16-bit RGBA, not interlaced. Read the samples from the PNG data. A canvas or an image library that changes colors destroys the data. There are two layouts: `P30C` (normal) and `P36C` (solid).

### Label

`n` is the number of pixels. The label has 48 bytes. Three copies start at the pixels 0, `n / 2` and `n − 17`. A reader needs two equal copies.

| Position | Bytes | Contents |
|---:|---:|---|
| 0 | 4 | `P30C` or `P36C` |
| 4 | 1 | Version, 1 |
| 5 | 1 | Bits in one rank: 48 to 51 for `P30C`, 45 for `P36C`. The usual writer uses 50 and 45 |
| 6 | 1 | Repair ranks in each word, 16 or 32 |
| 7 | 1 | 0 |
| 8 | 2 | Side, 256 or 512 |
| 10 | 2 | 0 |
| 12 | 4 | Packet length |
| 16 | 32 | SHA-256 of bytes 0 to 15 and the packet |

The red, green and blue samples of 16 pixels hold the 48 bytes, each multiplied by 257. The next pixel is 2651, 21693, 61108. All 17 pixels have the opacity 65535.

### Ranks

A rank is one number in one pixel. There are `n − 128` ranks. Rank `i` is in pixel `i + 64`. From pixel `n / 2` on, it is in pixel `i + 96`.

Cut the packet into ranks, highest bit first. Zeros fill the last rank. The number of ranks with data is `used = ceil(8 × length / bits)`. The repair ranks are the last `words × parity` ranks, with `words = n / 2048`. The ranks between them hold no data, and the reader skips them.

### Repair

The ranks are in rows of `words` ranks. A word has one rank of each data row and each repair row. Data rows: the first `max(1, ceil(used / words))` rows. Ranks after the packet count as zero. Repair rows: the last `parity` of all `floor((n − 128) / words)` rows. Word `w` uses the rank `(w − turn) mod words` of a row, with `turn = (a × floor(row × words / side)) mod words`, `a = 47` for 512 and `a = 7` for 256. `row` is the number of the rank row, from 0, counted over all rows. This is also true for the repair rows. It is not a row of pixels.

A rank has four lanes, lowest bits first. A lane has `floor(bits / 4)` bits. The first `bits mod 4` lanes have one bit more. Each lane is a Reed-Solomon code of its own. The roots of the generator are `2^0` to `2^(parity − 1)`. The first data row has the highest power. The repair rows follow directly after the data rows and have the powers `parity − 1` to 0. The rows between them have no power. The polynomials for 11, 12 and 13 bits are 805, 1053 and 201B (hexadecimal).

In `P30C`, a rank is missing when its opacity is not in the list or a color is not in the row. A damaged pixel can also give a wrong rank that looks correct. In `P36C` this is always so. A word can correct `e` wrong and `m` missing ranks when `2e + m ≤ parity`.

## 4. The two PNG layouts

### Solid, `P36C`

All pixels have the opacity 65535. A rank has 45 bits. The low 15 bits of red are the highest part of the rank, then green, then blue. The high bit of each sample is the drawing. A message app that converts colors destroys this layout.

### Normal, `P30C`

A rank below 2^51 selects an opacity and three colors from a fixed list. With 50 bits, the highest bit is free, and the writer selects the better pixel for the drawing. A reader keeps only the low `bits` bits of the rank.

The list has only colors that stay different when an app converts the picture to linear light and back, once or two times. `F(x)` rounds to a 32-bit and `H(x)` to a 16-bit floating point number, ties to even. Round each constant to 32 bits first. Then round after each single operation, and add and subtract from left to right. A compiler that combines operations gives a wrong list.

```
log2(x) = e − 124.225514990 − 1.498030302 × m − 1.725879990 / (0.3520887068 + m)
          e = F(bits of x as an integer) / 8388608,  m = number with the bits (bits of x & 7FFFFF) | 3F000000
pow2(x) = number with the bits floor(8388608 × (x + 121.274057500 − 1.490129070 × f + 27.728023300 / (4.84252568 − f)))
          f = x − floor(x)
power(x, y) = x for 0 and 1, otherwise pow2(log2(x) × y)
curve(x) = c × x + f for x < d, otherwise power(max(0, a × x + b), g) + e
```

The first curve is the sRGB curve. The second curve is its inverse. These are the bits of the 32-bit constants:

| | g | a | b | c | d | e | f |
|---|---|---|---|---|---|---|---|
| First | 4019999A | 3F72A76E | 3D558919 | 3D9E8391 | 3D25AEE6 | 0 | 0 |
| Second | 3ED55555 | 3F919280 | 0 | 414EB852 | 3B4D2E31 | BD612800 | 0 |

The first row is 2.4, 1/1.055, 0.055/1.055, 1/12.92 and 0.04045, each calculated with 64 bits and rounded once.

- `color(X)` is the second curve of the first curve of `F(X × F(1/65535))`, for each code X from 0 to 65535.
- `opacity(A) = H(F(A × F(1/65535)))`.
- `convert(X, A) = min(65535, floor(F(F(F(P × F(1/opacity(A))) × 65535) + 0.5)))` with `P = H(F(color(X) × F(A × F(1/65535))))`.

For each opacity code A from 65535 down, with `floor(F(F(opacity(A) × 65535) + 0.5)) = A`, make a row of colors:

1. `step = 65535² / (A × 16777216)`. If `step < 1`, double it until it is not less than 1. Then the first candidates are 0, 1, 2 and so on, `round(1024 × step)` numbers, and `j` starts at 1024. Otherwise `j` starts at 0.
2. For each `j` up to 2047 with `j × step < 65535`, add the code X with `65535 × color(X)` nearest to `j × step`. Search from `floor(j × step)`: go down while the color is larger, then up while the next color is smaller. For equal distances, use the smaller code. Then double `step`, continue with `j = 1024`, and stop when `1024 × step ≥ 65535`.
3. Add 65535.
4. Go through the candidates. Keep X if X, `convert(X, A)` and `convert(convert(X, A), A)` are each larger than for the last color that you kept.

Check your list with the numbers in this paragraph. A row with `k` colors holds `k³` ranks. The rows follow each other until they hold at least 2^51 ranks. That gives 6,967 opacities with 2,354 different rows: for A ≥ 512, opacities with the same odd factor have the same row. The first row has 7,141 colors and the total is 2,251,968,694,860,690. In a row, the rank is `(red × k + green) × k + blue`, with the places of the three colors.

After a conversion, the label and all colors are converted too. Convert the label with the opacity 65535 and compare it, once and two times. Then convert each row in the same way before you look for the colors.

## 5. PPMd

This is PPMd variant I (PPMd8 in 7-Zip) with the order 9, 96 MiB of memory (100,663,296 bytes) and the restart method when the memory is full. The body has the byte 9, the number of file bytes (4 bytes), and the output of the 7-Zip range coder with an end mark.

## 6. Limits for a safe reader

Set these limits before you use memory: 32 MiB for a GIF, 16 MiB for a PNG, 42,000,000 pixels in all frames of a GIF, 12 MiB for the packet of a GIF and 16 MiB for the files. Stop the decompression when the output is longer than the packet promises. Never use a name as a path before you check it.

## 7. Test pictures

[PuttyPNG-Test-Pictures.zip](https://puttypng.com/core/PuttyPNG-Test-Pictures.zip) has pictures of all these kinds, and pictures that a reader must refuse. `tests.txt` has one line for each file in each picture: picture, file name, number of bytes and SHA-256. The word `refuse` instead of a name marks a picture that must give an error.

## 8. MP4 clips, experimental

This part can change in a later version. PuttyPNG makes and reads clips only in JavaScript, with the video coder of the browser. In another language you need a library for video, such as FFmpeg.

**Video.** H.264, 640 × 360 pixels, 30 frames each second, BT.709 with limited range, no sound. Only the brightness holds data. Seconds 0 to 1 show the picture alone. After that, each data frame `d` (from 0) lasts 15 video frames, half a second. The first 14 show the same grain. The last one shows the picture without grain.

**Grain.** Divide the brightness into 3,600 blocks of 8 × 8 pixels, row by row. Each block has 20 numbers of its DCT (orthonormal, type II). In the order (row, column) they are: (0,1) (1,0) (1,1) (0,2) (2,0) (1,2) (2,1) (0,3) (3,0) (2,2) (1,3) (3,1) (0,4) (4,0) (2,3) (3,2) (1,4) (4,1) (0,5) (5,0). Each number is +16 for the bit 1 and −16 for the bit 0. Add the grain to the picture. The picture must be smooth: one brightness for each block, enlarged with cubic interpolation (a = −0.5).

**Places.** A data frame has 72,000 places. Place `q` is number `p mod 20` of block `floor(p / 20)`, with `p = q × 44497 mod 72000`.

| Place `q` | Bit, before the pattern |
|---|---|
| 0 to 959 | 0. A reader uses these known bits to weigh the frames |
| 960 to 1,439 | Bit `(q − 960) mod 32` of the header |
| 1,440 to 71,999 | 70,560 data bits |

**Pattern.** XOR each bit with the pattern of its data frame. All values are 32-bit integers. Start with `s = (d + 1) × 0x9E3779B1`. For each `q`, in order: `s = s + 0x6D2B79F5`, `t = (s ^ (s >> 15)) × (s | 1)`, `t = (t + (t ^ (t >> 7)) × (t | 61)) ^ t`. The bit is the highest bit of `t ^ (t >> 14)`.

**Header.** 4 bits with the format number 1, 12 bits with the number of blocks `B`, and 16 bits with the CRC-16 of these 16 bits (polynomial 0x1021, start value 0xFFFF). The highest bit comes first.

**Data.** The body is the length of the packet (4 bytes), the packet of section 1 and zeros. Cut it into `B` blocks of 4,050 bytes, with the highest bit of each byte first. The repair code makes 64,800 bits from each block: the 32,400 data bits and then 32,400 check bits. All blocks together give the coded bits `c`. The clip has `D = max(10, ceil(B × 64800 / 70560))` data frames and `R = D × 70560` data places. For each `j` below `R`, put the bit `c[j mod (B × 64800)]` in the data place `g = j × 21359141 mod R`. This is the data frame `floor(g / 70560)` and the place `q = 1440 + g mod 70560`.

**Repair code.** An LDPC code. Make a list with 162,000 entries: each data bit number from 0 to 12,959 eight times, and each from 12,960 to 32,399 three times. The random function starts with `s = 7`. For a number below `n` it does the steps of the pattern above and gives `floor((t ^ (t >> 14)) / 2^32 × n)`, with the value as an unsigned number.

1. For `i` from 161,999 down to 1, swap entry `i` with entry `random(i + 1)`.
2. Check `k` uses the entries `5k` to `5k + 4`. Go through all checks. In each check, for `a` from 0 to 4 and `b` from 0 to `a − 1`: if both entries are equal, swap entry `5k + a` with entry `random(162000)`. Repeat this step until nothing changes, at most 20 times.
3. Check bit `k` is the XOR of the five data bits of check `k` and of check bit `k − 1`.

**A reader** finds the data frames by the time of each video frame, not by counting. Apps can remove frames or change the rate and the size. Scale the brightness to 640 × 360 first. Subtract the smooth picture: enlarge the block averages in the same way. Weigh the frames with the known bits, add them, and give the sums to a decoder for LDPC codes. Set limits before you use memory: 260 blocks and 1 MiB for the packet.
