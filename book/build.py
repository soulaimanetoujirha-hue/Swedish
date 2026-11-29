#!/usr/bin/env python3
"""Build the Svenska B1 tablet PDF (sample mode: cover, how-to, contents, Week 7 opener, Day 43, Day 43 key)."""
import re, subprocess, html, sys, math
from pathlib import Path
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parent
RES = ROOT.parent / "swedish_b1_resources"

BLOCK_KIND = [("grammar", "grammar"), ("reading", "reading"), ("listening", "listening"),
              ("speaking", "speaking"), ("writing", "writing"), ("revision", "revision")]
BLOCK_PIC = {"grammar": "u04", "reading": "u02", "listening": "u18",
             "speaking": "u11", "writing": "u03", "revision": "u15"}
EX_RE = re.compile(r"^\*\*(Exercise|Translation|Comprehension|Knowledge check|Questions|Dictation)", re.I)
LINES3_RE = re.compile(r"^\*\*(Grammar observations|Retelling)", re.I)


def pandoc(md: str) -> str:
    return subprocess.run(["pandoc", "-f", "markdown-implicit_figures-smart+pipe_tables", "-t", "html", "--wrap=none"],
                          input=md, capture_output=True, text=True, check=True).stdout


def wl(n, first=True):
    return "".join(f'<span class="wl{" first" if (i == 0 and first) else ""}"></span>' for i in range(n))


def split_items(text):
    """Split 'head 1. a 2. b 3. c' into (head, [a, b, c]) using sequential numbering."""
    m = re.search(r"(^|\s)1\.\s", text)
    if not m:
        return None
    head, rest = text[:m.start()].strip(), text[m.end():]
    items, n = [], 2
    while True:
        m2 = re.search(rf"\s{n}\.\s", rest)
        if not m2:
            items.append(rest.strip()); break
        items.append(rest[:m2.start()].strip()); rest = rest[m2.end():]; n += 1
    return head, items


def blanks(s):
    return re.sub(r"_{3,}", '<span class="blank"></span>', s)


def para_transform(p: str, kind: str) -> str:
    """Transform one markdown paragraph into write-in markdown/HTML."""
    s = p.strip()
    one = " ".join(s.split("\n"))
    if s.startswith("**Common mistakes"):
        r = split_items(one)
        if r:
            head, items = r
            li = "\n".join(f"{i+1}. {it}" for i, it in enumerate(items))
            return f'::: {{.box .box-mistakes .with-pic}}\n<div class="box-label">⚠ Common mistakes</div>\n<div class="box-pic"><img src="img/u01.jpg"></div>\n\n{li}\n:::'
    if EX_RE.match(s) or s.startswith("Questions:"):
        r = split_items(one)
        if r:
            head, items = r
            low = head.lower()
            per = 3 if "three ways" in low else 1
            out = [f'::: ex\n<div class="ex-head">\n\n{blanks(head)} <a class="ans-link" href="#key-DAYNUM">facit →</a>\n\n</div>\n']
            for i, it in enumerate(items):
                n = 0 if "___" in it else per
                out.append(f'{i+1}. <span class="q">{blanks(it)}</span>{wl(n)}')
            return "\n".join(out) + "\n:::"
        m = re.search(r"write (\d+) (?:\w+ ){0,4}sentences", one, re.I)
        if m:
            return f'::: ex\n<div class="ex-head">\n\n{blanks(one)}\n\n</div>\n{wl(int(m.group(1)))}\n:::'
    if LINES3_RE.match(s):
        return f"{s}\n\n" + f'<div class="ex">{wl(3)}</div>'
    m = re.search(r"\((\d+)[–-](\d+) words\)", one)
    if m and kind == "writing":
        n = math.ceil(int(m.group(2)) / 9) + 1
        return f'{s}\n\n<div class="writebox"><div class="wb-label">✎ YOUR TEXT · {m.group(1)}–{m.group(2)} WORDS</div>{wl(n, False)}</div>'
    m = re.search(r"[Ww]rite (\d+) (?:\w+ ){0,4}sentences", one)
    if m:
        return f"{s}\n\n" + f'<div class="ex">{wl(int(m.group(1)))}</div>'
    return blanks(s)


def prep_block_md(md: str, kind: str) -> str:
    # details → boxes
    def det(m):
        title = m.group(1).strip()
        cls = "translation" if re.search(r"english|translation", title, re.I) else "transcript"
        label = "Translation — check after reading" if cls == "translation" else "Transcript — listen twice first, then read"
        return f'\n::: {{.details .{cls}}}\n<div class="details-title">{label}</div>\n\n{m.group(2).strip()}\n\n:::\n'
    md = re.sub(r"<details><summary>(.*?)</summary>(.*?)</details>", det, md, flags=re.S)
    # knowledge check list item → own paragraph
    md = re.sub(r"^- (\*\*Knowledge check:\*\*.*)$", r"\n\1\n", md, flags=re.M)
    # every bold-led line starts a new paragraph
    md = re.sub(r"(?<=\S)\n(\*\*)", r"\n\n\1", md)
    md = re.sub(r"(?<=\S)\n(Questions:)", r"\n\n\1", md)
    lines, fixed = md.split("\n"), []
    for ln in lines:
        if re.match(r"^- ", ln) and fixed and fixed[-1].strip() and not re.match(r"^(- |\d+\. |\s)", fixed[-1]):
            fixed.append("")
        fixed.append(ln)
    md = "\n".join(fixed)
    paras = re.split(r"\n\s*\n", md)
    out = []
    for p in paras:
        if p.lstrip().startswith(("|", ">", ":::", "<", "- ", "1. ")) and not p.lstrip().startswith("1. ✗"):
            out.append(p); continue
        out.append(para_transform(p, kind))
    res = "\n\n".join(out)
    if kind == "speaking":
        res += f'\n\n<div class="notes"><div class="wb-label">✎ NOTES / KEY WORDS</div>{wl(4, False)}</div>'
    return res


def window(label, body, cls=""):
    return (f'<div class="win {cls}"><div class="win-bar"><span>{label}</span><span class="ctl">— □ ×</span></div>'
            f'<div class="win-body">{body}</div></div>')


def parse_week(n):
    txt = (RES / f"week_{n:02d}.md").read_text()
    h1 = re.search(r"^# (.+)$", txt, re.M).group(1)
    m = re.match(r"Week (\d+) — (.+?)(?: · Themes?: (.+?))? \((Phase \d)[^)]*\)", h1)
    title, theme, phase = (m.group(2), m.group(3) or "", m.group(4)) if m else (h1, "", "")
    days = re.findall(r'<a id="day-(\d+)"></a>\s*\n## Day \d+ — (.+)', txt)
    obj = re.search(r"\*\*Week objectives[^\n]*\n((?:- .+\n)+)", txt)
    return dict(n=n, txt=txt, h1=h1, title=title, theme=theme, phase=phase, days=days,
                objectives=obj.group(1) if obj else "")


def day_section(txt, d):
    m = re.search(rf'<a id="day-{d}"></a>\s*\n(.*?)(?=<a id="day-{d+1}"></a>|<a id="answer-key)', txt, re.S)
    return m.group(1).strip().rstrip("-").strip()


def key_section(txt, d):
    m = re.search(rf"^### Day {d}\s*\n(.*?)(?=^### Day |\Z)", txt.split('id="answer-key')[1], re.S | re.M)
    return m.group(1).strip()


# ---------------------------------------------------------------- pages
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
    chips = "".join(f'<span class="chip c-{k}">{n}</span>' for k, n in
                    [("grammar", "1 Grammar"), ("reading", "2 Reading"), ("listening", "3 Listening"),
                     ("speaking", "4 Speaking"), ("writing", "5 Writing"), ("revision", "6 Revision")])
    return f'''<section class="opener grid-bg">
  <div class="opener-title">How this book works</div>
  <div class="opener-script">läs · skriv · lyssna · prata</div>
  <div class="win" style="margin-bottom:6mm"><div class="win-bar"><span>hands_on.jpg</span><span class="ctl">— □ ×</span></div>
    <div class="win-body"><img src="img/u20.jpg" style="height:44mm;object-fit:cover"></div></div>
  <div class="howto-row">
    {window("ONE DAY = 240 MIN", f"<p>Every day has <strong>six blocks</strong>. The coloured bar on each day's first page shows how the 240 minutes are divided. Breaks are not counted.</p><div class='legend'>{chips}</div>")}
  </div>
  <div class="howto-row">
    {window("WRITE IN THE BOOK ✎", "<p>Open this PDF in <strong>Samsung Notes</strong> (Import → PDF) or any PDF app with pen support, and write with the <strong>S Pen</strong> directly on the page.</p><p><span class='blank'></span> one word &nbsp;·&nbsp; <em>lines</em> = a sentence &nbsp;·&nbsp; <em>big boxes</em> = a text.</p>")}
    <div style="width:46mm">{window("bra!", '<img src="img/u05.jpg">')}</div>
  </div>
  <div class="howto-row">
    {window("TAP TO JUMP ☞", "<p>Pink dotted text is a <a href='#contents'>link</a>. Contents → week → day. <strong>facit →</strong> jumps to the answers at the end of the week, and <strong>← back</strong> takes you back to the lesson.</p>")}
  </div>
  <div class="howto-row">
    {window("BOXES", "<div class='legend'><span class='chip c-official'>Official YKI material</span><span class='chip c-workbook'>Workbook practice</span></div><p>Red dashed box = <strong>common mistakes</strong> · blue dashed box = <strong>transcript</strong> (listen first, read after) · pink dashed box = <strong>translation</strong> (check after reading).</p>")}
  </div>
</section>'''


def contents(weeks):
    phase_names = {"Phase 1": ("Phase 1 · Foundations · A1 → A2", ""), "Phase 2": ("Phase 2 · Building · A2 → B1", "p2"),
                   "Phase 3": ("Phase 3 · YKI exam preparation · B1", "p3")}
    rows, last = [], None
    for w in weeks:
        if w["phase"] != last:
            name, cls = phase_names.get(w["phase"], (w["phase"], ""))
            rows.append(f'<div class="contents-phase {cls}">{name}</div>'); last = w["phase"]
        inside = w["n"] == 7
        pg = f'<a class="pg" href="#week-7" style="border:none"></a>' if inside else '<span class="pg">—</span>'
        t = f'<a href="#week-7">{html.escape(w["title"])}</a>' if inside else html.escape(w["title"])
        rows.append(f'<div class="contents-row"><span class="wk">Week {w["n"]}</span><span class="ttl">{t}' +
                    (f'<span class="thm">· {html.escape(w["theme"])}</span>' if w["theme"] else "") + f'</span>{pg}</div>')
    return f'''<section class="opener" id="contents">
  <img src="img/u06.jpg" class="pic-float" style="width:40mm;border-radius:3mm;border:0.6mm solid #E35D84">
  <div class="opener-title">Contents</div>
  <div class="opener-script">innehåll</div>
  <div class="clear"></div>
  {"".join(rows)}
  <p style="font-family:Pixel;font-size:8pt;color:#C2416A;margin-top:4mm">Sample edition: only Week 7 · Day 43 is included. In the full book every row is a link.</p>
  <p style="font-family:Pixel;font-size:7.5pt;color:#C2416A">Pictures: anime screenshots and fan art saved from Pinterest, for the owner's personal use only. All characters belong to their creators.</p>
</section>'''


def week_opener(w):
    obj_html = pandoc(w["objectives"])
    rows = []
    for d, t in w["days"]:
        d = int(d); test = (d % 7 == 0)
        label = f'<a href="#day-{d}">{html.escape(t)}</a>' if d == 43 else html.escape(t)
        rows.append(f'<div class="dayrow{" test" if test else ""}"><span class="dn">Day {d}</span>'
                    f'<span class="dt">{label}</span><span class="dp">{"TEST" if test else "240 MIN"}</span><span class="check"></span></div>')
    return f'''<section class="opener" id="week-7">
  <div class="week-banner">{window(f"week_{w['n']:02d}.exe ✿ {html.escape(w['theme'])}", '<img src="img/u19.jpg" style="height:40mm;object-fit:cover">')}</div>
  <div class="week-num">Vecka {w["n"]}</div>
  <div class="opener-title">{html.escape(w["title"])}</div>
  <p style="color:#7A5662;margin-bottom:4mm">Theme: <strong>{html.escape(w["theme"])}</strong> · {w["phase"]} (A2 → B1)</p>
  {window("WEEK OBJECTIVES · measured on Day 49", '<div style="padding:3mm 4mm 1mm 4mm" class="week-objectives">' + obj_html + '</div>')}
  <div class="daylist">{"".join(rows)}</div>
  <p style="font-family:Pixel;font-size:8pt;color:#C2416A">Tick the box when a day is done ✓ · <a href="#key-week-7">answers for this week</a></p>
</section>'''


def day_page(w, d):
    sec = day_section(w["txt"], d)
    m = re.match(r"## Day (\d+) — (.+)", sec)
    title = m.group(2)
    rest = sec[m.end():]
    parts = re.split(r"^### (Block \d+ — .+?\((\d+) min\))\s*$", rest, flags=re.M)
    meta_md, blocks = parts[0], []
    for i in range(1, len(parts), 3):
        blocks.append((parts[i], int(parts[i + 1]), parts[i + 2]))
    meta_html = pandoc(re.sub(r"(?<=\S)\n(\*\*)", r"\n\n\1", meta_md.strip()))
    bar = "".join(f'<span class="c-{kind_of(h)}" style="width:{mins/2.4:.2f}%">{mins}</span>' for h, mins, _ in blocks)
    body = []
    for h, mins, md in blocks:
        kind = kind_of(h)
        mh = re.match(r"Block (\d+) — (.+?) \((\d+) min\)", h)
        num, name = mh.group(1), mh.group(2)
        frag = pandoc(prep_block_md(md, kind).replace("DAYNUM", str(d)))
        body.append(f'''<div class="b-{kind}">
  <div class="block-head"><div class="tab"><span class="bl">BLOCK</span><span class="bn">{num}</span></div>
    <div class="txt"><h3>{html.escape(name)}</h3><span class="min">{mins} min</span></div>
    <div class="pic"><img src="img/{BLOCK_PIC[kind]}.jpg"></div></div>
  {frag}
</div>''')
    head = f'''<div class="win day-title"><div class="win-bar"><span>day_{d:03d}.txt</span><span class="ctl">— □ ×</span></div><div class="win-body">
  <div class="dnum">Dag {d}</div>
  <h2 class="day-head">Day {d} — {html.escape(title)}</h2>
  <div class="meta">{meta_html}</div>
  <div class="timebar">{bar}</div>
  <div class="navlinks"><a href="#week-{w["n"]}">↑ Week {w["n"]}</a> &nbsp;·&nbsp; <a href="#key-{d}">facit for Day {d} →</a></div>
</div></div>'''
    return f'<section class="day" id="day-{d}">{head}{"".join(body)}</section>'


def kind_of(h):
    hl = h.lower()
    for k, cls in BLOCK_KIND:
        if k in hl:
            return cls
    return "revision"


def key_page(w, d):
    k = key_section(w["txt"], d)
    k = re.sub(r"(?<=\S)\n(\*\*)", r"\n\n\1", k)
    frag = pandoc(k)
    return f'''<section class="key" id="key-week-7">
  <div class="win key-title"><div class="win-bar"><span>facit_week_07.txt</span><span class="ctl">— □ ×</span></div><div class="win-body">
    <img src="img/u13.jpg"><div><div class="sub">no peeking!</div><h2 class="key-head">Answer key · Week {w["n"]}</h2>
    <p style="margin:0;font-size:10pt;color:#7A5662">Do the exercises first, then check. Mark mistakes in red and copy them into your error log.</p></div></div></div>
  <div class="key-day" id="key-{d}"><h3><span>Day {d}</span><a href="#day-{d}">← back to Day {d}</a></h3>{frag}</div>
</section>'''


def main():
    weeks = [parse_week(n) for n in range(1, 17)]
    w7 = weeks[6]
    doc = f'''<!DOCTYPE html><html lang="sv"><head><meta charset="utf-8"><title>Svenska B1 — sample</title>
<link rel="stylesheet" href="style.css"></head><body>
{cover()}{howto()}{contents(weeks)}{week_opener(w7)}{day_page(w7, 43)}{key_page(w7, 43)}
</body></html>'''
    # post-process: wrap reading text (blockquote after "Text:" paragraph) in a window
    soup = BeautifulSoup(doc, "html.parser")
    for bq in soup.find_all("blockquote"):
        if bq.find_parent(class_="details"):
            continue
        prev = bq.find_previous_sibling("p")
        label = "lästext"
        if prev and prev.get_text().startswith("Text:"):
            label = prev.get_text().replace("Text:", "").strip(); prev.decompose()
        wrap = BeautifulSoup(f'<div class="win story"><div class="win-bar"><span>✿ {html.escape(label)}</span><span class="ctl">— □ ×</span></div><div class="win-body"></div></div>', "html.parser")
        box = wrap.div
        bq.replace_with(box)
        box.find("div", class_="win-body").append(bq)
    for td in soup.find_all(["td", "p", "li"]):
        pass
    out = ROOT / "sample.html"
    out.write_text(str(soup))
    import weasyprint
    weasyprint.HTML(str(out), base_url=str(ROOT)).write_pdf(str(ROOT / "Svenska_B1_sample.pdf"))
    print("ok")


if __name__ == "__main__":
    main()
