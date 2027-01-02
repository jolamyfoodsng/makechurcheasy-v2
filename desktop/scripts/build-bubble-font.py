#!/usr/bin/env python3
"""Builds public/fonts/church/mce-bubble-400.woff2: a soft, chunky display font.

It is a modified version of Archivo (SIL Open Font License 1.1, public/fonts/archivo/OFL.txt),
renamed "MCE Bubble": every letter is swelled and rounded, more at its top and bottom than in
the middle. Used by the First Time Here and Welcome To Church broadcast graphics.

Needs Google Chrome (or CHROME=/path), node and numpy + Pillow. Run from desktop/:
  python3 scripts/build-bubble-font.py
"""
import base64, functools, html, http.server, io, json, math, os, re, struct, subprocess, tempfile, threading
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public")
OUT = os.path.join(ROOT, "fonts/church/mce-bubble-400.woff2")
CHROME = os.environ.get("CHROME", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
WEIGHT, LIGHTER, LIGHTEST, STRETCH = 800, 690, 600, 76           # the Archivo cut the letters start from (small letters, then M, lighter so they stay open)
EM, PAD, W, H, BASE = 360, 90, 640, 640, 430   # drawing size, px
SIGMA = .030                        # roundness, em
SWELL_MID, SWELL_END = .020, .046   # how much fatter in the middle / at the ends, em
SMALL = .62                         # small letters have tighter holes, so they swell less
GAP = .030                          # space kept between a letter and its dot or accent, em
CAP = .69                           # Archivo's capital height, em
UPM = 1000

CHARS = [chr(c) for c in range(0x21, 0x7F)] + [chr(c) for c in range(0xA1, 0x100) if c != 0xAD]
CHARS += list("ĀāĒēĪīŌōŪūŃńŇňŊŋŒœŠšŸŽžƁɓƊɗƘƙƝɲƐɛƆɔẸẹỌọṢṣỊịỤụṄṅẠạỴỵẼẽ–—‘’‚“”„•…₦€£₵")
CHARS += ["\u0300", "\u0301", "\u0302", "\u0303", "\u0304", "\u0323"]
CHARS = list(dict.fromkeys(CHARS))


def draw_in_chrome():
    """Draw each letter with the real font; returns {char: (mask, advance px)}."""
    face = "".join(
        "@font-face{font-family:A;font-weight:100 900;font-stretch:62%% 125%%;src:url(/fonts/archivo/archivo-%s-standard-normal.woff2);%s}" % (n, r)
        for n, r in (("latin", ""), ("latin-ext", "unicode-range:U+0100-02BA,U+0300-0304,U+1E00-1EFF,U+20A0-20C0;"),
                     ("vietnamese", "unicode-range:U+0300-0301,U+0303-0304,U+0323,U+1EA0-1EF9;")))
    page = """<meta charset=utf-8><style>%s</style><canvas id=c width=%d height=%d></canvas><pre id=o></pre><script>
    (async()=>{const C=%s,F=ch=>(/[Mm]/.test(ch)?%d:ch!==ch.toUpperCase()?%d:%d)+' %dpx A',c=document.getElementById('c');c.style.fontStretch='%d%%';
    await document.fonts.load(F('A'),C.join(''));const x=c.getContext('2d',{willReadFrequently:true}),o={};
    
    for(const ch of C){x.font=F(ch);x.fontStretch='%s';x.fontKerning='none';x.fillStyle='#000';x.fillRect(0,0,%d,%d);x.fillStyle='#fff';x.fillText(ch,%d,%d);o[ch]=[c.toDataURL().split(',')[1],x.measureText(ch).width]}
    document.getElementById('o').textContent='@@'+JSON.stringify(o)+'@@'})()</script>""" % (
        face, W, H, json.dumps(CHARS), LIGHTEST, LIGHTER, WEIGHT, EM, STRETCH, "condensed", W, H, PAD, BASE)

    class Handler(http.server.SimpleHTTPRequestHandler):
        def do_GET(self):
            if self.path != "/_bubble.html":
                return super().do_GET()
            body = page.encode()
            self.send_response(200); self.send_header("Content-Type", "text/html"); self.end_headers(); self.wfile.write(body)
        def log_message(self, *a): pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with tempfile.TemporaryDirectory() as tmp:
        dom = subprocess.run([CHROME, "--headless=new", "--user-data-dir=" + tmp, "--virtual-time-budget=20000", "--dump-dom",
                              "http://127.0.0.1:%d/_bubble.html" % srv.server_port], capture_output=True, text=True, timeout=90).stdout
    srv.shutdown()
    data = json.loads(html.unescape(re.search(r"@@(.*)@@</pre>", dom, re.S).group(1)))
    return {ch: (np.asarray(Image.open(io.BytesIO(base64.b64decode(p))).convert("L"), float) / 255, adv) for ch, (p, adv) in data.items()}


FY, FX = np.meshgrid(np.fft.fftfreq(H), np.fft.rfftfreq(W), indexing="ij")
GAUSS = np.exp(-2 * (math.pi * SIGMA * EM) ** 2 * (FX ** 2 + FY ** 2))
up = (BASE - np.arange(H)) / (CAP * EM)                       # 0 = baseline, 1 = capital height
SWELL = SWELL_MID + (SWELL_END - SWELL_MID) * np.clip(np.abs(up - .5) * 2, 0, 1) ** 2


def level(swell):
    """The blur level whose edge lies "swell" (em, per row) outside the original edge."""
    return np.array([.5 * math.erfc(s / SIGMA / math.sqrt(2)) for s in swell])[:, None]


def parts(mask):
    """The separate pieces of a letter (body, dot, accent), biggest first."""
    small = mask.reshape(H // 4, 4, W // 4, 4).max((1, 3)) > .5
    ids = np.where(small, np.arange(1, small.size + 1).reshape(small.shape), 0)
    while True:  # spread the highest id through each piece until nothing changes
        q = np.pad(ids, 1)
        new = np.where(small, np.max([ids, q[:-2, 1:-1], q[2:, 1:-1], q[1:-1, :-2], q[1:-1, 2:]], 0), 0)
        if (new == ids).all(): break
        ids = new
    big = ids.repeat(4, 0).repeat(4, 1)
    found = [(mask > .5) & (big == i) for i in np.unique(ids) if i]
    return sorted((p for p in found if p.sum() > 40), key=lambda p: -p.sum())


def swollen(mask, small):
    """Positive inside the finished shape. Later pieces give way, so dots never melt into the letter."""
    k = SMALL if small else 1
    whole = keep = None
    pieces = parts(mask)
    for p in pieces:
        blur = np.fft.irfft2(np.fft.rfft2(mask if len(pieces) == 1 else p.astype(float)) * GAUSS, s=(H, W))
        f, around = blur - level(SWELL * k), blur - level(SWELL * k + GAP)
        if whole is None:
            whole, keep = f, around
        else:
            whole, keep = np.maximum(whole, np.minimum(f, -keep)), np.maximum(keep, around)
    return whole


def outline(mask, small=False):
    """Blur, cut at a level that swells the shape, and trace the edge. Returns loops in font units."""
    f = swollen(mask, small)[::2, ::2]
    a, b, c, d = f[:-1, :-1] > 0, f[:-1, 1:] > 0, f[1:, 1:] > 0, f[1:, :-1] > 0
    code = a * 8 + b * 4 + c * 2 + d * 1
    nxt = {}
    sides = {1: "LB", 2: "BR", 3: "LR", 4: "RT", 6: "BT", 7: "LT", 8: "TL", 9: "TB", 11: "TR", 12: "RL", 13: "RB", 14: "BL", 5: "LTRB", 10: "TRBL"}
    def point(y, x, s):
        (y0, x0), (y1, x1) = {"T": ((y, x), (y, x + 1)), "B": ((y + 1, x), (y + 1, x + 1)), "L": ((y, x), (y + 1, x)), "R": ((y, x + 1), (y + 1, x + 1))}[s]
        k = f[y0, x0] / (f[y0, x0] - f[y1, x1])
        return (round((x0 + (x1 - x0) * k), 5), round((y0 + (y1 - y0) * k), 5))
    for y, x in zip(*np.nonzero((code > 0) & (code < 15))):
        s = sides[int(code[y, x])]
        for i in range(0, len(s), 2):
            nxt[point(y, x, s[i])] = point(y, x, s[i + 1])
    loops = []
    while nxt:
        start, p = next(iter(nxt.items())); del nxt[start]; loop = [start]
        while p != start and p in nxt:
            loop.append(p); p = nxt.pop(p)
        P = np.array(loop) * 2
        seg = np.hypot(*(np.roll(P, -1, 0) - P).T); total = seg.sum()
        if total < .06 * EM: continue
        n = max(10, int(total / (.030 * EM)))
        at = np.concatenate([[0], np.cumsum(seg)]); Q = np.vstack([P, P[:1]]); want = np.linspace(0, total, n, endpoint=False)
        X, Y = np.interp(want, at, Q[:, 0]), np.interp(want, at, Q[:, 1])
        loops.append([(round((u - PAD) / EM * UPM), round((BASE - v) / EM * UPM)) for u, v in zip(X, Y)])
    return loops


def glyf(loops):
    """Every traced point is a curve control point, so the outline is a smooth spline."""
    if not loops: return b"", (0, 0, 0, 0), 0
    pts = [p for l in loops for p in l]; xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    box = (min(xs), min(ys), max(xs), max(ys)); ends, k = [], -1
    for l in loops: k += len(l); ends.append(k)
    out = struct.pack(">hhhhh", len(loops), *box) + struct.pack(">%dH" % len(ends), *ends) + struct.pack(">H", 0) + bytes(len(pts))
    for v in (xs, ys):
        prev = 0
        for q in v: out += struct.pack(">h", q - prev); prev = q
    return out + bytes(-len(out) % 4), box, len(pts)


def main():
    drawn = draw_in_chrome(); assert len(drawn) == len(CHARS), (len(drawn), len(CHARS))
    side = round((SWELL_MID + .004) * UPM)
    notdef = [[(60, 0), (60, 690), (440, 690), (440, 0)]]
    glyphs, metrics, cmap = [glyf(notdef)], [(500, 60)], {0x20: 1, 0xA0: 1}
    glyphs.append(glyf([])); metrics.append((260, 0))
    for ch in sorted(CHARS, key=ord):
        mask, adv = drawn[ch]; loops = outline(mask, ch.islower())
        if not loops: raise SystemExit("nothing drawn for U+%04X" % ord(ch))
        mark = 0x300 <= ord(ch) < 0x370
        if not mark: loops = [[(x + side, y) for x, y in l] for l in loops]
        g = glyf(loops); cmap[ord(ch)] = len(glyphs); glyphs.append(g)
        metrics.append((0 if mark else round(adv / EM * UPM) + 2 * side, g[1][0]))
    n = len(glyphs); loca, data = [0], b""
    for g in glyphs: data += g[0]; loca.append(len(data))
    real = [g for g in glyphs if g[2]]
    box = [f(g[1][i] for g in real) for i, f in enumerate((min, min, max, max))]
    asc, desc = 960, -240
    runs = []
    for c in sorted(cmap):
        if runs and c == runs[-1][1] + 1 and cmap[c] - c == runs[-1][2]: runs[-1][1] = c
        else: runs.append([c, c, cmap[c] - c])
    runs.append([0xFFFF, 0xFFFF, 1]); s = len(runs); e = int(math.log2(s))
    sub = struct.pack(">HHHH", s * 2, 2 ** (e + 1), e, s * 2 - 2 ** (e + 1)) + b"".join(struct.pack(">H", r[1]) for r in runs) + b"\0\0"
    sub += b"".join(struct.pack(">H", r[0]) for r in runs) + b"".join(struct.pack(">H", r[2] & 0xFFFF) for r in runs) + bytes(2 * s)
    sub = struct.pack(">HHH", 4, len(sub) + 6, 0) + sub
    names = {0: "Modified from Archivo, Copyright 2020 The Archivo Project Authors (https://github.com/Omnibus-Type/Archivo)", 1: "MCE Bubble", 2: "Regular",
             3: "MCEBubble-Regular;1.0", 4: "MCE Bubble", 5: "Version 1.0", 6: "MCEBubble-Regular",
             13: "This Font Software is licensed under the SIL Open Font License, Version 1.1.", 14: "https://openfontlicense.org"}
    recs, text = b"", b""
    for k, v in names.items():
        v = v.encode("utf-16-be"); recs += struct.pack(">HHHHHH", 3, 1, 0x409, k, len(v), len(text)); text += v
    os2 = struct.pack(">HhHHHhhhhhhhhhhh", 4, 560, 400, 5, 0, 600, 600, 0, 75, 600, 600, 0, 350, 50, 300, 0) + bytes(10) + struct.pack(">IIII", 7, 0, 0, 0) + b"MCE "
    os2 += struct.pack(">HHHhhhHH", 0x40, 0x21, max(c for c in cmap), asc, desc, 0, 1100, 350) + struct.pack(">II", 1, 0) + struct.pack(">hhHHH", 520, 690, 0, 32, 0)
    tables = {
        "OS/2": os2, "cmap": struct.pack(">HHHHI", 0, 1, 3, 1, 12) + sub, "glyf": data,
        "head": struct.pack(">IIIIHHqqhhhhHHhhh", 0x10000, 0x10000, 0, 0x5F0F3CF5, 3, UPM, 3880000000, 3880000000, *box, 0, 8, 2, 1, 0),
        "hhea": struct.pack(">IhhhHhhhhhhhhhhhH", 0x10000, asc, desc, 0, max(m[0] for m in metrics), min(m[1] for m in metrics), -60, box[2], 1, 0, 0, 0, 0, 0, 0, 0, n),
        "hmtx": b"".join(struct.pack(">Hh", *m) for m in metrics), "loca": struct.pack(">%dI" % (n + 1), *loca),
        "maxp": struct.pack(">IHHHHHHHHHHHHHH", 0x10000, n, max(g[2] for g in glyphs), 20, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0),
        "name": struct.pack(">HHH", 0, len(names), 6 + len(recs)) + recs + text, "post": struct.pack(">IIhhIIIII", 0x30000, 0, -100, 50, 0, 0, 0, 0, 0),
    }
    pad = lambda b: b + bytes(-len(b) % 4)
    total = lambda b: sum(struct.unpack(">%dI" % (len(pad(b)) // 4), pad(b))) & 0xFFFFFFFF
    k = len(tables); e = int(math.log2(k)); head = struct.pack(">IHHHH", 0x10000, k, 16 << e, e, 16 * k - (16 << e)); off = 12 + 16 * k; sfnt = b""
    for t, b in tables.items(): head += t.encode() + struct.pack(">III", total(b), off + len(sfnt), len(b)); sfnt += pad(b)
    adjust = (0xB1B0AFBA - total(head + sfnt)) & 0xFFFFFFFF
    tables["head"] = tables["head"][:8] + struct.pack(">I", adjust) + tables["head"][12:]
    # WOFF2 with untransformed tables.
    known = ["cmap", "head", "hhea", "hmtx", "maxp", "name", "OS/2", "post", "cvt ", "fpgm", "glyf", "loca"]
    def b128(v):
        o = [v & 127]; v >>= 7
        while v: o.insert(0, v & 127 | 128); v >>= 7
        return bytes(o)
    directory = b"".join(bytes([known.index(t) | (0xC0 if t in ("glyf", "loca") else 0)]) + b128(len(b)) for t, b in tables.items())
    body = subprocess.run(["node", "-e", "const z=require('zlib'),c=[];process.stdin.on('data',d=>c.push(d)).on('end',()=>process.stdout.write(z.brotliCompressSync(Buffer.concat(c))))"],
                          input=b"".join(tables.values()), capture_output=True, check=True).stdout
    size = 48 + len(directory) + len(body); fill = bytes(-size % 4)
    blob = struct.pack(">IIIHHIIHHIIIII", 0x774F4632, 0x10000, size + len(fill), k, 0, 12 + 16 * k + len(sfnt), len(body), 1, 0, 0, 0, 0, 0, 0) + directory + body + fill
    with open(OUT, "wb") as fh: fh.write(blob)
    print("%d glyphs, %d KB -> %s" % (n, len(blob) // 1024, os.path.relpath(OUT)))


if __name__ == "__main__":
    main()
