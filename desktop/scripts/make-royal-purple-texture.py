"""Royal purple woven-paper backdrop with soft light streaks for the Royal Purple theme (original artwork).

Usage: python3 make-royal-purple-texture.py OUT.png [WIDTH HEIGHT]
  Full screen: 1920 1080 (default). Lower-third band: 1920 280.
Then: cwebp -q 84 OUT.png -o public/theme-backgrounds/<name>.webp"""
import sys
import numpy as np
from PIL import Image, ImageFilter

OUT = sys.argv[1] if len(sys.argv) > 1 else "royal-purple.png"
W = int(sys.argv[2]) if len(sys.argv) > 3 else 1920
H = int(sys.argv[3]) if len(sys.argv) > 3 else 1080
rng = np.random.default_rng(21)

ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
u, v = xs / W, ys / H

# Base: rich violet, lit from the middle, deeper at the corners.
light = np.exp(-(((u - 0.45) / 0.6) ** 2 + ((v - 0.45) / 0.75) ** 2))[..., None]
img = np.array([50, 4, 84], np.float32) + light * (np.array([96, 16, 146], np.float32) - np.array([50, 4, 84], np.float32))

# Weave: two crossed, blurred noise fields read as fine textured paper.
def grain(sx, sy):
    small = rng.random((max(2, H // sy), max(2, W // sx))).astype(np.float32)
    big = Image.fromarray((small * 255).astype(np.uint8)).resize((W, H), Image.BICUBIC)
    return np.asarray(big, np.float32) / 255 - 0.5

weave = grain(7, 2) + grain(2, 7) + 0.6 * grain(2, 2)
img *= (1 + 0.13 * weave)[..., None]

def streak(cx, cy, angle, length, width, colour, strength):
    """A soft slanted bar of light; position and size are in pixels of a 1080-high frame."""
    global img
    k = max(H, 540) / 1080
    a = np.radians(angle)
    dx, dy = xs - cx * W, ys - cy * H
    along = dx * np.cos(a) + dy * np.sin(a)
    across = -dx * np.sin(a) + dy * np.cos(a)
    m = np.exp(-(along / (length * k)) ** 2 - (across / (width * k)) ** 2)[..., None] * strength
    img = img * (1 - m) + np.array(colour, np.float32) * m

# Top-left flare: pink, coral and blue ribbons.
streak(0.00, 0.14, 33, 250, 26, (255, 74, 150), 0.95)
streak(0.00, 0.19, 33, 200, 20, (255, 140, 80), 0.75)
streak(0.015, 0.09, 33, 230, 30, (60, 110, 255), 0.80)
# Right edge glow.
streak(1.00, 0.70, -58, 260, 34, (255, 90, 130), 0.75)
streak(0.99, 0.76, -58, 220, 30, (255, 170, 70), 0.55)
streak(1.00, 0.62, -58, 240, 40, (90, 90, 255), 0.55)

Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(OUT)
