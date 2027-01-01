#!/usr/bin/env python3
"""Search the Open UI library (github.com/21ar/open-ui) and fetch references.

  openui.py search "bottom sheet" [--section shots] [--app Linear] [--limit 8]
  openui.py get CODE [CODE ...] --out DIR [--no-video]
  openui.py tags

Only the metadata is cached (~/.cache/openui-inspiration, refreshed weekly).
"""
import argparse
import json
import math
import re
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from pathlib import Path

RAW = "https://raw.githubusercontent.com/21ar/open-ui/main/"
WEB = "https://github.com/21ar/open-ui/blob/main/"
SECTIONS = ("shots", "appsites", "motion")
CACHE = Path.home() / ".cache" / "openui-inspiration" / "index.json"
MAX_AGE = 7 * 24 * 3600
IMAGE_TYPES = {".png", ".jpg", ".jpeg", ".webp", ".gif"}


def download(path):
    request = urllib.request.Request(
        RAW + urllib.parse.quote(path), headers={"User-Agent": "openui-inspiration"}
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def build_index():
    entries = []
    for section in SECTIONS:
        for record in json.loads(download(f"library/index/{section}.json")):
            fields = record.get("fields") or {}
            entries.append({
                "code": record["reference_code"],
                "section": section,
                "title": record.get("title") or "",
                "app": record.get("app") or "",
                "category": record.get("Category") or "",
                "tags": (record.get("Interaction") or []) + (record.get("motion_tags") or []),
                "short": fields.get("Short Description") or "",
                "long": fields.get("Long Description") or "",
                "media": [m["file"] for m in record.get("media") or [] if m.get("file")],
            })
    return entries


def load_index():
    if CACHE.exists() and time.time() - CACHE.stat().st_mtime < MAX_AGE:
        return json.loads(CACHE.read_text())
    try:
        entries = build_index()
    except (urllib.error.URLError, TimeoutError, KeyError, ValueError) as error:
        if CACHE.exists():
            print(f"Could not refresh Open UI ({error}); using the saved index.", file=sys.stderr)
            return json.loads(CACHE.read_text())
        sys.exit(f"Could not load Open UI: {error}")
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    temporary = CACHE.with_suffix(".tmp")
    temporary.write_text(json.dumps(entries))
    temporary.replace(CACHE)
    return entries


def words(text):
    # Drop a plural "s" so "settings" and "setting" match.
    found = re.findall(r"[a-z0-9]+", text.lower())
    return [w[:-1] if len(w) > 3 and w.endswith("s") and not w.endswith("ss") else w for w in found]


def word_points(entry, query):
    weighted = (
        (5, set(words(entry["title"]))),
        (4, set(words(" ".join(entry["tags"])))),
        (3, set(words(entry["app"] + " " + entry["category"]))),
        (2, set(words(entry["short"]))),
        (1, set(words(entry["long"]))),
    )
    return [sum(weight for weight, found in weighted if word in found) for word in query]


def rank(entries, query):
    rows = [(word_points(entry, query), entry) for entry in entries]
    # A rare word ("upload") says more about the request than a common one ("button").
    rarity = [
        math.log(1 + len(rows) / (1 + sum(points[i] > 0 for points, _ in rows)))
        for i in range(len(query))
    ]
    results = []
    for points, entry in rows:
        covered = sum(r for p, r in zip(points, rarity) if p) / sum(rarity)
        total = sum(p * r for p, r in zip(points, rarity)) * covered**2
        if total:
            results.append((total, entry))
    return sorted(results, key=lambda item: -item[0])


def search(args):
    query = list(dict.fromkeys(words(args.query)))
    if not query:
        sys.exit("Give at least one word to search for.")
    entries = [
        entry for entry in load_index()
        if (not args.section or entry["section"] == args.section)
        and (not args.app or entry["app"].lower() == args.app.lower())
    ]
    results = rank(entries, query) if entries else []
    if not results:
        sys.exit("No matches. Try fewer or broader words, or run: openui.py tags")
    for _, entry in results[: args.limit]:
        print(f"{entry['code']}  {entry['title']}  [{entry['section']}; {entry['app']}]")
        print(f"    {entry['short'] or entry['long'][:200]}")
        if entry["tags"]:
            print(f"    Tags: {', '.join(entry['tags'])}")
    print(f"\n{len(results)} matches, showing {min(args.limit, len(results))}.")


def frame_sheet(video):
    """Lay 12 evenly spaced frames out in one image, since stills often show an empty first frame."""
    if not (shutil.which("ffmpeg") and shutil.which("ffprobe")):
        print("  ffmpeg is not installed, so no frame sheet was made.", file=sys.stderr)
        return
    sheet = video.with_name(video.stem + "-frames.png")
    try:
        seconds = float(subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(video)],
            capture_output=True, text=True, check=True,
        ).stdout)
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", str(video), "-vf",
             f"fps=12/{seconds},scale=480:-2,tile=4x3", "-frames:v", "1", str(sheet)],
            check=True,
        )
    except (subprocess.CalledProcessError, ValueError) as error:
        print(f"  Could not make a frame sheet: {error}", file=sys.stderr)
        return
    print(f"  Saved: {sheet}  (12 frames, left to right, over {seconds:.1f}s)")


def get(args):
    by_code = {entry["code"]: entry for entry in load_index()}
    failed = False
    for code in args.codes:
        entry = by_code.get(code)
        if not entry:
            print(f"{code}: not in Open UI", file=sys.stderr)
            failed = True
            continue
        folder = Path(args.out) / code
        folder.mkdir(parents=True, exist_ok=True)
        guide = f"guides/references/{code}/DESIGN.md"
        print(f"{entry['title']}\n  Link: {WEB}{guide}")
        wanted = [(guide, "DESIGN.md")]
        for number, file in enumerate(entry["media"]):
            suffix = Path(file).suffix.lower()
            if suffix in IMAGE_TYPES or (not args.no_video and suffix == ".mp4"):
                wanted.append((f"library/{file}", f"media-{number}{suffix}"))
        for source, name in wanted:
            try:
                (folder / name).write_bytes(download(source))
                print(f"  Saved: {folder / name}")
                if name.endswith(".mp4"):
                    frame_sheet(folder / name)
            except (urllib.error.URLError, TimeoutError) as error:
                print(f"  Failed: {source} ({error})", file=sys.stderr)
                failed = True
    if failed:
        sys.exit(1)


def tags(_args):
    counts = Counter(tag for entry in load_index() for tag in entry["tags"])
    print(", ".join(f"{tag} ({count})" for tag, count in counts.most_common()))


def main():
    parser = argparse.ArgumentParser(description="Search Open UI for design references.")
    commands = parser.add_subparsers(required=True)
    command = commands.add_parser("search")
    command.add_argument("query")
    command.add_argument("--section", choices=SECTIONS)
    command.add_argument("--app")
    command.add_argument("--limit", type=int, default=8)
    command.set_defaults(run=search)
    command = commands.add_parser("get")
    command.add_argument("codes", nargs="+")
    command.add_argument("--out", required=True)
    command.add_argument("--no-video", action="store_true", help="skip recordings")
    command.set_defaults(run=get)
    command = commands.add_parser("tags")
    command.set_defaults(run=tags)
    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
