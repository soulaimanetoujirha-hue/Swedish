#!/usr/bin/env python3
"""Give every Swedish text in data.js a recorded voice clip.

    python3 build_data.py      # first: extract the book
    python3 build_audio.py     # then: add audio ids to data.js and synthesise missing clips

Voice: Piper "sv_SE-nst-medium" (CC BY 4.0, trained on the NST Swedish dataset, Språkbanken).
Clips are Ogg/Opus in audio/<id>.ogg; ids are hashes of the spoken text, so unchanged
texts are never synthesised twice.
"""
import json, re, html, hashlib, io, os, subprocess, sys, wave
from pathlib import Path
from multiprocessing import Pool

ROOT = Path(__file__).resolve().parent
AUDIO = ROOT / "audio"
VOICE = os.environ.get("PIPER_VOICE", str(Path.home() / ".cache/piper/sv_SE-nst-medium.onnx"))

strip = lambda h: html.unescape(re.sub(r"<[^>]+>", "", h or "")).strip()
SV_LIKE = re.compile(r"[åäöÅÄÖ]|\b(jag|det|är|och|hon|han|vi|de|en|ett|att|inte|på|i|du|har)\b", re.I)


def tts_text(t):
    t = strip(t)
    t = re.sub(r"\([^)]*\)", " ", t)
    t = re.sub(r"_{2,}|…|\.\.\.|→|✓|✗|★|\*", " ", t)
    t = re.sub(r"\s*/\s*", ", ", t).replace("·", ",").replace("–", ", ").replace("—", ", ")
    t = re.sub(r"\s+([,.!?])", r"\1", re.sub(r"\s+", " ", t)).replace("., ", ". ").replace("?, ", "? ").strip(" ,;")
    return t if re.search(r"[A-Za-zÅÄÖåäö]", t) else ""


ENGLISH = re.compile(r"\b(the|is|are|your|you|like|say|with|then|before|after|when|stays|lips|tongue|sound|word|which|this|that|use|used|after|only|not|about|than|more|very|it)\b", re.I)
SV_COLS = re.compile(r"swedish|svenska|infinitive|present|preterite|past|supine|perfect|singular|plural|definite|indefinite|form|ord|example|exempel|long|short|en-word|ett-word|imperative|adjective|noun|verb", re.I)


LABELS = {"expression", "adverb", "adjective", "preposition", "conjunction", "noun", "verb", "pronoun", "phrase", "vowel end", "consonant end",
          "irregular", "no change", "plural only", "uncountable", "abbreviation", "subjunction", "particle", "numeral", "interjection", "same", "—", "-"}


def swedish_part(cell):
    """Only the Swedish of a table cell: bold/italic parts if marked, else the cell if it is not English."""
    tagged = [m[1] for m in re.findall(r"(?:^|\s|>)<(b|i)>([^<]+)</\1>(?=$|\s|[,.;:)<])", cell)]
    txt = strip(cell)
    rest = strip(re.sub(r"<(b|i)>[^<]+</\1>", " ", cell))
    if tagged and re.search(r"[A-Za-z]{2,}", rest) and not SV_LIKE.search(rest):
        return ", ".join(strip(t) for t in tagged)
    if ENGLISH.search(txt) and not SV_LIKE.search(txt):
        return ""
    if re.match(r"^[a-z][a-z ,()/'-]*$", txt) and not SV_LIKE.search(txt) and len(txt.split()) <= 4 and re.search(r"\b(a|an|to|of|and|or)\b", txt):
        return ""   # short English gloss like "a weekend", "to come from"
    return txt


def say_text(it, sets):
    s = sets[it["set"]]
    if it["type"] == "cell":
        cols = s["cols"]
        use = [k for k, c in enumerate(cols) if not re.search(r"english|rule|meaning|note|group|how|tip|description", c, re.I)]
        parts = [swedish_part(it["cells"][k]) for k in use]
        pieces = [x.strip() for x in ", ".join(p for p in parts if p).split(",")]
        keep = [x for x in pieces if x and not x.startswith("-") and x.lower() not in LABELS and not (ENGLISH.search(x) and not SV_LIKE.search(x))]
        return ", ".join(keep)
    if it["type"] == "qa":
        a, q = strip(it["a"]), strip(it["q"])
        if a and SV_LIKE.search(a) and not ENGLISH.search(a): return a
        return q if SV_LIKE.search(q) and not ENGLISH.search(q) else ""
    return strip(it.get("sv") or it.get("right") or "")


def aid(text):
    return hashlib.sha1(text.encode()).hexdigest()[:12]


_voice = None
def _init():
    global _voice
    import warnings; warnings.filterwarnings("ignore")
    from piper import PiperVoice
    _voice = PiperVoice.load(VOICE)


def _synth(job):
    a, text = job
    out = AUDIO / f"{a}.ogg"
    if out.exists():
        return 0
    from piper.config import SynthesisConfig
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        _voice.synthesize_wav(text, w, syn_config=SynthesisConfig(length_scale=1.08, sentence_silence=0.3))
    tmp = out.with_suffix(".tmp.ogg")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "wav", "-i", "pipe:0", "-ac", "1", "-c:a", "libopus", "-b:a", "24k", "-application", "voip", str(tmp)],
                   input=buf.getvalue(), check=True)
    tmp.rename(out)
    return 1


def main():
    src = (ROOT / "data.js").read_text()
    data = json.loads(src[len("window.BOOK = "):].rstrip().rstrip(";"))
    jobs = {}
    for it in data["items"]:
        t = tts_text(say_text(it, data["sets"]))
        if t:
            it["au"] = aid(t); jobs[it["au"]] = t
        else:
            it.pop("au", None)
    for s in data["sets"].values():
        if s.get("text"):
            s["au"] = []
            for line in s["text"]:
                t = tts_text(line)
                a = aid(t) if t else ""
                s["au"].append(a)
                if t: jobs[a] = t
    (ROOT / "data.js").write_text("window.BOOK = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    AUDIO.mkdir(exist_ok=True)
    todo = [(a, t) for a, t in jobs.items() if not (AUDIO / f"{a}.ogg").exists()]
    print(f"{len(jobs)} clips needed, {len(todo)} to synthesise", flush=True)
    if "--ids-only" in sys.argv or not todo:
        return
    done = 0
    with Pool(int(os.environ.get("JOBS", "4")), initializer=_init) as pool:
        for n in pool.imap_unordered(_synth, todo, chunksize=8):
            done += 1
            if done % 250 == 0:
                print(f"  {done}/{len(todo)}", flush=True)
    keep = set(jobs)
    stale = [f for f in AUDIO.glob("*.ogg") if f.stem not in keep]
    for f in stale:
        f.unlink()
    print(f"done; removed {len(stale)} unused clips", flush=True)


if __name__ == "__main__":
    main()
