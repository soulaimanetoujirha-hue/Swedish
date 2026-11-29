# Final Audit Report — Swedish B1 16-Week Master Program

Quality-control pass carried out on **29 November 2026**, before PDF conversion. The programme's structure, stories, exercises, vocabulary and progression were preserved; only corrections and targeted improvements were made. No useful material was removed.

---

## 1. Confirmations

| Check | Result | How it was checked |
|---|---|---|
| All 112 days present, in order (Day 1–112) | ✅ | Script: every `day-N` anchor and `## Day N` heading in `week_01.md`–`week_16.md`, sequence 1…112 |
| **Every day totals exactly 240 minutes** | ✅ **112 / 112** | Script summing the minutes of every block heading (Days 1–97, 99–104, 106, 109, 112) or of the timetable rows on special days (98, 105, 107, 108, 110, 111). Breaks are never counted. |
| Activities inside blocks | ✅ | 68 activities that had no time given were labelled with the minutes that complete their block (e.g. the transcript task in each listening block) |
| Weekly assessments (every Day 7) | ✅ | Six blocks: 45 + 45 + 45 + 45 + 30 + 30 = 240 |
| Mock exams | ✅ | Realistic exam times (60 + 60 + 45 + 25 = 190 min of testing) plus warm-up and scoring = 240 min |
| Answer keys | ✅ | Every day with exercises, comprehension questions or translations has a key; model answers were added for the Phase 3 speaking/writing days that lacked them |
| Internal links and anchors | ✅ 0 broken | Script over all Markdown files in the repository |
| External links | ✅ (see §6) | Every unique URL was requested; all but 6 answer directly; those 6 block automated requests and were confirmed separately or earlier |

---

## 2. YKI exam information — updated from official sources

**Sources (all checked 29 Nov 2026):**
- OPH news 19.11.2026, *YKI tests in Finnish and Swedish going digital*: https://www.oph.fi/en/news/2026/yki-tests-finnish-and-swedish-going-digital
- OPH, *Selecting the right YKI test, the test days* (spring 2027 list): https://www.oph.fi/en/education-and-qualifications/selecting-right-yki-test-test-days
- OPH, *Registering for the YKI test* (procedure, fees, special arrangements): https://www.oph.fi/en/education-and-qualifications/registering-yki-test
- OPH, *Before the YKI test* (test-day rules, digital practice tests): https://www.oph.fi/en/education-and-qualifications/yki-test
- The four official digital practice tests in Swedish (OPH/Inspera), whose instructions state the real test times
- Medis YKI page: https://www.medis.ax/sfi/yki-sv · Migri: https://migri.fi/en/national-certificate-of-language-proficiency-yki-

**Key facts now in the programme:**
- From the start of 2027 **all Finnish and Swedish YKI tests are digital**, taken on a computer at the test centre (no own computer needed); the tasks are similar to the paper test. Paper is possible only with granted special arrangements.
- OPH lists **17.4.2027 (Swedish, all levels, all subtests) as a digital test**; registration **15.3–1.4.2027** (OPH: registration starts at 10:00; Medis: closes 1 April 16:00).
- Times stated in the official digital practice tests: **reading 60 min, writing 60 min (all three tasks), listening 45 min**; answers are saved automatically when time runs out. The speaking time is not stated.
- Digital-format details from the practice tests: adjustable text size/contrast; each listening task heard twice, the file cannot be replayed; writing tasks show a minimum word count and a word counter; speaking tasks are seen and heard, can be answered **only once**, move on at the *Ping!* signal, no going back.
- Registration procedure (Suomi.fi or e-mail login, payment link valid 1–3 days, binding registration), **fee 190 €** for the intermediate level, waiting list, cancellation and refund rules, special arrangements.
- Citizenship subtest pairs re-confirmed on Migri.

**Outdated paper-test descriptions removed or qualified:** "reading and writing in a classroom, listening and speaking in a language studio", "pencil and eraser are given", "clear handwriting", "digital or paper — check the registration", "speaking studio". OPH's general test-day page still contains paper-test wording (pencil, answer sheet, classroom/language lab); the YKI guide now explains that these apply to paper tests (other languages and special arrangements) and that candidates should follow their test centre's instructions. The JYU sample tasks are labelled as paper-era samples whose task types remain valid.

---

## 3. Every file changed and the important corrections

### `SWEDISH_B1_MASTER_PROGRAM.md`
- §2: writing advice changed — type at least one task per week from Week 5 and all exam-style texts from Week 12, because the test is digital.
- §3.1: YKI fact table rewritten (digital test, official subtest times, digital listening/writing/speaking behaviour, practice tests, fee 190 €); outdated classroom/studio row replaced; "Not published" note narrowed to what is really unpublished.
- §3.2: test day marked digital; registration times and payment link added.
- §3.3: Medis B1.2 course re-verified and expanded; **B1.1 prerequisite made explicit**, with the instruction to contact Medis before registering and the note that an A1 starter does not automatically qualify.
- §4 calendar and §9 daily index: Day 10, Day 72, Day 96, Day 106 and the exam row updated (eligibility caveat, digital test).
- §5: new "Special days" note — mock and intensive days follow a printed 240-minute timetable; breaks are not counted.
- §16: mock-exam timing source stated. §18: invented-content statement extended to news items, notices and interviews.

### `swedish_b1_resources/yki_guide.md`
- Major update of §1: new "your test is digital" box; structure table with official digital times; test-day rules (incl. cheating and ID rules); **new §1.6 "What to expect from the digital YKI test"** (OPH facts + practice-test instructions + preparation consequences); §1.8 registration rewritten (procedure, fee, waiting list, binding terms, special arrangements).
- §2: JYU samples labelled as paper-era. §4: strategies adapted to the digital format (navigation, no replay, minimum word count, typing, one attempt per speaking task). §5: mock timings now official for reading/writing/listening. §6: exam-day checklist rewritten for the digital test.

### Weekly files
- **week_01–week_13 (all):** untimed activities inside blocks labelled with minutes (mostly the transcript task in Block 3) so that every block's parts add up.
- **week_02.md:** Day 10 Medis action rewritten — B1.1 prerequisite warning, contact Medis first, full course dates/price/registration period and link.
- **week_04.md (Day 25):** *för* vs *eftersom* explanation corrected — it no longer says *för* can never start a sentence; a comparison table explains their different word classes, positions and word order, that *för* can start a new sentence explaining the previous one, that a *för*-clause cannot precede its main clause, and why *eftersom* is the clear choice for a reason placed first. The *så* (+ inversion) note was corrected so that a common, acceptable pattern is not marked wrong.
- **week_05.md (Day 29):** the related "common mistake" reworded consistently with Day 25.
- **week_06.md (Day 37):** unclear sentence about perfect vs present for "for/since" rewritten.
- **week_07.md (Day 43):** future-tense explanation rewritten: *ska* (plan/promise **and** reported expectation — ***Det ska regna i morgon*** is now explicitly natural and correct), *kommer att* (neutral prediction), *det blir* (future of *vara*, weather/results), *tänker*, present + time; weather presented three natural ways; new common-mistakes list; Exercise A extended and keyed with explanations of accepted alternatives; new Exercise B2 ("say it three ways") with key; extra translation item; Day 49 test item and knowledge-check key aligned. Day 47: a confusing table row removed.
- **week_09.md:** two muddled "common mistake" items (Days 58, 59) rewritten.
- **week_10.md:** Day 64 exercise prompt contained an incorrect form (*varm te*) — corrected to *varmt te*; Day 66 typo *körén* corrected.
- **week_11.md:** Day 76 time allocation clarified (90 min = 60 reading + 30 correction); Medis note — only if accepted, and a correct way to count the course inside 240 minutes; Day 72 heading.
- **week_12.md:** invented-content note; Day 84 header (90 min) and timing note; wrong Swedish *skatteavdrag för hushållsavdrag* corrected to *hushållsavdrag i beskattningen*.
- **week_13.md:** invented-content note; "speaking studio" replaced by the digital set-up; model replies added for Day 88 (Samtal A and C) and sample answers for all 15 situations of Day 89; key sections sorted by day.
- **week_14.md:** invented-content note; Day 96 rewritten with the official digital facts and practice-test behaviour (text size, no replay, minimum word count, one attempt per speaking task, *Ping!*); Day 97 preparation list (computer for typing); **Day 98 rebuilt as an exact 240-minute timetable** with official exam times.
- **week_15.md:** invented-content note; **Day 105 rebuilt as an exact 240-minute timetable**; model answers added for Day 101 (three timed tasks) and Day 102 (Samtal); verb table passive of *bo* marked as not used.
- **week_16.md:** invented-content note; Day 106 registration steps rewritten from OPH (login, payment link, fee, binding terms, waiting list, special arrangements; test listed as digital); **Days 107–108** rebuilt (3 × 45 + 3 × 25 + 30 = 240, previously 210); **Day 110** (previously ≈ 250 incl. a lunch break) and **Day 111** (previously ≈ 110) rebuilt as exact 240-minute timetables with useful activities (listening practice, reading for vocabulary, a typed message, *Situationer* drills, revision); Day 109 exam-day routine updated for the digital test; model answers added for Days 106 and 109.

### Mock exams
- **mock_exam_1.md, mock_exam_2.md, final_mock_exam.md:** writing 55 → **60 min**, listening ≈ 40 → **45 min**, speaking ≈ 25 → **25 min**; writing split 15/25/20; header text about timing sources; "type the writing" instruction (the real test is digital); invented-content note.

### Reference and support files
- **grammar_reference.md:** future-tense row (*ska* incl. reported expectation, *det blir*); *för/eftersom* note in §7.
- **vocabulary_reference.md:** *(ett) plast* → *(en) plast* (gender error).
- **aland_medis_context.md:** Medis course row (prerequisite, registration period, cancellation, link, eligibility caveat); YKI row marked digital.
- **progress_tracker.md:** registration checklist updated (digital test, payment due date).
- **New file:** `FINAL_AUDIT_REPORT.md` (this report).

### Files checked and left unchanged
- `swedish_b1_resources/00_diagnostic_test.md` — answer key and placement table verified; no errors found.
- `swedish_b1_resources/listening_resources.md` — links and descriptions verified; no changes needed.

---

## 4. Consistency audit — what was checked

- **Incorrect Swedish:** pattern scans across all files (adjective agreement after *det är*, *i/på Åland*, *har* + preterite, *att* after modals, possessive + definite noun, BIFF, inversion after *eftersom*, repeated words); manual review of every passage touched in this pass. Real errors found and fixed: *varm te* (prompt), *körén*, *(ett) plast*, *skatteavdrag för hushållsavdrag*, and one model answer that contained a word-order error (Day 88, fixed before saving). All other scan hits are intentional "wrong → right" examples in error tables and exercises.
- **Grammar explanations:** Day 25 and Day 43 corrected (see §3); the grammar reference, Day 29 and the Day 49 test were aligned so that no week contradicts another.
- **Contradictions:** monthly reviews are on Days 28, 56, 84, 112 everywhere; mock timings are identical in the master file, YKI guide, week files and the three mocks; Medis eligibility is phrased the same way in the master file, Week 2, Week 11 and the Åland file.
- **Answer keys:** all present (see §1); missing model answers added for Days 88, 89, 101, 102, 106, 109.
- **Exercises vs lessons:** Day 43 exercises now match the new explanation; Day 25 exercises remain valid.
- **Repeated or unnecessary activities:** none removed; the new activities on Days 107–111 are distinct, purposeful practice.
- **Invented content:** mock exams and Weeks 12–16 now state that notices, news and interviews are invented practice texts even when real organisations are named as the setting.

---

## 5. Medis information (re-verified on the official course page)

https://www.medis.ax/kurser/2816-445105-svenska-b1-2-forberedelsekurs-infor-allmanna-sprakexamen — *Svenska B1.2, förberedelsekurs inför Allmänna språkexamen*, course 445105: 8 sessions, Tuesdays 16:30–18:00, starts 9 Feb 2027, Medis (Skarpansvägen 32, Mariehamn), 48 €, registration 9 Dec 2026 10:00 – 24 Feb 2027 10:00, **prerequisite B1.1**, first session is a trial session (cancel in writing before the second session: medis@mariehamn.ax). The programme now states clearly that a learner starting at A1 does not automatically qualify and should contact Medis to confirm eligibility.

---

## 6. Remaining limitations / information that could not be verified

1. **Not stated by OPH:** the duration of the speaking subtest, the number of tasks/items per subtest and the scoring/conversion formula. The workbook's 25-minute speaking time, item counts, points and "on track for grade 3" thresholds are clearly marked as workbook choices.
2. **Listening pause function:** the Swedish practice-test instructions say the recording can be paused, but the practice player displays that pausing is not possible during playback. The programme tells the learner to check this in the practice test and follow the test-day instructions.
3. **OPH's general test-day page** still contains paper-test wording (pencil, answer sheet, classroom/language lab). Practical arrangements for the digital test in Mariehamn (room, headsets, exact schedule) are not published; the test centre sends them shortly before the test day.
4. **Special arrangements for the digital test:** OPH says further details will be published later.
5. **Fees and dates** can change; they were correct on 29 Nov 2026 and the programme tells the learner to re-check before registering.
6. **Automated link checks:** sverigesradio.se (Klartext, Radio Sweden på lätt svenska), urplay.se, migri.fi and regeringen.ax block automated requests. SR, UR and Migri pages were confirmed with a separate fetch; regeringen.ax could not be fetched automatically today (it opened in the first check of this session) — it is the official Åland Government site. SVT Play items may be geo-restricted outside Sweden.
7. **Earlier Medis A2/B1 course descriptions** come from search results for pages that no longer open; they are labelled as indicative.
8. **Human proofreading:** the Swedish was checked by pattern scans and manual review of all edited passages, not by a native-speaker proofreader. A review by a Swedish teacher (e.g. at Medis) before printing is still recommended, especially for answer keys and model texts.
9. **Transcripts are not audio:** listening transcripts still need a reader or a text-to-speech voice; real audio comes from the verified sources.
