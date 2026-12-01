#!/usr/bin/env python3
"""Turn the workbook into training data for the app (data.js).

For every day and block it extracts trainable "sets":
  table     — any learnable table (one cell is hidden at training time)
  exercise  — numbered exercises, joined with their answers from the week's answer key
  examples  — example sentences (bold words become gaps)
  mistakes  — "✗ wrong → ✓ right" lines (find and fix the mistake)
  story     — reading text + translation, with its comprehension questions
  listening — transcript + questions
  phrases   — expressions to listen to and repeat
Item ids are stable hashes, so progress in the app survives rebuilds.
"""
import re, json, hashlib, html, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RES = ROOT.parent / "swedish_b1_resources"
KINDS = ["grammar", "reading", "listening", "speaking", "writing", "revision"]
SKIP_HEAD = re.compile(r"\b(time|minutes|min|block|date|score|points|criterion|day|week|activity|task|grade|level|part|skill|area)\b", re.I)


def hid(*p):
    return hashlib.sha1("|".join(p).encode()).hexdigest()[:10]


def inline(s):
    """markdown inline → small safe HTML."""
    s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", s)
    s = s.replace("🟦", "").replace("🟨", "").replace("⚠️", "!").replace("️", "")
    s = html.escape(s, quote=False)
    s = re.sub(r"\*\*\*(.+?)\*\*\*", r"<b><i>\1</i></b>", s)
    s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
    s = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"<i>\1</i>", s)
    s = s.replace("`", "")
    return re.sub(r"\s+", " ", s).strip()


def plain(s):
    s = re.sub(r"<[^>]+>", "", inline(s))
    return html.unescape(s).strip()


def split_numbered(text, dotted=True):
    """'head 1. a 2. b' → (head, [(n, a), (n, b)]) using sequential numbers."""
    pat = r"(^|\s)(\d{1,2})\.\s" if dotted else r"(^|\s)(\d{1,2})\s"
    m = re.search(pat, text)
    if not m:
        return text, []
    start = int(m.group(2)); head = text[:m.start()].strip(); rest = text[m.end():]
    items, n = [], start + 1
    while True:
        m2 = re.search(rf"\s{n}\.\s" if dotted else rf"\s{n}\s", rest)
        if not m2:
            items.append((n - 1, rest.strip())); break
        items.append((n - 1, rest[:m2.start()].strip())); rest = rest[m2.end():]; n += 1
    return head, items


def tables(md):
    lines = md.split("\n"); i = 0
    while i < len(lines) - 1:
        if lines[i].startswith("|") and re.match(r"^\|[\s:|-]+\|\s*$", lines[i + 1]):
            head = [c.strip() for c in lines[i].strip().strip("|").split("|")]
            rows, j = [], i + 2
            while j < len(lines) and lines[j].startswith("|"):
                rows.append([c.strip() for c in lines[j].strip().strip("|").split("|")]); j += 1
            yield head, rows
            i = j
        else:
            i += 1


def parse_keys(keytxt):
    """'**A:** 1 x 2 y' lines → {label: {n: answer}} and raw text per label."""
    out, raw = {}, {}
    for m in re.finditer(r"^\*\*(.+?):?\*\*:?\s*(.+)$", keytxt, re.M):
        label = m.group(1).strip().rstrip(":").strip()
        body = m.group(2).strip()
        raw[label] = body
        _, items = split_numbered(" " + body, dotted=False)
        if len(items) >= 2 or (items and items[0][0] == 1):
            out[label] = {n: a.strip().rstrip("·").strip() for n, a in items}
    return out, raw


def key_label(label, kind):
    l = plain(label)
    m = re.match(r"^Exercise\s+([A-Z]\d?)\b", l, re.I)
    if m: return [m.group(1).upper()]
    m = re.match(r"^([A-H])\.\s", l)
    if m: return [m.group(1)]
    if re.match(r"^Translation\s*→\s*Swedish", l, re.I): return ["→Swedish"]
    if re.match(r"^Translation\s*→\s*English", l, re.I): return ["→English"]
    if re.match(r"^Comprehension", l, re.I): return ["Reading", "Comprehension"]
    if re.match(r"^Questions", l, re.I): return ["Listening"] if kind == "listening" else ["Reading", "Listening"]
    if re.match(r"^Knowledge check", l, re.I): return ["Knowledge check"]
    if re.match(r"^Open questions", l, re.I): return ["Open questions", "Reading"]
    if re.match(r"^Vocabulary", l, re.I): return ["Vocabulary"]
    return []


def check_mode(ans):
    a = re.sub(r"\(.*?\)", "", ans).strip()
    return "type" if len(a) <= 34 and len(a.split()) <= 5 else "self"


class Builder:
    def __init__(self):
        self.weeks, self.days, self.sets, self.items = [], {}, {}, []

    def add_set(self, d, block, kind, title, extra=None):
        self.counter = getattr(self, "counter", 0) + 1
        sid = f"d{d}-b{block}-{self.counter}"
        s = {"id": sid, "day": d, "block": block, "kind": kind, "title": title, "items": []}
        if extra: s.update(extra)
        self.sets[sid] = s
        return s

    def add_item(self, s, it):
        it["id"] = hid(str(s["day"]), it["type"], json.dumps({k: v for k, v in it.items() if k not in ("id",)}, ensure_ascii=False))
        it["set"] = s["id"]
        if it["id"] in {x["id"] for x in self.items[-400:]}:
            return
        self.items.append(it); s["items"].append(it["id"])

    # ---------------------------------------------------------------- per block
    def block(self, d, bnum, kind, md, keys, rawkeys):
        md = re.sub(r"(?<=\S)\n(\*\*)", r"\n\n\1", md)
        md = re.sub(r"(?<=\S)\n(Questions[^:\n]{0,30}:)", r"\n\n\1", md)
        md = re.sub(r"^- (\*\*Knowledge check:\*\*.*)$", r"\n\1\n", md, flags=re.M)
        details = {}
        def det(m):
            k = f"@@DET{len(details)}@@"; details[k] = (m.group(1).strip(), m.group(2).strip()); return f"\n\n{k}\n\n"
        md = re.sub(r"<details>\s*<summary>(.*?)</summary>(.*?)</details>", det, md, flags=re.S)
        paras = [p.strip() for p in re.split(r"\n\s*\n", md) if p.strip()]
        i = 0
        while i < len(paras):
            p = paras[i]
            one = " ".join(p.split("\n"))
            # tables
            if p.startswith("|"):
                for head, rows in tables(p):
                    self.table(d, bnum, head, rows)
                i += 1; continue
            # story: Text: title + blockquote (+ translation details)
            mt = re.match(r"^\*\*(?:Text|Story)[:\s]+(.+?)\*\*(.*)$", one)
            if mt and i + 1 < len(paras) and paras[i + 1].startswith(">"):
                text = [inline(l.lstrip("> ").strip()) for l in paras[i + 1].split("\n") if l.strip(">").strip()]
                tr = ""
                if i + 2 < len(paras) and paras[i + 2] in details:
                    tr = "\n".join(inline(l.lstrip("> ").strip()) for l in details[paras[i + 2]][1].split("\n") if l.strip(">").strip())
                self.add_set(d, bnum, "story", plain(mt.group(1)), {"text": text, "translation": tr})
                i += 2; continue
            # listening transcript
            if p in details:
                title, body = details[p]
                if re.search(r"transcript", title, re.I):
                    text = [inline(l.lstrip("> ").strip()) for l in body.split("\n") if l.strip(">").strip()]
                    prev = paras[i - 1] if i else ""
                    name = re.search(r"Transcript\s*[—-]\s*\"?([^\"(]+)", plain(prev))
                    self.add_set(d, bnum, "listening", name.group(1).strip() if name else "Transcript", {"text": text})
                i += 1; continue
            # common mistakes
            if re.match(r"^\*\*Common mistakes", p):
                body = one
                if i + 1 < len(paras) and re.match(r"^(\d+\.|-)\s", paras[i + 1]) and len(re.sub(r"\*\*Common mistakes[^*]*\*\*", "", one).strip()) < 3:
                    body += " " + " ".join(paras[i + 1].split("\n")); i += 1
                self.mistakes(d, bnum, body)
                i += 1; continue
            # examples list
            if re.match(r"^\*\*Examples\*\*", p):
                lines = p.split("\n")[1:]
                if not lines and i + 1 < len(paras):
                    lines = paras[i + 1].split("\n"); i += 1
                self.examples(d, bnum, lines)
                i += 1; continue
            # expressions
            me = re.match(r"^\*\*Expressions:?\*\*:?\s*(.+)$", one)
            if me:
                s = self.add_set(d, bnum, "phrases", "Expressions")
                for ph in re.split(r"\s+·\s+", me.group(1)):
                    if plain(ph): self.add_item(s, {"type": "phrase", "sv": inline(ph)})
                i += 1; continue
            # exercises
            ml = re.match(r"^\*\*(.+?)\*\*(.*)$", one) or re.match(r"^(Questions[^:]{0,30}:)(.*)$", one)
            if ml:
                labels = key_label(ml.group(1), kind)
                if labels:
                    head, items = split_numbered(one)
                    if len(items) < 2 and i + 1 < len(paras) and re.match(r"^\d+\.\s", paras[i + 1]):
                        head2, items = split_numbered(" ".join(paras[i + 1].split("\n")))
                        head = one; i += 1
                    if len(items) >= 2:
                        ans = next((keys[l] for l in labels + [kind.capitalize(), self.bname] if l in keys), {})
                        self.exercise(d, bnum, head, items, ans)
            i += 1
        stories = [x for x in self.sets.values() if x["day"] == d and x["block"] == bnum and x["kind"] == "story" and not x.get("translation")]
        trs = [v[1] for v in details.values() if re.search(r"english|translation", v[0], re.I)]
        for st_, tr in zip(stories, trs):
            st_["translation"] = "\n".join(inline(l.lstrip("> ").strip()) for l in tr.split("\n") if l.strip(">").strip())
        # writing model answer → one self-check item
        for lab in ("Writing model", "Model"):
            pass

    def table(self, d, bnum, head, rows):
        h = [plain(x) for x in head]
        if len(h) < 2 or len(h) > 5 or len(rows) < 2:
            return
        if any(SKIP_HEAD.search(x) for x in h) and not any(re.search(r"swedish|english|infinitive|present|singular|plural", x, re.I) for x in h):
            return
        if any(len(plain(c)) > 70 for r in rows for c in r):
            return
        hide = [k for k in range(1, len(h)) if not re.match(r"(rule|note|example|meaning|comment|when|use|tip)", h[k], re.I)] or [k for k in range(1, len(h))]
        if any(re.match(r"english", x, re.I) for x in h) and any(re.match(r"swedish", x, re.I) for x in h):
            hide = [k for k, x in enumerate(h) if re.match(r"swedish|english", x, re.I)]
        title = " · ".join(h)
        s = self.add_set(d, bnum, "table", title, {"cols": h})
        for r in rows:
            cells = [inline(c) for c in r[:len(h)]] + [""] * (len(h) - len(r))
            if sum(1 for c in cells if plain(c) not in ("", "—", "-")) < 2:
                continue
            self.add_item(s, {"type": "cell", "cells": cells, "hide": [k for k in hide if plain(cells[k]) not in ("", "—", "-")]})
        if not s["items"]:
            del self.sets[s["id"]]

    def exercise(self, d, bnum, head, items, ans):
        title = plain(re.sub(r"\[[^\]]*\]\([^)]*\)", "", head))[:90] or "Exercise"
        s = self.add_set(d, bnum, "exercise", title, {"head": inline(head)})
        for n, q in items:
            a = ans.get(n, "")
            it = {"type": "qa", "n": n, "q": inline(q), "a": inline(a), "check": check_mode(plain(a)) if a else "self"}
            self.add_item(s, it)

    def mistakes(self, d, bnum, body):
        _, items = split_numbered(re.sub(r"^\*\*Common mistakes[^*]*\*\*\s*", "", body))
        if not items:
            items = [(k + 1, x.lstrip("- ").strip()) for k, x in enumerate(body.split(" - ")[1:])]
        s = self.add_set(d, bnum, "mistakes", "Common mistakes — find and fix")
        for n, t in items:
            m = re.match(r"^(.*?)✗\s*(.+?)\s*→\s*(?:[^✓]*?)✓\s*(\*[^*]+\*(?:\s*/\s*\*[^*]+\*)*)\s*(.*)$", t)
            if m:
                pre, wrong, right, note = m.groups()
                self.add_item(s, {"type": "fix", "wrong": inline(wrong), "right": inline(right), "note": inline((pre + " " + note).strip())})
        if not s["items"]:
            del self.sets[s["id"]]

    def examples(self, d, bnum, lines):
        s = self.add_set(d, bnum, "examples", "Examples")
        for l in lines:
            l = l.strip().lstrip("-").strip()
            if not l:
                continue
            m = re.match(r"^(\*.+?\*)\s*[—–-]\s*(.+)$", l)
            sv, en = (m.group(1), m.group(2)) if m else (l, "")
            gaps = re.findall(r"\*\*([^*]+)\*\*", sv)
            self.add_item(s, {"type": "cloze" if gaps else "sentence", "sv": inline(sv), "en": inline(en),
                              "gaps": [plain(g) for g in gaps]})
        if not s["items"]:
            del self.sets[s["id"]]

    # ---------------------------------------------------------------- per week
    def week(self, n):
        txt = (RES / f"week_{n:02d}.md").read_text()
        h1 = re.search(r"^# (.+)$", txt, re.M).group(1)
        m = re.match(r"Week (\d+) — (.+?)(?: · Themes?: (.+?))? \((Phase \d)[^)]*\)", h1)
        title, theme, phase = (m.group(2), m.group(3) or "", m.group(4)) if m else (h1, "", "")
        obj = re.search(r"\*\*Week objectives[^\n]*\n((?:- .+\n)+)", txt)
        objectives = [inline(x[2:]) for x in obj.group(1).strip().split("\n")] if obj else []
        body, _, keypart = txt.partition('<a id="answer-key-week-')
        keyday = {}
        for km in re.finditer(r"^### Day (\d+)\s*\n(.*?)(?=^### Day |\Z)", keypart, re.S | re.M):
            keyday[int(km.group(1))] = km.group(2)
        days = []
        for dm in re.finditer(r'<a id="day-(\d+)"></a>\s*\n## Day \d+ — (.+?)\n(.*?)(?=<a id="day-|\Z)', body, re.S):
            d, dtitle, sec = int(dm.group(1)), plain(dm.group(2)), dm.group(3)
            keys, raw = parse_keys(keyday.get(d, ""))
            parts = re.split(r"^### (Block (\d+) — .+?\((\d+) min[^)]*\).*?)\s*$", sec, flags=re.M)
            meta = parts[0]
            objm = re.search(r"\*\*Objectives:\*\*\s*(.+)", meta)
            blocks = []
            for k in range(1, len(parts), 4):
                h, num, mins, bmd = parts[k], int(parts[k + 1]), int(parts[k + 2]), parts[k + 3]
                name = re.match(r"Block \d+ — (.+?) \(\d+ min", h).group(1)
                hl = name.lower()
                kind = next((x for x in KINDS if x in hl), "reading" if "vocabulary" in hl else KINDS[(num - 1) % 6])
                before = len(self.sets); self.bname = plain(name).split()[0]
                self.block(d, num, kind, bmd, keys, raw)
                blocks.append({"num": num, "name": plain(name), "kind": kind, "mins": mins,
                               "sets": [sid for sid in list(self.sets)[before:]]})
            # comprehension/listening questions belong to the story/listening set just before them
            self.attach_questions(d)
            model = raw.get("Writing model") or raw.get("Model")
            self.days[d] = {"n": d, "week": n, "title": dtitle, "objectives": inline(objm.group(1)) if objm else "",
                            "blocks": blocks, "model": inline(model) if model else ""}
            days.append(d)
        self.weeks.append({"n": n, "title": title, "theme": theme, "phase": phase, "objectives": objectives, "days": days})

    def attach_questions(self, d):
        ids = [s for s in self.sets if self.sets[s]["day"] == d]
        k = 0
        while k < len(ids) - 1:
            A = self.sets[ids[k]]
            B = next((self.sets[x] for x in ids[k + 1:] if self.sets[x]["kind"] == "exercise" and self.sets[x]["block"] == A["block"]
                      and re.match(r"^(Comprehension|Questions|Open questions)", self.sets[x]["title"], re.I)), None) if A["kind"] in ("story", "listening") else None
            if B and not A["items"]:
                A["items"] = B["items"]; A["qhead"] = B.get("head", "")
                for it in self.items:
                    if it["set"] == B["id"]: it["set"] = A["id"]
                del self.sets[B["id"]]; ids.remove(B["id"])
            k += 1


def main():
    weeks = [int(x) for x in sys.argv[1:]] or list(range(1, 17))
    B = Builder()
    for n in weeks:
        B.week(n)
    # remove deleted set ids from blocks
    for d in B.days.values():
        for blk in d["blocks"]:
            blk["sets"] = [s for s in blk["sets"] if s in B.sets]
    data = {"weeks": B.weeks, "days": B.days, "sets": B.sets, "items": B.items}
    (ROOT / "data.js").write_text("window.BOOK = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n")
    kinds = {}
    for s in B.sets.values(): kinds[s["kind"]] = kinds.get(s["kind"], 0) + 1
    types = {}
    for it in B.items: types[it["type"]] = types.get(it["type"], 0) + 1
    print(f"{len(B.days)} days · {len(B.sets)} sets {kinds} · {len(B.items)} items {types}")
    noans = sum(1 for it in B.items if it["type"] == "qa" and not it["a"])
    print(f"exercise items without key answer: {noans}")


if __name__ == "__main__":
    main()
