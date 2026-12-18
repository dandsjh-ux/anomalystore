# Cuts the 64 customer sprites (8 characters x 4 views x normal/anomaly) out of the two turnaround
# sheets (transparent background) and upscales them 4x with Real-ESRGAN (anime 6B model).
# Front views are kept at 4x (they fill the screen at the counter and in jump scares); the other
# views are saved at 2x. Output: assets/chars/<id>[_x]_<view>.webp + manifest.json
# Usage: python tools/cut_turnarounds.py <path to RealESRGAN_x4plus_anime_6B.pth> [debug_dir]
import sys, os, json
import numpy as np
import torch
from PIL import Image
from scipy import ndimage as ndi
from spandrel import ModelLoader

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'assets', 'chars')
os.makedirs(OUT, exist_ok=True)
MODEL = sys.argv[1]
DEBUG = sys.argv[2] if len(sys.argv) > 2 else None
model = ModelLoader().load_from_file(MODEL).eval()
torch.set_num_threads(max(1, os.cpu_count() - 1))

SHEETS = {'turn1': ['puppy', 'cat', 'fox', 'duck'], 'turn2': ['bear', 'frog', 'bat', 'sheep']}
VIEWS = ['front', 'q', 'side', 'back']


def upscale(arr):
    """arr: HxWx3 uint8 -> 4H x 4W x 3 uint8"""
    t = torch.from_numpy(arr).float().div(255).permute(2, 0, 1).unsqueeze(0)
    with torch.no_grad():
        o = model(t)
    return (o.squeeze(0).permute(1, 2, 0).clamp(0, 1).mul(255).round().byte().numpy())


def figure_boxes(a):
    fg = a[:, :, 3] > 20
    rows = fg.sum(1)
    bands, start = [], None
    for y in range(len(rows) + 1):
        on = y < len(rows) and rows[y] > 0
        if on and start is None:
            start = y
        if not on and start is not None:
            if y - start > 60:
                bands.append((start, y))
            start = None
    boxes = []
    for (y0, y1) in bands:
        cols = fg[y0:y1].sum(0)
        runs, s, gap = [], None, 0
        for x in range(len(cols) + 1):
            on = x < len(cols) and cols[x] > 0
            if on:
                if s is None:
                    s = x
                gap = 0
                e = x
            elif s is not None:
                gap += 1
                if gap > 8 or x == len(cols):
                    if e - s > 25:
                        runs.append((s, e + 1))
                    s = None
        boxes.append([(x0, y0, x1, y1) for (x0, x1) in runs])
    return boxes


manifest = {}
tiles = []
for sheet, ids in SHEETS.items():
    a = np.array(Image.open(os.path.join(ROOT, 'art', 'source', sheet + '.webp')).convert('RGBA'))
    rows = figure_boxes(a)
    assert len(rows) == 4, (sheet, len(rows))
    for r, boxes in enumerate(rows):
        assert len(boxes) == 8, (sheet, r, len(boxes), boxes)
        for i, (x0, y0, x1, y1) in enumerate(boxes):
            pad = 6
            crop = a[max(0, y0 - pad):y1 + pad, max(0, x0 - pad):x1 + pad].copy()
            al = crop[:, :, 3]
            # keep only the figure (drop stray bits of neighbouring labels)
            lab, n = ndi.label(al > 20)
            if n > 1:
                sizes = ndi.sum(al > 20, lab, range(1, n + 1))
                keep = [k + 1 for k, sz in enumerate(sizes) if sz >= max(sizes) * 0.02]
                al = np.where(np.isin(lab, keep) | (al <= 20), al, 0)
            # pad RGB outward from opaque pixels so upscaling has no dark/white halo
            solid = al > 200
            _, (iy, ix) = ndi.distance_transform_edt(~solid, return_indices=True)
            rgb = crop[:, :, :3][iy, ix]
            up_rgb = upscale(rgb)
            up_a = upscale(np.repeat(al[:, :, None], 3, axis=2)).mean(2)
            up_a = np.where(up_a < 10, 0, up_a).astype(np.uint8)
            img = Image.fromarray(np.dstack([up_rgb, up_a]), 'RGBA')
            img = img.crop(img.getbbox())
            name = ids[r] + ('_x' if i >= 4 else '') + '_' + VIEWS[i % 4]
            if VIEWS[i % 4] != 'front':
                img = img.resize((img.width // 2, img.height // 2), Image.LANCZOS)
            img.save(os.path.join(OUT, name + '.webp'), 'WEBP', quality=88, method=6)
            manifest[name] = [img.width, img.height]
            print(name, img.size, flush=True)
            if DEBUG:
                t = img.copy()
                t.thumbnail((240, 240))
                tiles.append(t)

with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
    json.dump(manifest, f, indent=0)

if DEBUG:
    os.makedirs(DEBUG, exist_ok=True)
    sheet = Image.new('RGB', (250 * 8, 250 * 8), (255, 0, 255))
    for k, t in enumerate(tiles):
        sheet.paste(t, ((k % 8) * 250 + 5, (k // 8) * 250 + 5), t)
    sheet.save(os.path.join(DEBUG, 'turn_sprites.png'))
