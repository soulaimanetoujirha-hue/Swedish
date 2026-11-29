#!/usr/bin/env python3
"""Render only some sections of book.html for a quick visual check: python3 preview.py day-7 day-98 doc-00_diagnostic_test"""
import sys, weasyprint
from bs4 import BeautifulSoup
s = BeautifulSoup(open("book.html").read(), "html.parser")
keep = set(sys.argv[1:])
for sec in s.body.find_all("section", recursive=False):
    if sec.get("id") not in keep:
        sec.decompose()
open("preview.html", "w").write(str(s))
weasyprint.HTML("preview.html", base_url=".").write_pdf("preview.pdf")
