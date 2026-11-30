#!/usr/bin/env python3
"""Build the complete Svenska B1 tablet textbook (Galaxy Tab S11 Ultra, portrait).

    python3 build.py            -> Svenska_B1_Master_Program.pdf
    python3 build.py --html     -> only write book.html (fast check)

Pictures are read from img/u01.jpg … img/u20.jpg (not stored in git).
"""
import re, subprocess, html, sys, math, time
from pathlib import Path
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parent
RES = REPO / "swedish_b1_resources"

KINDS = ["grammar", "reading", "listening", "speaking", "writing", "revision"]
BLOCK_PIC = {"grammar": "u04", "reading": "u02", "listening": "u18",
             "speaking": "u11", "writing": "u03", "revision": "u15"}
MISTAKE_PICS = ["u01", "u07", "u14", "u17"]
WEEK_PICS = ["u20", "u10", "u05", "u06", "u08", "u12", "u13", "u16", "u09", "u14", "u17", "u07", "u19", "u10", "u05", "u06"]
KEY_PICS = ["u13", "u07", "u17", "u12", "u14", "u06", "u05", "u16"]
EX_RE = re.compile(r"^\*\*(Exercise|Translation|Comprehension|Knowledge check|Questions|Dictation|Test|Part [A-F]|[A-H]\.\s|Open questions|Vocabulary)", re.I)
LINES3_RE = re.compile(r"^\*\*(Grammar observations|Retelling)", re.I)
GLOBAL_ID = re.compile(r"^(day-\d+|week-\d+|key-\d+|answer-key-week-\d+|doc-[\w-]+|contents|phase-\d)$")

DOCS = {  # key: (file, short title for contents)
    "master": (REPO / "SWEDISH_B1_MASTER_PROGRAM.md", "The 16-week master program"),
    "00_diagnostic_test": (RES / "00_diagnostic_test.md", "Initial diagnostic test (Day 1)"),
    "mock_exam_1": (RES / "mock_exam_1.md", "Mock exam 1 (Day 98)"),
    "mock_exam_2": (RES / "mock_exam_2.md", "Mock exam 2 (Day 105)"),
    "final_mock_exam": (RES / "final_mock_exam.md", "Final mock exam (Days 110–112)"),
    "grammar_reference": (RES / "grammar_reference.md", "Grammar reference"),
    "vocabulary_reference": (RES / "vocabulary_reference.md", "Vocabulary reference"),
    "yki_guide": (RES / "yki_guide.md", "YKI preparation guide"),
    "listening_resources": (RES / "listening_resources.md", "Listening resources"),
    "aland_medis_context": (RES / "aland_medis_context.md", "Åland and Medis"),
    "progress_tracker": (RES / "progress_tracker.md", "Progress tracker and logs"),
}
TEST_DOCS = {"00_diagnostic_test", "mock_exam_1", "mock_exam_2", "final_mock_exam"}
DAYS_WITH_KEY = set()


# ------------------------------------------------------------------ helpers
def pandoc(md: str) -> str:
    return subprocess.run(["pandoc", "-f", "markdown-implicit_figures-smart+pipe_tables+gfm_auto_identifiers",
                           "-t", "html", "--wrap=none"],
                          input=md, capture_output=True, text=True, check=True).stdout


def clean_glyphs(md: str) -> str:
    md = md.replace("🟦", '<span class="tag tag-off">OFFICIAL</span>').replace("🟨", '<span class="tag tag-wb">WORKBOOK</span>')
    md = md.replace("⚠️", '<span class="tag tag-warn">!</span>').replace("⚠", '<span class="tag tag-warn">!</span>')
    md = md.replace("➡", "→").replace("😕", ":-/").replace("😄", ":-)").replace("⏰ ", "").replace("️", "")
    return md


def wl(n, first=True):
    return "".join(f'<span class="wl{" first" if (i == 0 and first) else ""}"></span>' for i in range(n))


def split_items(text):
    m = re.search(r"(^|\s)(\d{1,2})\.\s", text)
    if not m:
        return None
    start = int(m.group(2))
    head, rest = text[:m.start()].strip(), text[m.end():]
    items, n = [], start + 1
    while True:
        m2 = re.search(rf"\s{n}\.\s", rest)
        if not m2:
            items.append(rest.strip()); break
        items.append(rest[:m2.start()].strip()); rest = rest[m2.end():]; n += 1
    return (head, items, start) if len(items) >= 2 else None


def blanks(s):
    return re.sub(r"_{3,}", '<span class="blank"></span>', s)


def window(label, body, cls="", body_cls=""):
    return (f'<div class="win {cls}"><div class="win-bar"><span>{label}</span><span class="ctl">— □ ×</span></div>'
            f'<div class="win-body {body_cls}">{body}</div></div>')


class Ctx:
    day = 0
    kind = "doc"
    test = False


def para_transform(p: str, ctx: Ctx) -> str:
    s = p.strip()
    one = " ".join(s.split("\n"))
    has_key = ctx.day in DAYS_WITH_KEY
    facit = f' <a class="ans-link" href="#key-{ctx.day}">facit →</a>' if has_key else ""
    if s.startswith("**Common mistakes"):
        r = split_items(one)
        if r:
            head, items, st = r
            li = "\n".join(f"{st+i}. {it}" for i, it in enumerate(items))
            pic = MISTAKE_PICS[ctx.day % len(MISTAKE_PICS)]
            return (f'::: {{.box .box-mistakes .with-pic}}\n<div class="box-label">⚠ Common mistakes</div>\n'
                    f'<div class="box-pic"><img src="img/{pic}.jpg"></div>\n\n{li}\n:::')
    if EX_RE.match(s) or s.startswith("Questions:"):
        r = split_items(one)
        if r:
            head, items, st = r
            low = head.lower()
            per = 3 if "three ways" in low else 1
            out = [f'::: ex\n<div class="ex-head">\n\n{blanks(head)}{facit}\n\n</div>\n']
            for i, it in enumerate(items):
                n = 0 if "___" in it else per
                out.append(f'{st+i}. <span class="q">{blanks(it)}</span>{wl(n)}')
            return "\n".join(out) + "\n:::"
        m = re.search(r"write (\d+) (?:\w+ ){0,4}sentences", one, re.I)
        if m and int(m.group(1)) <= 12:
            return f'::: ex\n<div class="ex-head">\n\n{blanks(one)}{facit}\n\n</div>\n{wl(int(m.group(1)))}\n:::'
    if LINES3_RE.match(s):
        return f"{blanks(s)}\n\n" + f'<div class="ex">{wl(3)}</div>'
    m = re.search(r"(\d+)\s*[–-]\s*(\d+) words", one) or re.search(r"\((?:about |ca\.? |≈ ?)?()(\d{2,3}) words", one)
    if m and (ctx.kind == "writing" or ctx.test) and int(m.group(2)) <= 300 and not s.startswith(("|", "-", "*Model", "**Model")):
        n = min(math.ceil(int(m.group(2)) / 9) + 1, 26)
        return (f'{blanks(s)}\n\n<div class="writebox"><div class="wb-label">✎ YOUR TEXT · {(m.group(1) + "–") if m.group(1) else "≈ "}{m.group(2)} WORDS</div>'
                f'{wl(n, False)}</div>')
    m = re.search(r"[Ww]rite (\d+) (?:\w+ ){0,4}sentences", one)
    if m and int(m.group(1)) <= 12:
        return f"{blanks(s)}\n\n" + f'<div class="ex">{wl(int(m.group(1)))}</div>'
    return blanks(s)


def prep_md(md: str, ctx: Ctx, transform=True) -> str:
    md = clean_glyphs(md)

    def det(m):
        title = m.group(1).strip()
        cls = "translation" if re.search(r"english|translation|svar|answer|model", title, re.I) else "transcript"
        label = {"translation": f"{title} — check afterwards", "transcript": f"{title} — listen first, then read"}[cls]
        return f'\n::: {{.details .{cls}}}\n<div class="details-title">{html.escape(label)}</div>\n\n{m.group(2).strip()}\n\n:::\n'
    md = re.sub(r"<details>\s*<summary>(.*?)</summary>(.*?)</details>", det, md, flags=re.S)
    if not transform:
        return md
    md = re.sub(r"^- (\*\*Knowledge check:\*\*.*)$", r"\n\1\n", md, flags=re.M)
    md = re.sub(r"(?<=\S)\n(\*\*)", r"\n\n\1", md)
    md = re.sub(r"(?<=\S)\n(Questions:)", r"\n\n\1", md)
    fixed = []
    for ln in md.split("\n"):
        if re.match(r"^- ", ln) and fixed and fixed[-1].strip() and not re.match(r"^(- |\d+\. |\s|\|)", fixed[-1]):
            fixed.append("")
        fixed.append(ln)
    md = "\n".join(fixed)
    out = []
    for p in re.split(r"\n\s*\n", md):
        st = p.lstrip()
        if st.startswith(("|", ">", ":::", "<div", "<details", "<table", "- ", "#")) or (re.match(r"\d+\. ", st) and not st.startswith("1. ✗")):
            out.append(blanks(p)); continue
        out.append(para_transform(p, ctx))
    return "\n\n".join(out)


def kind_of(h, num):
    hl = h.lower()
    for k in KINDS:
        if k in hl:
            return k
    if "vocabulary" in hl:
        return "reading"
    return KINDS[(int(num) - 1) % 6]


# ------------------------------------------------------------------ parsing
def parse_week(n):
    txt = (RES / f"week_{n:02d}.md").read_text()
    h1 = re.search(r"^# (.+)$", txt, re.M).group(1)
    m = re.match(r"Week (\d+) — (.+?)(?: · Themes?: (.+?))? \((Phase \d)[^)]*\)", h1)
    title, theme, phase = (m.group(2), m.group(3) or "", m.group(4)) if m else (h1, "", "")
    days = [(int(a), b.strip()) for a, b in re.findall(r'<a id="day-(\d+)"></a>\s*\n## Day \d+ — (.+)', txt)]
    obj = re.search(r"\*\*Week objectives[^\n]*\n((?:- .+\n)+)", txt)
    intro = txt.split("\n", 1)[1]
    intro = intro.split('<a id="day-', 1)[0]
    intro = re.sub(r"^\[← .*$", "", intro, flags=re.M)
    if obj:
        intro = intro.replace(obj.group(0), "")
    intro = intro.replace("---", "").strip()
    keytxt = txt.split('<a id="answer-key-week-', 1)[1].split("\n", 1)[1] if '<a id="answer-key-week-' in txt else ""
    keys, key_intro = {}, ""
    if keytxt:
        parts = re.split(r"^### Day (\d+)\s*$", keytxt, flags=re.M)
        key_intro = re.sub(r"^## .*$", "", parts[0], flags=re.M).strip()
        for i in range(1, len(parts), 2):
            keys[int(parts[i])] = parts[i + 1].strip().rstrip("-").strip()
    return dict(n=n, txt=txt, title=title, theme=theme, phase=phase, days=days,
                objectives=obj.group(1) if obj else "", intro=intro, keys=keys, key_intro=key_intro)


def day_section(txt, d):
    m = re.search(rf'<a id="day-{d}"></a>\s*\n(.*?)(?=<a id="day-{d+1}"></a>|<a id="answer-key|\Z)', txt, re.S)
    return m.group(1).strip().rstrip("-").strip()


# ------------------------------------------------------------------ pages
def cover():
    svg = ('<svg class="abs title-svg" viewBox="0 0 1780 760" xmlns="http://www.w3.org/2000/svg">'
           '<g font-family="Round" font-weight="900">'
           '<text x="30" y="300" font-size="330" fill="#E35D84" stroke="#E35D84" stroke-width="44" stroke-linejoin="round">Svenska</text>'
           '<text x="30" y="300" font-size="330" fill="#FFFFFF">Svenska</text>'
           '<text x="1150" y="690" font-size="430" fill="#C2416A" stroke="#C2416A" stroke-width="50" stroke-linejoin="round">B1</text>'
           '<text x="1150" y="690" font-size="430" fill="#FFFFFF">B1</text>'
           '</g></svg>')
    dots = "".join(f'<span style="left:{x}mm;top:{y}mm;width:{s}mm;height:{s}mm"></span>'
                   for x, y, s in [(170, 12, 6), (182, 30, 3), (8, 100, 4), (15, 112, 2.5), (176, 205, 5),
                                   (186, 222, 3), (70, 262, 3.5), (120, 8, 3), (60, 108, 2.5), (100, 300, 4)])
    return f'''<section class="cover">
  <div class="dots">{dots}</div>
  {svg}
  <div class="abs script">16-week master program</div>
  <div class="abs main-win">{window("svenska_b1.exe ✿ A1 → B1", '<img src="img/u09.jpg">')}</div>
  <div class="abs side-win2">{window("hej!", '<img src="img/u10.jpg">')}</div>
  <div class="abs label-win">{window("✿", "16<br>VECKOR<br>·<br>112<br>DAGAR")}</div>
  <div class="abs side-win1">{window("plugga.jpg", '<img src="img/u08.jpg">')}</div>
  <div class="abs info-win">{window("info", '<div class="info"><span>A1 → B1</span><span>240 min / dag</span><span>YKI mellannivå · 17.4.2027</span></div>')}</div>
  <div class="abs credit">pictures: Pinterest · personal use only</div>
</section>'''


def howto():
    chips = "".join(f'<span class="chip c-{k}">{i+1} {k.capitalize()}</span>' for i, k in enumerate(KINDS))
    return f'''<section class="opener grid-bg">
  <div class="opener-title">How this book works</div>
  <div class="opener-script">läs · skriv · lyssna · prata</div>
  <div class="win" style="margin-bottom:6mm"><div class="win-bar"><span>hands_on.jpg</span><span class="ctl">— □ ×</span></div>
    <div class="win-body"><img src="img/u20.jpg" style="height:38mm;object-fit:cover"></div></div>
  <div class="howto-row">
    {window("ONE DAY = 240 MIN", f"<p>Every day has <strong>six blocks</strong>. The coloured bar on each day's first page shows how the 240 minutes are divided. Breaks are not counted. Mock-exam and intensive days have their own 240-minute timetable.</p><div class='legend'>{chips}</div>")}
  </div>
  <div class="howto-row">
    {window("WRITE IN THE BOOK ✎", "<p>Open this PDF in <strong>Samsung Notes</strong> (Import → PDF) or any PDF app with pen support, and write with the <strong>S Pen</strong> directly on the page.</p><p><span class='blank'></span> one word &nbsp;·&nbsp; <em>lines</em> = a sentence &nbsp;·&nbsp; <em>big boxes</em> = a text.</p>")}
    <div style="width:46mm">{window("bra!", '<img src="img/u05.jpg">')}</div>
  </div>
  <div class="howto-row">
    {window("TAP TO JUMP ☞", "<p>Pink dotted text is a <a href='#contents'>link</a>. Contents → week → day. <strong>facit →</strong> jumps to the answers at the end of the week, and <strong>← back</strong> takes you back to the lesson. Links to websites open in your browser.</p>")}
  </div>
  <div class="howto-row">
    {window("BOXES", "<div class='legend'><span class='chip c-official'>OFFICIAL = from OPH/JYU</span><span class='chip c-workbook'>WORKBOOK = practice</span></div><p>Red dashed box = <strong>common mistakes</strong> · blue dashed box = <strong>transcript</strong> (listen first, read after) · pink dashed box = <strong>translation / model</strong> (check afterwards).</p>")}
  </div>
</section>'''


def contents(weeks):
    phase_names = {"Phase 1": ("Phase 1 · Foundations · A1 → A2", "", "phase-1"),
                   "Phase 2": ("Phase 2 · Building · A2 → B1", "p2", "phase-2"),
                   "Phase 3": ("Phase 3 · YKI exam preparation · B1", "p3", "phase-3")}

    def row(label, title, href, extra=""):
        return (f'<div class="contents-row"><span class="wk">{label}</span><span class="ttl"><a href="{href}">{html.escape(title)}</a>'
                f'{extra}</span><a class="pg" href="{href}"></a></div>')
    rows = ['<div class="contents-phase p0">Start here</div>',
            row("★", DOCS["master"][1], "#doc-master"),
            row("Day 1", DOCS["00_diagnostic_test"][1], "#doc-00_diagnostic_test")]
    last = None
    for w in weeks:
        if w["phase"] != last:
            name, cls, pid = phase_names[w["phase"]]
            rows.append(f'<div class="contents-phase {cls}"><a href="#{pid}">{name}</a></div>'); last = w["phase"]
        extra = f'<span class="thm">· {html.escape(w["theme"])}</span>' if w["theme"] else ""
        rows.append(row(f'Week {w["n"]}', w["title"], f'#week-{w["n"]}', extra))
        for mk, wk in (("mock_exam_1", 14), ("mock_exam_2", 15), ("final_mock_exam", 16)):
            if w["n"] == wk:
                rows.append(row("Exam", DOCS[mk][1], f"#doc-{mk}"))
    rows.append('<div class="contents-phase p4"><a href="#phase-ref">Reference</a></div>')
    for k in ["grammar_reference", "vocabulary_reference", "yki_guide", "listening_resources", "aland_medis_context", "progress_tracker"]:
        rows.append(row("Ref", DOCS[k][1], f"#doc-{k}"))
    return f'''<section class="opener" id="contents">
  <img src="img/u06.jpg" class="pic-float" style="width:36mm;border-radius:3mm;border:0.6mm solid #E35D84">
  <div class="opener-title">Contents</div>
  <div class="opener-script">innehåll</div>
  <div class="clear"></div>
  {"".join(rows)}
  <p style="font-family:Pixel;font-size:7.5pt;color:#C2416A;margin-top:3mm">Pictures: anime screenshots and fan art saved from Pinterest, for the owner's personal use only. All characters belong to their creators.</p>
</section>'''


def part_opener(pid, kicker, title, sub, pic, lines=""):
    return f'''<section class="opener part grid-bg" id="{pid}">
  <div class="part-kicker">{kicker}</div>
  <div class="part-title">{title}</div>
  <div class="part-sub">{sub}</div>
  <div class="part-pic">{window(f"{pid}.jpg", f'<img src="img/{pic}.jpg">')}</div>
  <div class="part-lines">{lines}</div>
</section>'''


def week_opener(w):
    obj_html = pandoc(clean_glyphs(w["objectives"])) if w["objectives"] else ""
    intro_html = pandoc(prep_md(w["intro"], Ctx(), transform=False)) if w["intro"].strip() else ""
    rows = []
    for d, t in w["days"]:
        test = (d % 7 == 0)
        rows.append(f'<div class="dayrow{" test" if test else ""}"><span class="dn">Day {d}</span>'
                    f'<span class="dt"><a href="#day-{d}">{html.escape(t)}</a></span><span class="dp">{"TEST" if test else "240 MIN"}</span><span class="check"></span></div>')
    pic = WEEK_PICS[(w["n"] - 1) % len(WEEK_PICS)]
    phase_lvl = {"Phase 1": "A1 → A2", "Phase 2": "A2 → B1", "Phase 3": "B1 · YKI"}.get(w["phase"], "")
    theme = f'Theme: <strong>{html.escape(w["theme"])}</strong> · ' if w["theme"] else ""
    obj_box = window("WEEK OBJECTIVES", f'<div class="week-objectives">{obj_html}</div>', body_cls="pad") if obj_html else ""
    intro_box = f'<div class="week-intro">{intro_html}</div>' if intro_html else ""
    return f'''<section class="opener week" id="week-{w["n"]}">
  <div class="week-top">
    <div class="week-top-txt"><div class="week-num">Vecka {w["n"]}</div>
      <div class="opener-title">{html.escape(w["title"])}</div>
      <p class="week-meta">{theme}{w["phase"]} ({phase_lvl})</p></div>
    <div class="week-pic">{window(f"week_{w['n']:02d}.exe", f'<img src="img/{pic}.jpg">')}</div>
  </div>
  {obj_box}
  <div class="daylist">{"".join(rows)}</div>
  <p class="week-foot">Tick the box when a day is done ✓ · <a href="#answer-key-week-{w["n"]}">answers for this week</a> · <a href="#contents">contents</a></p>
  {intro_box}
</section>'''


def day_page(w, d):
    sec = day_section(w["txt"], d)
    m = re.match(r"## Day (\d+) — (.+)", sec)
    title = m.group(2).strip()
    rest = sec[m.end():]
    parts = re.split(r"^### (Block (\d+) — .+?\((\d+) min[^)]*\).*?)\s*$", rest, flags=re.M)
    meta_md = parts[0]
    blocks = [(parts[i], parts[i + 1], int(parts[i + 2]), parts[i + 3]) for i in range(1, len(parts), 4)]
    ctx = Ctx(); ctx.day = d
    body = []
    if blocks:
        meta_html = pandoc(prep_md(meta_md.strip(), ctx, transform=False).replace("\n**", "\n\n**"))
        bar = "".join(f'<span class="c-{kind_of(h, n)}" style="width:{mins/2.4:.2f}%">{mins}</span>' for h, n, mins, _ in blocks)
        bar = f'<div class="timebar">{bar}</div>'
        for h, num, mins, md in blocks:
            kind = kind_of(h, num)
            ctx.kind = kind
            mm = re.match(r"Block \d+ — (.+?) \(\d+ min[^)]*\)\s*(?:[—:]\s*)?(.*)$", h)
            name, tail = mm.group(1), mm.group(2).strip()
            frag = pandoc(prep_md(md, ctx))
            body.append(f'''<div class="b-{kind}">
  <div class="block-head"><div class="tab"><span class="bl">BLOCK</span><span class="bn">{num}</span></div>
    <div class="txt"><h3>{clean_glyphs(html.escape(name)).replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", '"')}</h3><span class="min">{mins} min{" · " + html.escape(tail) if tail else ""}</span></div>
    <div class="pic"><img src="img/{BLOCK_PIC[kind]}.jpg"></div></div>
  {frag}
</div>''')
    else:  # special timetable days
        ctx.kind = "writing"; ctx.test = True
        meta_html = ""
        body.append(f'<div class="b-revision special">{pandoc(prep_md(rest, ctx))}</div>')
        bar = ""
    keylink = f' &nbsp;·&nbsp; <a href="#key-{d}">facit for Day {d} →</a>' if d in DAYS_WITH_KEY else ""
    head = f'''<div class="win day-title"><div class="win-bar"><span>day_{d:03d}.txt</span><span class="ctl">— □ ×</span></div><div class="win-body">
  <div class="dnum">Dag {d}</div>
  <h2 class="day-head">Day {d} — {html.escape(title)}</h2>
  <div class="meta">{meta_html}</div>
  {bar}
  <div class="navlinks"><a href="#week-{w["n"]}">↑ Week {w["n"]}</a>{keylink}</div>
</div></div>'''
    return f'<section class="day{" testday" if d % 7 == 0 else ""}" id="day-{d}" data-key="d{d}">{head}{"".join(body)}</section>'


def key_pages(w):
    if not w["keys"] and not w["key_intro"]:
        return ""
    pic = KEY_PICS[(w["n"] - 1) % len(KEY_PICS)]
    parts = [f'''<section class="key" id="answer-key-week-{w["n"]}" data-key="k{w["n"]}">
  <div class="win key-title"><div class="win-bar"><span>facit_week_{w["n"]:02d}.txt</span><span class="ctl">— □ ×</span></div><div class="win-body">
    <img src="img/{pic}.jpg"><div><div class="sub">no peeking!</div><h2 class="key-head">Answer key · Week {w["n"]}</h2>
    <p style="margin:0;font-size:10pt;color:#7A5662">Do the exercises first, then check. Mark mistakes in red and copy them into your <a href="#doc-progress_tracker">error log</a>.</p></div></div></div>''']
    if w["key_intro"]:
        parts.append(f'<div class="key-intro">{pandoc(prep_md(w["key_intro"], Ctx(), transform=False))}</div>')
    for d in sorted(w["keys"]):
        k = re.sub(r"(?<=\S)\n(\*\*)", r"\n\n\1", prep_md(w["keys"][d], Ctx(), transform=False))
        parts.append(f'<div class="key-day" id="key-{d}"><h3><span>Day {d}</span><a href="#day-{d}">← back to Day {d}</a></h3>{pandoc(k)}</div>')
    parts.append("</section>")
    return "".join(parts)


def doc_page(key):
    path, short = DOCS[key]
    md = path.read_text()
    md = re.sub(r"^\[← .*$", "", md, flags=re.M)
    ctx = Ctx(); ctx.test = key in TEST_DOCS; ctx.kind = "doc"
    h1 = re.search(r"^# (.+)$", md, re.M)
    title = h1.group(1).strip() if h1 else short
    md = md.replace(h1.group(0), "", 1) if h1 else md
    body = pandoc(prep_md(md, ctx, transform=ctx.test or key == "progress_tracker"))
    return f'''<section class="doc doc-{key}" id="doc-{key}" data-key="{key}">
  <div class="win day-title"><div class="win-bar"><span>{key}.md</span><span class="ctl">— □ ×</span></div><div class="win-body">
    <div class="dnum">{"Prov" if ctx.test else "Läs"}</div>
    <h2 class="day-head">{clean_glyphs(html.escape(title))}</h2>
    <div class="navlinks"><a href="#contents">↑ Contents</a></div>
  </div></div>
  <div class="doc-body">{body}</div>
</section>'''


# ------------------------------------------------------------------ post-processing
FILE_KEY = {"SWEDISH_B1_MASTER_PROGRAM.md": "master"}


def file_key(fname):
    fname = fname.split("/")[-1]
    if fname in FILE_KEY:
        return FILE_KEY[fname]
    m = re.match(r"week_(\d+)\.md$", fname)
    if m:
        return f"w{int(m.group(1))}"
    return fname[:-3] if fname.endswith(".md") else None


def postprocess(soup):
    # 1. namespace ids per section and rewrite links
    for sec in soup.find_all("section"):
        key = sec.get("data-key")
        if not key:
            continue
        for el in sec.find_all(id=True):
            if not GLOBAL_ID.match(el["id"]):
                el["id"] = f"{key}--{el['id']}"
    for a in soup.find_all("a", href=True):
        h = a["href"]
        if re.match(r"^(https?:|mailto:)", h):
            continue
        sec = a.find_parent("section")
        cur = sec.get("data-key") if sec else None
        f, _, frag = h.partition("#")
        if f:
            k = file_key(f)
            if k is None:
                continue
            if not frag:
                m = re.match(r"w(\d+)$", k)
                a["href"] = f"#week-{m.group(1)}" if m else f"#doc-{k}"
                continue
        else:
            k = cur
            if cur and cur.startswith(("d", "k")) and re.match(r"[dk]\d+$", cur):
                k = None
        if GLOBAL_ID.match(frag):
            a["href"] = f"#{frag}"
        elif k:
            a["href"] = f"#{k}--{frag}"
    # 2. reading texts (blockquote after "Text: …") in a window
    for bq in soup.find_all("blockquote"):
        if bq.find_parent(class_=["details", "box"]) or bq.find_parent("blockquote"):
            continue
        prev = bq.find_previous_sibling()
        label = "lästext"
        if prev is not None and prev.name == "p" and re.match(r"^\s*(Text|Story|Berättelse)\s*[:\d]", prev.get_text()):
            label = prev.get_text().strip()
            if len(label) < 90:
                prev.decompose()
        wrap = BeautifulSoup(f'<div class="win story"><div class="win-bar"><span>✿ {html.escape(label[:80])}</span><span class="ctl">— □ ×</span></div><div class="win-body"></div></div>', "html.parser").div
        bq.replace_with(wrap)
        wrap.find("div", class_="win-body").append(bq)
    # 3. "Common mistakes" label + list → box
    for p in soup.find_all("p"):
        t = p.get_text().strip()
        if re.match(r"^Common mistakes:?$", t):
            nxt = p.find_next_sibling()
            if nxt is not None and nxt.name in ("ul", "ol"):
                box = soup.new_tag("div", attrs={"class": "box box-mistakes"})
                lab = soup.new_tag("div", attrs={"class": "box-label"}); lab.string = "⚠ Common mistakes"
                p.replace_with(box); box.append(lab); box.append(nxt)
    # 4. question lists in tests and exercise lists → write-in lines
    for ol in soup.find_all("ol"):
        if ol.find_parent(class_=["ex", "box", "key-day", "key-intro", "details", "story"]):
            continue
        sec = ol.find_parent("section")
        if not sec:
            continue
        in_test = any(c in sec.get("class", []) for c in ("doc-00_diagnostic_test", "doc-mock_exam_1", "doc-mock_exam_2", "doc-final_mock_exam"))
        if "doc" in sec.get("class", []) and not in_test:
            continue
        prev = ol.find_previous_sibling()
        ptxt = prev.get_text()[:60] if prev is not None else ""
        exercise_like = re.match(r"^\s*(Exercise|Translation|Comprehension|Questions|Answer|Open|Write|Test|Dictation)", ptxt)
        if not (in_test or exercise_like):
            continue
        if in_test and sec.find(class_="answer-section") is not None:
            pass
        for li in ol.find_all("li", recursive=False):
            txt = li.get_text()
            mw = re.search(r"(\d+)\s*[–-]\s*(\d+) words", txt)
            if mw and int(mw.group(2)) <= 300 and not li.find(class_="writebox"):
                n = min(math.ceil(int(mw.group(2)) / 9) + 1, 26)
                li.append(BeautifulSoup(f'<div class="writebox"><div class="wb-label">✎ YOUR TEXT · {mw.group(1)}–{mw.group(2)} WORDS</div>{wl(n, False)}</div>', "html.parser"))
                continue
            if li.find(class_="blank") or li.find(["ul", "ol"]) or len(txt) > 260:
                continue
            if re.search(r"\(R/F\)|\(T/F\)|\bR / F\b", txt):
                li.append(BeautifulSoup('<span class="rf">R ☐ &nbsp; F ☐</span>', "html.parser"))
            elif re.search(r"\b[abcd]\)", txt) and txt.count(")") >= 3:
                continue
            else:
                li.append(BeautifulSoup(wl(1), "html.parser"))
    # 5. answer-key parts inside test docs: no write lines after "# Answer key"
    return soup


def strip_lines_in_test_keys(soup):
    for sec in soup.select("section.doc"):
        started = False
        kill = []
        for el in list(sec.select_one(".doc-body").children) if sec.select_one(".doc-body") else []:
            if getattr(el, "name", None) in ("h1", "h2") and re.search(r"answer key|facit|svar", el.get_text(), re.I):
                started = True
            if started and getattr(el, "find_all", None):
                kill.extend(el.find_all(class_=["wl", "rf", "writebox"]))
                if set(el.get("class", [])) & {"wl", "rf", "writebox", "ex"} and "ex" not in el.get("class", []):
                    kill.append(el)
        for x in kill:
            x.decompose()


def check_links(soup):
    ids = {el["id"] for el in soup.find_all(id=True)}
    for a in soup.find_all("a", href=True):
        h = a["href"]
        if h.startswith("#") and h[1:] not in ids:
            cands = [i for i in ids if i.startswith(h[1:].rstrip("-"))]
            if len(cands) == 1:
                a["href"] = "#" + cands[0]
    bad = [a["href"] for a in soup.find_all("a", href=True) if a["href"].startswith("#") and a["href"][1:] not in ids]
    return bad


def main():
    t0 = time.time()
    weeks = [parse_week(n) for n in range(1, 17)]
    for w in weeks:
        DAYS_WITH_KEY.update(w["keys"].keys())
    parts = [cover(), howto(), contents(weeks),
             part_opener("phase-0", "Start here", "The programme", "plan · calendar · method · YKI facts", "u05",
                         "Read this first: how the 112 days work, your calendar to 17 April 2027, and the diagnostic test for Day 1."),
             doc_page("master"), doc_page("00_diagnostic_test")]
    openers = {1: ("phase-1", "Phase 1 · Weeks 1–4", "Foundations", "A1 → A2", "u20",
                   "Present and past tense, nouns and adjectives, word order, everyday Swedish."),
               5: ("phase-2", "Phase 2 · Weeks 5–11", "Building", "A2 → B1", "u19",
                   "Subordinate clauses, perfect tense, future, passive, opinions — work, society, health and the environment."),
               12: ("phase-3", "Phase 3 · Weeks 12–16", "YKI exam preparation", "B1 · grade 3 in all four skills", "u16",
                    "Exam tasks, timed practice, three mock exams and the final repair plan.")}
    for w in weeks:
        if w["n"] in openers:
            parts.append(part_opener(*openers[w["n"]]))
        parts.append(week_opener(w))
        for d, _ in w["days"]:
            parts.append(day_page(w, d))
        parts.append(key_pages(w))
        for mk, wk in (("mock_exam_1", 14), ("mock_exam_2", 15), ("final_mock_exam", 16)):
            if w["n"] == wk:
                parts.append(doc_page(mk))
        print(f"  week {w['n']} done ({time.time()-t0:.0f}s)", flush=True)
    parts.append(part_opener("phase-ref", "Reference", "Reference", "grammar · vocabulary · YKI · resources · tracker", "u12",
                             "Look things up here at any time. The tracker pages are for writing in every Day 7."))
    for k in ["grammar_reference", "vocabulary_reference", "yki_guide", "listening_resources", "aland_medis_context", "progress_tracker"]:
        parts.append(doc_page(k))
    doc = ('<!DOCTYPE html><html lang="sv"><head><meta charset="utf-8"><title>Svenska B1 — The 16-Week Master Program</title>'
           '<link rel="stylesheet" href="style.css"></head><body>' + "".join(parts) + "</body></html>")
    soup = postprocess(BeautifulSoup(doc, "html.parser"))
    strip_lines_in_test_keys(soup)
    bad = check_links(soup)
    print(f"broken internal links: {len(bad)}", sorted(set(bad))[:30])
    out = ROOT / "book.html"
    out.write_text(str(soup))
    print(f"html written ({time.time()-t0:.0f}s)")
    if "--html" in sys.argv:
        return
    import weasyprint
    weasyprint.HTML(str(out), base_url=str(ROOT)).write_pdf(str(ROOT / "Svenska_B1_Master_Program.pdf"))
    print(f"pdf written ({time.time()-t0:.0f}s)")


if __name__ == "__main__":
    main()
