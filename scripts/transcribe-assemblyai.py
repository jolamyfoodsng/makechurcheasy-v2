#!/usr/bin/env python3
"""Transcribe video/audio files with AssemblyAI.

Usage: python3 scripts/transcribe-assemblyai.py OUT_DIR FILE [FILE...]
The key is read from desktop/.env (VITE_ASSEMBLYAI_API_KEYS) and never printed.
"""
import json, os, pathlib, subprocess, sys, tempfile, time, urllib.error, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
API = "https://api.assemblyai.com/v2"
TERMS = ["MakeChurchEazy", "Verse AI", "OBS", "OBS Studio", "EasyWorship", "lower third", "full screen"]


def load_key():
    for line in (ROOT / "desktop/.env").read_text().splitlines():
        if line.startswith("VITE_ASSEMBLYAI_API_KEYS="):
            key = line.split("=", 1)[1].strip().strip("\"'").split(",")[0].strip()
            if key:
                return key
    sys.exit("No AssemblyAI key in desktop/.env")


KEY = load_key()


def call(path, data=None, ctype="application/json"):
    req = urllib.request.Request(API + path, data=data, headers={"authorization": KEY, "content-type": ctype})
    try:
        with urllib.request.urlopen(req, timeout=600) as res:
            return json.load(res)
    except urllib.error.HTTPError as err:
        raise RuntimeError(f"AssemblyAI {err.code}: {err.read().decode()[:300]}")


def stamp(ms):
    m, s = divmod(int(ms // 1000), 60)
    return f"{m:02d}:{s:02d}"


def transcribe(src, out_dir):
    with tempfile.TemporaryDirectory() as tmp:
        audio = pathlib.Path(tmp) / "audio.mp3"
        subprocess.run(["ffmpeg", "-v", "error", "-i", str(src), "-vn", "-ac", "1", "-ar", "16000", "-b:a", "64k", str(audio)], check=True)
        url = call("/upload", audio.read_bytes(), "application/octet-stream")["upload_url"]
    body = {"audio_url": url, "speech_models": ["universal-3-pro", "universal-2"], "language_detection": True, "keyterms_prompt": TERMS}
    job = call("/transcript", json.dumps(body).encode())["id"]
    while True:
        t = call(f"/transcript/{job}")
        if t["status"] == "completed":
            break
        if t["status"] == "error":
            raise RuntimeError(t.get("error"))
        time.sleep(5)
    sentences = call(f"/transcript/{job}/sentences")["sentences"]
    week = next((p.name.strip() for p in src.parents if p.name.strip().upper().startswith("WEEK")), "")
    name = " - ".join(filter(None, [week, " ".join(src.stem.split())]))
    lines = [name, f"Length {stamp(t['audio_duration'] * 1000)} | AssemblyAI | Language {t.get('language_code') or 'unknown'}", ""]
    lines += [f"[{stamp(s['start'])}] {s['text']}" for s in sentences]
    (out_dir / f"{name}.txt").write_text("\n".join(lines) + "\n")
    print("done:", name, len(sentences), "sentences", flush=True)


if __name__ == "__main__":
    out = pathlib.Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    failed = 0
    for f in sys.argv[2:]:
        try:
            transcribe(pathlib.Path(f), out)
        except Exception as err:
            failed += 1
            print("FAILED:", f, err, flush=True)
    sys.exit(1 if failed else 0)
