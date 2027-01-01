#!/usr/bin/env python3
"""Render 18's pre-recorded tour-guide narration with Kokoro-82M (kokoro-onnx).

Usage (from the repo root):
  python tools/render_voice.py            # render missing/changed clips only
  python tools/render_voice.py --force    # re-render everything
  python tools/render_voice.py --dry-run  # just print the narration texts
  python tools/render_voice.py --voice af_heart   # swap voice (re-renders all clips)
  python tools/render_voice.py --voice af_bella --only greeting,pin:marque --out /tmp/sample

Needs: kokoro-onnx, soundfile, numpy, ffmpeg, node. Model files (kokoro-v1.0.onnx,
voices-v1.0.bin) are looked up in $KOKORO_DIR, ./tools/kokoro-models or
/workspace/vrm-voice-work.

Pin narration text mirrors assets/guide/tour-guide.js: name + ". " + vibe (+ note),
skipping "Booking / Timing" lines. Each pin clip is keyed by pin id and tagged with a
hash of its spoken text, so edited pins are re-rendered and unchanged ones skipped.
Output: assets/guide/voice/*.mp3 (mono, 64 kbps) + manifest.json.
"""
import argparse, hashlib, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "guide", "voice")
VOICE = "af_heart"
SPEED = 0.88
PITCH = 0.944

GREETING_KEY = "greeting"
POUT_KEY = "pout"
POUT = "Hello? You forgot about me already?"
GREETING = "Hey babe, it's 18. Tap a pin... I'll tell you everything. Don't make me wait."
LEAD_INS = [
    "Ooh, good choice babe.",
    "I knew you'd click this one.",
    "Alright, listen up babe.",
    "Mmm, you've got taste.",
    "Pay attention, babe.",
    "Oh, we're definitely hitting this.",
]
QUOTES = ('"', "'", chr(96))


def slice_object(s, start):
    depth, q, i = 0, None, start
    while i < len(s):
        c = s[i]
        if q:
            if c == "\\":
                i += 2
                continue
            if c == q:
                q = None
        elif c in QUOTES:
            q = c
        elif c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return s[start:i + 1]
        i += 1
    return None


def load_places():
    html = open(os.path.join(ROOT, "index.html"), encoding="utf8").read()
    places, seen = [], set()
    for m in re.finditer(r'\{id:"([^"]+)"', html):
        obj = slice_object(html, m.start())
        if not obj or not re.search(r"\blat:", obj) or not re.search(r"\bname:", obj):
            continue
        js = "console.log(JSON.stringify((" + obj + ")))"
        v = json.loads(subprocess.check_output(["node", "-e", js], text=True))
        if v["id"] in seen:
            continue
        seen.add(v["id"])
        places.append(v)
    return places


def pin_text(p):
    parts = [p["name"].rstrip(".") + "."]
    for key in ("vibe", "note"):
        t = (p.get(key) or "").strip()
        if t and not re.match(r"^Booking\s*/\s*Timing", t, re.I) and not (key == "note" and re.match(r"^Open ", t)):
            parts.append(t)
    return " ".join(parts)


ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()


def num_words(n):
    n = int(n)
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + ("" if n % 10 == 0 else "-" + ONES[n % 10])
    if n < 1000:
        return ONES[n // 100] + " hundred" + ("" if n % 100 == 0 else " and " + num_words(n % 100))
    if n < 1_000_000:
        return num_words(n // 1000) + " thousand" + ("" if n % 1000 == 0 else " " + num_words(n % 1000))
    return str(n)


def money(amount, unit):
    amount = amount.replace(",", "")
    if "." in amount:
        whole, frac = amount.split(".", 1)
        return num_words(whole) + " " + unit + " " + frac
    return num_words(amount) + " " + unit


def clean(t):
    t = re.sub(r"https?://\S+", "", t)
    t = re.sub(r"\s*\([\uAC00-\uD7AF\s]+\)", "", t)
    t = re.sub(r"[\uAC00-\uD7AF]+", "", t)
    t = re.sub(r"\u00a5\s*([\d,]+(?:\.\d+)?)", lambda m: money(m.group(1), "yen"), t)
    t = re.sub(r"\u20a9\s*([\d,]+(?:\.\d+)?)", lambda m: money(m.group(1), "won"), t)
    t = re.sub(r"\$\s*([\d,]+(?:\.\d+)?)", lambda m: money(m.group(1), "dollars"), t)
    t = t.replace("\u00a5", " yen").replace("\u20a9", " won").replace("$", " dollars")
    t = re.sub(r"(\d(?:\.\d)?)\s*\u2605", r"\1 stars", t)
    t = t.replace("\u2605", " stars")
    t = t.replace("\u2192", " to ").replace("->", " to ")
    t = t.replace("\u00b7", ", ").replace("\u2022", ", ")
    t = t.replace("\u2014", ", ")
    t = re.sub(r"(?<=\d)\u2013(?=\d)", " to ", t)
    t = re.sub(r"(?:AM|PM|\d)\s*\u2013|\u2013\s*(?:\d|\w+\s*(?:AM|PM))", lambda m: m.group(0).replace("\u2013", " to "), t)
    t = t.replace("\u2013", ", ")
    t = t.replace("&", " and ")
    t = t.replace("\u00d7", " by ").replace("\u00b2", " squared")
    t = re.sub(r"~\s*", "about ", t)
    t = t.replace("+", " plus ").replace("[", " ").replace("]", " ")
    t = t.replace("24/7", "twenty four seven")
    t = re.sub(r"(?<=\w)\s*/\s*(?=night\b|adult\b|person\b)", " per ", t)
    t = re.sub(r"\bw/\s*", "with ", t)
    t = re.sub(r"(?<=\w)\s*/\s*(?=\w)", ", ", t).replace("/", ", ")
    t = t.replace("\u2019", "'")
    t = re.sub(r"\bDL(\d{3,4})\b", lambda m: "D L " + " ".join(m.group(1)), t)
    t = re.sub(r"\s+", " ", t)
    t = re.sub(r"\s+([.;:!?])", r"\1", t)
    t = re.sub(r"\s+,", ",", t)
    t = re.sub(r"(,\s*)+", ", ", t)
    return t.strip()


def h(text):
    return hashlib.sha1((VOICE + "|" + str(SPEED) + "|" + str(PITCH) + "|" + text).encode("utf8")).hexdigest()[:12]


def find_models():
    for d in [os.environ.get("KOKORO_DIR"), os.path.join(ROOT, "tools", "kokoro-models"), "/workspace/vrm-voice-work"]:
        if d and os.path.exists(os.path.join(d, "kokoro-v1.0.onnx")):
            return os.path.join(d, "kokoro-v1.0.onnx"), os.path.join(d, "voices-v1.0.bin")
    sys.exit("Kokoro model files not found; set KOKORO_DIR")


def main():
    global VOICE, SPEED, OUT
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--voice", default=VOICE, help="Kokoro voice, e.g. af_heart, af_bella, af_nicole")
    ap.add_argument("--speed", type=float, default=SPEED)
    ap.add_argument("--only", default="", help="comma-separated clip keys to render, e.g. greeting,pin:marque")
    ap.add_argument("--out", default="", help="output dir (default assets/guide/voice); use for samples")
    ap.add_argument("--workers", type=int, default=1, help="parallel worker processes")
    args = ap.parse_args()
    VOICE = args.voice
    SPEED = args.speed
    if args.out:
        OUT = os.path.abspath(args.out)

    jobs = [(GREETING_KEY, "greeting.mp3", GREETING), (POUT_KEY, "pout.mp3", POUT)]
    jobs += [("lead%d" % i, "lead%d.mp3" % i, t) for i, t in enumerate(LEAD_INS)]
    places = load_places()
    for p in places:
        pid = re.sub(r"[^A-Za-z0-9_-]", "_", p["id"])
        jobs.append(("pin:" + p["id"], "pin-%s.mp3" % pid, pin_text(p)))

    manifest_path = os.path.join(OUT, "manifest.json")
    old = {}
    if os.path.exists(manifest_path):
        old = json.load(open(manifest_path, encoding="utf8")).get("clips", {})

    os.makedirs(OUT, exist_ok=True)
    clips, rendered, kokoro = {}, 0, None
    only = set(x.strip() for x in args.only.split(",") if x.strip())
    for key, fname, raw in jobs:
        if only and key not in only:
            continue
        spoken = clean(raw)
        digest = h(spoken)
        path = os.path.join(OUT, fname)
        clips[key] = {"file": fname, "hash": digest, "text": spoken}
        if args.dry_run:
            print(key + ": " + spoken)
            continue
        if not args.force and os.path.exists(path) and old.get(key, {}).get("hash") == digest:
            continue
        import numpy as np, soundfile as sf
        if kokoro is None:
            from kokoro_onnx import Kokoro
            kokoro = Kokoro(*find_models())
        samples, sr = kokoro.create(spoken, voice=VOICE, speed=SPEED, lang="en-us")
        idx = np.where(np.abs(samples) > 0.01)[0]
        if len(idx):
            a = max(0, idx[0] - int(sr * 0.05))
            b = min(len(samples), idx[-1] + int(sr * 0.15))
            samples = samples[a:b]
        peak = float(np.max(np.abs(samples))) or 1.0
        samples = samples * min(1.0, 0.89 / peak)
        wav = path + ".wav"
        sf.write(wav, samples, sr)
        af = "asetrate=24000*%.4f,aresample=24000,atempo=%.6f" % (PITCH, 1.0 / PITCH)
        subprocess.check_call(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-af", af, "-ac", "1", "-ar", "24000",
                               "-codec:a", "libmp3lame", "-b:a", "64k", path])
        os.remove(wav)
        rendered += 1
        print("rendered", fname, "%.1fs" % (len(samples) / sr), flush=True)

    if args.dry_run:
        return
    if only:
        print("partial render done")
        return
    keep = set(c["file"] for c in clips.values())
    for f in os.listdir(OUT):
        if f.endswith(".mp3") and f not in keep:
            os.remove(os.path.join(OUT, f))
    manifest = {
        "voice": VOICE, "speed": SPEED, "format": "mp3 mono 24kHz 64kbps",
        "greeting": GREETING_KEY, "pout": POUT_KEY,
        "leadIns": ["lead%d" % i for i in range(len(LEAD_INS))],
        "pins": dict((p["id"], "pin:" + p["id"]) for p in places),
        "clips": clips,
    }
    json.dump(manifest, open(manifest_path, "w", encoding="utf8"), ensure_ascii=False, indent=1)
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT) if f.endswith(".mp3"))
    print("clips: %d (rendered %d), total mp3 %.2f MB" % (len(clips), rendered, total / 1024 / 1024))


if __name__ == "__main__":
    main()
