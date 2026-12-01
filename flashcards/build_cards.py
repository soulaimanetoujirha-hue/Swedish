#!/usr/bin/env python3
"""Extract flashcards from the workbook into cards.js (loaded by the app).

Cards come from every vocabulary table (a table whose header has a Swedish and an English column)
and every **Expressions:** line, grouped by day; plus the topic tables of vocabulary_reference.md.
Card ids are stable hashes, so progress saved in the app survives a rebuild.
"""
import re, json, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RES = ROOT.parent / "swedish_b1_resources"


def clean(s):
    s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)
    s = s.replace("**", "").replace("*", "").replace("`", "")
    s = re.sub(r"<[^>]+>", "", s)
    s = s.replace("🟦", "").replace("🟨", "")
    return re.sub(r"\s+", " ", s).strip()


def cid(*parts):
    return hashlib.sha1("|".join(parts).encode()).hexdigest()[:10]


def tables(md):
    """Yield (header_cells, rows) for every pipe table."""
    lines = md.split("\n")
    i = 0
    while i < len(lines) - 1:
        if lines[i].startswith("|") and re.match(r"^\|[\s:|-]+\|\s*$", lines[i + 1]):
            head = [c.strip() for c in lines[i].strip().strip("|").split("|")]
            rows, j = [], i + 2
            while j < len(lines) and lines[j].startswith("|"):
                rows.append([c.strip() for c in lines[j].strip().strip("|").split("|")])
                j += 1
            yield head, rows
            i = j
        else:
            i += 1


def cards_from_tables(md, deck, day, week):
    out = []
    for head, rows in tables(md):
        h = [clean(x).lower() for x in head]
        pairs = [(k, k + 1) for k in range(len(h) - 1) if h[k] == "swedish" and h[k + 1] == "english"]
        if not pairs and "swedish" in h and "english" in h:
            pairs = [(h.index("swedish"), h.index("english"))]
        if not pairs:
            continue
        extra = None
        for name in ("forms", "grammar", "note", "example"):
            if name in h:
                extra = h.index(name)
        for r in rows:
            for si, ei in pairs:
                if max(si, ei) >= len(r):
                    continue
                sv, en = clean(r[si]), clean(r[ei])
                if not sv or not en or sv in ("—", "-"):
                    continue
                forms = clean(r[extra]) if (extra is not None and extra < len(r) and len(pairs) == 1) else ""
                if forms in ("—", "-"):
                    forms = ""
                out.append({"id": cid(deck, sv, en), "deck": deck, "day": day, "week": week,
                            "sv": sv, "en": en, "forms": forms, "type": "word"})
    for m in re.finditer(r"^\*\*Expressions:?\*\*:?\s*(.+)$", md, re.M):
        for ph in re.split(r"\s+·\s+", m.group(1)):
            ph = clean(ph)
            if len(ph) > 2:
                out.append({"id": cid(deck, "expr", ph), "deck": deck, "day": day, "week": week,
                            "sv": ph, "en": "", "forms": "", "type": "phrase"})
    return out


def main():
    cards, decks = [], []
    for n in range(1, 17):
        txt = (RES / f"week_{n:02d}.md").read_text()
        body = txt.split('<a id="answer-key', 1)[0]
        for m in re.finditer(r'<a id="day-(\d+)"></a>\s*\n## Day \d+ — (.+?)\n(.*?)(?=<a id="day-|\Z)', body, re.S):
            d, title, sec = int(m.group(1)), clean(m.group(2)), m.group(3)
            sec = re.sub(r"<details>.*?</details>", "", sec, flags=re.S)
            cs = cards_from_tables(sec, f"day-{d}", d, n)
            cards += cs
            decks.append({"id": f"day-{d}", "label": f"Day {d}", "title": title, "week": n, "day": d, "count": len(cs)})
    ref = (RES / "vocabulary_reference.md").read_text()
    for m in re.finditer(r"^## ([A-Z])\. (.+?)\n(.*?)(?=^## |\Z)", ref, re.S | re.M):
        key = f"ref-{m.group(1)}"
        cs = cards_from_tables(m.group(3), key, 0, 0)
        cards += cs
        decks.append({"id": key, "label": f"Topic {m.group(1)}", "title": clean(m.group(2)), "week": 0, "day": 0, "count": len(cs)})
    seen, uniq = set(), []
    for c in cards:
        if c["id"] not in seen:
            seen.add(c["id"]); uniq.append(c)
    data = {"cards": uniq, "decks": decks}
    (ROOT / "cards.js").write_text("window.BOOK = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    w = sum(1 for c in uniq if c["type"] == "word"); p = len(uniq) - w
    print(f"{len(uniq)} cards ({w} words, {p} phrases) in {len(decks)} decks")


if __name__ == "__main__":
    main()
