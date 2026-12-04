/* Svenska B1 · Träning — the textbook as a training app.
   Everything is stored on this device: progress in localStorage, pictures in IndexedDB. */
"use strict";

const LS_KEY = "svb1.trainer.v1";
const INTERVALS = [0, 1, 3, 7, 14, 30, 60, 120];
const BOOK = window.BOOK || { weeks: [], days: {}, sets: {}, items: [] };
const ITEMS = {}; BOOK.items.forEach((it) => (ITEMS[it.id] = it));
const $app = document.getElementById("app");
const PHASES = [
  { n: 1, key: "Phase 1", kicker: "Phase 1 · Weeks 1–4", title: "Foundations", sub: "A1 → A2", color: "var(--p1)", lead: "Present and past tense, nouns and adjectives, word order, everyday Swedish." },
  { n: 2, key: "Phase 2", kicker: "Phase 2 · Weeks 5–11", title: "Building", sub: "A2 → B1", color: "var(--p2)", lead: "Subordinate clauses, perfect tense, future, passive, opinions — work, society, health." },
  { n: 3, key: "Phase 3", kicker: "Phase 3 · Weeks 12–16", title: "YKI exam", sub: "B1 · grade 3", color: "var(--p3)", lead: "Exam tasks, timed practice, mock exams and the final repair plan." },
];
const SLOTS = [
  ["home", "Home screen"], ["phase1", "Phase 1"], ["phase2", "Phase 2"], ["phase3", "Phase 3"],
  ["grammar", "Grammar block"], ["reading", "Reading block"], ["listening", "Listening block"], ["speaking", "Speaking block"],
  ["writing", "Writing block"], ["revision", "Revision block"], ["right", "Right answer ✓"], ["wrong", "Wrong answer ✗"], ["finish", "Session done"],
];
const SET_IC = { table: "▦", exercise: "✎", examples: "💬", mistakes: "✗", story: "📖", listening: "🎧", phrases: "🔊" };
const SET_NAME = { table: "Table", exercise: "Exercise", examples: "Examples", mistakes: "Find the mistake", story: "Story + questions", listening: "Listen + questions", phrases: "Say it aloud" };

// ------------------------------------------------------------------ state
const defaults = { currentDay: 1, progress: {}, slots: {}, crops: {}, reactions: true, voice: "book", autoplay: true, log: {}, lastBackup: null };
let S = load();
function load() { try { return Object.assign({}, defaults, JSON.parse(localStorage.getItem(LS_KEY) || "{}")); } catch (e) { return Object.assign({}, defaults); } }
function save() { localStorage.setItem(LS_KEY, JSON.stringify(S)); }
const today = () => dateStr(new Date());
function dateStr(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function addDays(s, n) { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return dateStr(d); }
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const strip = (h) => { const d = document.createElement("div"); d.innerHTML = h || ""; return d.textContent.trim(); };
function hashNum(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);

// ------------------------------------------------------------------ progress
function rate(id, grade) {
  const t = today();
  const p = S.progress[id] || { box: 0, due: t, lapses: 0, reps: 0 };
  if (grade === 0) { if (p.box > 0) p.lapses = (p.lapses || 0) + 1; p.box = 0; p.due = t; }
  else if (grade === 1) { p.box = Math.max(1, p.box); p.due = addDays(t, Math.max(1, Math.ceil(INTERVALS[p.box] / 2))); }
  else { p.box = Math.min(p.box + 1, INTERVALS.length - 1); p.due = addDays(t, INTERVALS[p.box]); }
  p.reps = (p.reps || 0) + 1; p.last = t; S.progress[id] = p;
  const L = S.log[t] || (S.log[t] = { reviews: 0 }); L.reviews++;
  save();
}
const started = (id) => !!S.progress[id];
function dayOfItem(id) { const s = BOOK.sets[ITEMS[id].set]; return s ? s.day : 0; }
const dueIds = () => Object.keys(S.progress).filter((id) => ITEMS[id] && S.progress[id].due <= today() && dayOfItem(id) <= S.currentDay);
function setStats(sid) { const s = BOOK.sets[sid]; return { n: s.items.length, done: s.items.filter(started).length }; }
function dayStats(d) { let n = 0, done = 0; (BOOK.days[d]?.blocks || []).forEach((b) => b.sets.forEach((sid) => { const st = setStats(sid); n += st.n; done += st.done; })); return { n, done }; }
function weekStats(w) { let n = 0, done = 0; w.days.forEach((d) => { const s = dayStats(d); n += s.n; done += s.done; }); return { n, done }; }
function streak() { let n = 0, d = today(); if (!S.log[d]) d = addDays(d, -1); while (S.log[d]?.reviews) { n++; d = addDays(d, -1); } return n; }

// ------------------------------------------------------------------ pictures (IndexedDB, shared with the first version)
let DB = null, PICS = [];
function openDB() {
  return new Promise((res) => {
    if (!window.indexedDB) return res(null);
    const r = indexedDB.open("svb1-pics", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("pics", { keyPath: "id" });
    r.onsuccess = () => res(r.result); r.onerror = () => res(null);
  });
}
async function loadPics() {
  DB = DB || (await openDB()); if (!DB) return;
  const all = await new Promise((res) => { const q = DB.transaction("pics").objectStore("pics").getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); });
  PICS.forEach((p) => URL.revokeObjectURL(p.url));
  PICS = all.sort((a, b) => (a.id < b.id ? -1 : 1)).map((p) => ({ id: p.id, url: URL.createObjectURL(p.blob) }));
}
function putPic(blob) { return new Promise((res) => { const tx = DB.transaction("pics", "readwrite"); tx.objectStore("pics").put({ id: Date.now() + "-" + Math.random().toString(36).slice(2, 7), blob }); tx.oncomplete = res; tx.onerror = res; }); }
function delPic(id) { return new Promise((res) => { const tx = DB.transaction("pics", "readwrite"); tx.objectStore("pics").delete(id); tx.oncomplete = res; }); }
function resize(file, max = 1100) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); c.toBlob((b) => res(b), "image/jpeg", 0.88); URL.revokeObjectURL(img.src); };
    img.onerror = () => res(null); img.src = URL.createObjectURL(file);
  });
}
function pic(slot, seed) {
  if (!PICS.length) return null;
  const chosen = S.slots[slot] && PICS.find((p) => p.id === S.slots[slot]);
  return chosen ? chosen.url : PICS[hashNum(seed ?? slot) % PICS.length].url;
}
function cropStyle(slot) {
  const c = slot && S.slots[slot] && S.crops[slot];
  if (!c) return "";
  if (c.fit) return "object-fit:contain;background:#FCE4EC";
  return `object-position:${c.x}% ${c.y}%;transform:scale(${c.z});transform-origin:${c.x}% ${c.y}%`;
}
function picWin(label, url, cls = "", slot = "") {
  const body = url ? `<img src="${url}" alt="" style="${cropStyle(slot)}">` : `<div class="nopic">✿<br>Add your pictures<br><button class="btn" data-go="#settings">⚙ Settings</button></div>`;
  const adj = slot && url ? `<button class="adjust" data-go="#crop/${slot}">✎ justera</button>` : "";
  return `<div class="win pic ${cls}"><div class="win-bar"><span>${label}</span>${adj}<span class="ctl">— □ ×</span></div><div class="win-body">${body}</div></div>`;
}
const thumb = (url, slot) => (url ? `<img src="${url}" style="${cropStyle(slot)}">` : `<div class="nopic" style="padding:6px">✿</div>`);

// ------------------------------------------------------------------ speech
let VOICE = null;
function pickVoice() { if (!("speechSynthesis" in window)) return; const vs = speechSynthesis.getVoices(); VOICE = vs.find((v) => /^sv[-_]?SE/i.test(v.lang)) || vs.find((v) => /^sv/i.test(v.lang)) || null; }
if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
// recorded Swedish voice (audio/<id>.ogg); the tablet's own voice is only a fallback
const PLAYER = new Audio(); let PLAYQ = [];
PLAYER.addEventListener("ended", () => { if (PLAYQ.length) playNext(); });
function playNext() { const { au, text } = PLAYQ.shift(); PLAYER.src = `audio/${au}.ogg`; PLAYER.play().catch(() => { if (text) speak(text); else toast("Audio not downloaded yet — go online once"); }); }
function play(aus, texts = []) {
  speechSynthesis?.cancel?.(); PLAYER.pause();
  const list = (Array.isArray(aus) ? aus : [aus]).map((au, i) => ({ au, text: texts[i] || "" }));
  if (S.voice === "tablet" || !list.some((x) => x.au)) { speak(list.map((x) => x.text).join(" ")); return; }
  PLAYQ = list.filter((x) => x.au); playNext();
}
async function prefetch(aus) {
  if (!navigator.onLine || !("caches" in window)) return;
  const c = await caches.open("traning-audio");
  for (const au of aus) { if (!au) continue; const url = `audio/${au}.ogg`; if (!(await c.match(url))) { try { const r = await fetch(url); if (r.ok) await c.put(url, r); } catch (e) { return; } } }
}
function dayAudio(d) { const out = []; (BOOK.days[d]?.blocks || []).forEach((b) => b.sets.forEach((sid) => { const st = BOOK.sets[sid]; (st.au || []).forEach((a) => out.push(a)); st.items.forEach((id) => out.push(ITEMS[id].au)); })); return out.filter(Boolean); }
async function downloadAll() {
  const all = [...new Set(BOOK.items.map((it) => it.au).concat(...Object.values(BOOK.sets).map((s) => s.au || [])).filter(Boolean))];
  const c = await caches.open("traning-audio"); let n = 0;
  const work = all.slice(); const btn = document.querySelector("[data-dlall]");
  async function worker() { while (work.length) { const au = work.shift(); const url = `audio/${au}.ogg`; if (!(await c.match(url))) { try { const r = await fetch(url); if (r.ok) await c.put(url, r); } catch (e) {} } n++; if (btn && n % 50 === 0) btn.textContent = `Downloading… ${Math.round((100 * n) / all.length)}%`; } }
  await Promise.all([1, 2, 3, 4, 5, 6].map(worker));
  toast("All audio saved for offline ✓"); if (btn) btn.textContent = "✓ All audio downloaded";
}

function speak(text, rate = 0.9) {
  if (!("speechSynthesis" in window)) return toast("No speech on this device");
  speechSynthesis.cancel();
  const t = strip(String(text)).replace(/\(.*?\)/g, "").replace(/[…_]+/g, " ");
  t.split(/(?<=[.!?])\s+/).forEach((part) => { const u = new SpeechSynthesisUtterance(part); u.lang = "sv-SE"; if (VOICE) u.voice = VOICE; u.rate = rate; speechSynthesis.speak(u); });
}

// ------------------------------------------------------------------ ui helpers
const win = (label, body, cls = "") => `<div class="win ${cls}"><div class="win-bar"><span>${label}</span><span class="ctl">— □ ×</span></div><div class="win-body">${body}</div></div>`;
const topbar = (back, crumb) => `<div class="top"><button class="back" data-go="${back}">← Tillbaka</button><span class="crumb">${crumb}</span></div>`;
function toast(msg) { document.querySelectorAll(".toast").forEach((x) => x.remove()); const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 1800); }
function go(h) { if (location.hash === h) render(); else location.hash = h; }
const weekOfDay = (d) => BOOK.weeks.find((w) => w.days.includes(+d));

// ------------------------------------------------------------------ views
function viewHome() {
  const due = dueIds().length, d = S.currentDay, ds = dayStats(d), tday = BOOK.days[d], wk = weekOfDay(d)?.n || 1;
  const phases = PHASES.map((p) => {
    let n = 0, done = 0; BOOK.weeks.filter((w) => w.phase === p.key).forEach((w) => { const s = weekStats(w); n += s.n; done += s.done; });
    return `<button class="phasecard" style="--pc:${p.color}" data-go="#phase/${p.n}"><div class="pbar">${p.kicker}</div>
      <div class="ppic">${thumb(pic("phase" + p.n), "phase" + p.n)}</div><div class="pt">${p.title}</div><div class="ps">${p.sub}</div><div class="pbar2"><i style="width:${pct(done, n)}%"></i></div></button>`;
  }).join("");
  return `<div class="opener">
    <div class="kicker">svenska_b1.exe ✿ träning</div>
    <div class="title t-xl">Svenska B1</div>
    <div class="script s-l">träna varje dag</div>
    <div class="bigpic tilt-l">${picWin("home.jpg", pic("home"), "", "home")}</div>
    <div class="dayset"><span class="lbl">Jag är på</span><span class="stepper"><button data-day="-1">−</button><span class="val">Dag ${d}</span><button data-day="1">+</button></span></div>
  </div>
  <button class="bigbtn green" data-go="#train/review" ${due ? "" : "disabled"}><span>Dagens repetition<small>${due ? "what your memory needs today" : "nothing to repeat yet — train a day first"}</small></span><span class="n">${due}</span></button>
  ${tday ? `<button class="bigbtn" data-go="#day/${d}"><span>Fortsätt · Dag ${d}<small>${esc(tday.title)}</small></span><span class="n">${ds.done}/${ds.n}</span></button>` : ""}
  <div class="phases">${phases}</div>
  <div class="tiles">
    <button class="tile" data-go="#week/${wk}"><span class="ic">📅</span>Vecka ${wk}</button>
    <button class="tile" data-go="#train/words/all"><span class="ic">▦</span>Ordkort</button>
    <button class="tile" data-go="#train/hard/all"><span class="ic">!</span>Svåra</button>
    <button class="tile" data-go="#settings"><span class="ic">⚙</span>Inställningar</button>
  </div>
  ${win("statistik", `<div class="stats">
    <div class="stat"><b>${streak()} 🔥</b><span>days in a row</span></div>
    <div class="stat"><b>${S.log[today()]?.reviews || 0}</b><span>answers today</span></div>
    <div class="stat"><b>${Object.values(S.progress).filter((p) => p.box >= 3).length}</b><span>in long-term memory</span></div>
    <div class="stat"><b>${Object.keys(S.progress).length}/${BOOK.items.length}</b><span>trained</span></div></div>
    ${!S.lastBackup && Object.keys(S.progress).length > 30 ? `<p class="note" style="margin:10px 0 0">💾 Everything lives only on this tablet. <a href="#settings">Save a backup</a> now and then.</p>` : ""}`)}`;
}

function viewPhase(n) {
  const p = PHASES[n - 1]; if (!p) return viewHome();
  const ws = BOOK.weeks.filter((w) => w.phase === p.key);
  return topbar("#home", "svenska b1 / " + p.title.toLowerCase()) + `<div class="opener">
    <div class="kicker">${p.kicker}</div><div class="title t-xl" style="color:${p.color}">${p.title}</div><div class="script s-l">${p.sub}</div>
    <div class="bigpic tilt-l">${picWin(`phase-${n}.jpg`, pic("phase" + n), "", "phase" + n)}</div><p class="lead">${p.lead}</p></div>
    ${ws.map((w) => { const s = weekStats(w); const locked = w.days[0] > S.currentDay;
      return `<button class="weekcard ${locked ? "locked" : ""}" data-go="#week/${w.n}"><div class="wpic">${thumb(pic("week", "w" + w.n))}</div>
        <div class="grow"><div class="wn">Vecka ${w.n}</div><div class="wt">${esc(w.title)}</div>${w.theme ? `<div class="wth">Theme: ${esc(w.theme)}</div>` : ""}</div>
        <span class="bar"><i style="width:${pct(s.done, s.n)}%"></i></span></button>`; }).join("")}`;
}

function viewWeek(n) {
  const w = BOOK.weeks.find((x) => x.n === +n); if (!w) return viewHome();
  const ph = PHASES.find((p) => p.key === w.phase) || PHASES[0];
  const rows = w.days.map((d) => { const D = BOOK.days[d], s = dayStats(d), full = s.n && s.done === s.n;
    return `<button class="dayrow ${d % 7 === 0 ? "test" : ""} ${d > S.currentDay ? "future" : ""}" data-go="#day/${d}"><span class="dn">Day ${d}</span><span class="dt">${esc(D.title)}</span>
      <span class="bar"><i style="width:${pct(s.done, s.n)}%"></i></span><span class="tick ${full ? "on" : ""}">${full ? "✓" : ""}</span></button>`; }).join("");
  return topbar("#phase/" + ph.n, `${ph.title.toLowerCase()} / vecka ${w.n}`) + `
    <div class="weektop"><div><div class="script s-l">Vecka ${w.n}</div><div class="title t-l">${esc(w.title)}</div>
      <p class="muted" style="margin:6px 0 0">${w.theme ? `Theme: <b>${esc(w.theme)}</b> · ` : ""}${ph.kicker.split(" · ")[0]} (${ph.sub})</p></div>
      <div class="tilt-r">${picWin(`week_${String(w.n).padStart(2, "0")}.exe`, pic("week", "w" + w.n))}</div></div>
    ${w.objectives.length ? win("week objectives", `<div class="objectives"><ul>${w.objectives.map((o) => `<li>${o}</li>`).join("")}</ul></div>`) : ""}
    ${rows}`;
}

function viewDay(d) {
  const D = BOOK.days[d]; if (!D) return viewHome();
  const w = weekOfDay(d), s = dayStats(d);
  const bar = D.blocks.map((b) => `<span class="c-${b.kind}" style="width:${b.mins / 2.4}%">${b.mins}</span>`).join("");
  const blocks = D.blocks.map((b) => {
    const sets = b.sets.map((sid) => { const st = BOOK.sets[sid], ss = setStats(sid);
      const target = st.kind === "story" || st.kind === "listening" ? `#read/${sid}` : `#train/set/${sid}`;
      return `<button class="setbtn" data-go="${target}"><span class="ic">${SET_IC[st.kind]}</span><span class="st"><b>${esc(st.title)}</b><span>${SET_NAME[st.kind]}${ss.n ? " · " + ss.n : ""}</span></span><span class="pc">${ss.n ? `${ss.done}/${ss.n}` : ""}</span></button>`; }).join("");
    return `<div class="block b-${b.kind}"><div class="blockhead"><div class="tab"><span class="bl">BLOCK</span><span class="bn">${b.num}</span></div>
      <div class="txt"><h3>${esc(b.name)}</h3><span class="min">${b.mins} min</span></div><div class="sticker">${thumb(pic(b.kind, b.kind), b.kind)}</div></div>
      ${sets ? `<div class="sets">${sets}</div>` : `<div class="noset">${b.kind === "speaking" || b.kind === "writing" ? "Do this block in the book (speaking / writing)." : "Nothing to train here — do this block in the book."}</div>`}</div>`;
  }).join("");
  return topbar("#week/" + w.n, `vecka ${w.n} / dag ${d}`) + win(`day_${String(d).padStart(3, "0")}.txt`, `<div class="daytitle">
      <div class="dnum">Dag ${d}</div><h2>${esc(D.title)}</h2>${D.objectives ? `<div class="muted">${D.objectives}</div>` : ""}<div class="timebar">${bar}</div></div>`) + `
    <button class="bigbtn" data-go="#train/day/${d}" ${s.n ? "" : "disabled"}><span>▶ Träna hela dagen<small>all exercises, tables and sentences of Day ${d}</small></span><span class="n">${s.done}/${s.n}</span></button>
    ${blocks}
    ${D.model ? win("writing model ✎", `<p style="margin:0">${D.model}</p>`) : ""}
    <div class="row" style="justify-content:space-between;margin-top:10px">
      ${BOOK.days[d - 1] ? `<button class="btn" data-go="#day/${d - 1}">← Dag ${d - 1}</button>` : "<span></span>"}
      ${BOOK.days[d + 1] ? `<button class="btn" data-go="#day/${d + 1}">Dag ${d + 1} →</button>` : ""}</div>`;
}

function viewRead(sid) {
  const st = BOOK.sets[sid]; if (!st) return viewHome();
  const listen = st.kind === "listening";
  const body = (st.text || []).map((p, i) => `<p>${p} <button class="iconbtn say" data-sayline="${i}">🔊</button></p>`).join("");
  return topbar("#day/" + st.day, `dag ${st.day} / ${listen ? "lyssna" : "läsa"}`) +
    `<div class="title t-m">${esc(st.title)}</div><p class="muted">${listen ? "Listen twice without reading. Then answer the questions. Open the text only to check." : "Read the text (tap 🔊 to hear a line). Then answer the questions."}</p>
    <div class="row" style="margin-bottom:14px"><button class="btn blue fill" data-sayall>🔊 ${listen ? "Spela upp" : "Läs hela texten"}</button>
      ${listen ? `<button class="btn blue" data-toggle="text">Visa texten</button>` : ""}${st.translation ? `<button class="btn" data-toggle="trans">English</button>` : ""}</div>
    <div id="text" class="${listen ? "hidden" : ""}">${win(listen ? "transcript.txt" : "lästext.txt", `<div class="story">${body}</div>
      ${st.translation ? `<div class="trans hidden" id="trans"><div class="lab">English</div>${st.translation.split("\n").map((l) => `<p style="margin:0 0 6px">${l}</p>`).join("")}</div>` : ""}`)}</div>
    ${st.items.length ? `<button class="bigbtn" data-go="#train/set/${sid}"><span>Svara på frågorna</span><span class="n">${setStats(sid).done}/${st.items.length}</span></button>` : ""}`;
}

// ------------------------------------------------------------------ training
let T = null;
function startTraining(kind, arg) {
  let ids = [], title = "", back = "#home";
  if (kind === "set" && BOOK.sets[arg]) { const st = BOOK.sets[arg]; ids = st.items.slice(); title = st.title; back = st.kind === "story" || st.kind === "listening" ? `#read/${arg}` : `#day/${st.day}`; }
  else if (kind === "day") { (BOOK.days[arg]?.blocks || []).forEach((b) => b.sets.forEach((sid) => ids.push(...BOOK.sets[sid].items))); title = "Dag " + arg; back = "#day/" + arg; }
  else if (kind === "review") { ids = shuffle(dueIds()); title = "Dagens repetition"; }
  else if (kind === "words") {
    const pool = BOOK.items.filter((it) => it.type === "cell" && dayOfItem(it.id) <= S.currentDay && BOOK.sets[it.set].cols.some((c) => /swedish/i.test(c)));
    const due = pool.filter((it) => started(it.id) && S.progress[it.id].due <= today()).map((it) => it.id);
    const fresh = pool.filter((it) => !started(it.id)).sort((a, b) => dayOfItem(a.id) - dayOfItem(b.id)).slice(0, 20).map((it) => it.id);
    ids = shuffle(due).concat(fresh); title = "Ordkort";
  } else if (kind === "hard") { ids = shuffle(Object.keys(S.progress).filter((id) => ITEMS[id] && ((S.progress[id].lapses || 0) >= 2 || S.progress[id].box === 0))); title = "Svåra"; }
  T = { key: kind + "/" + arg, title, back, queue: ids.filter((id) => ITEMS[id]), total: ids.length, done: 0, wrong: 0, phase: "ask", result: null, typed: [], hideFor: null };
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

const norm = (s) => strip(s).toLowerCase().replace(/\(.*?\)/g, " ").replace(/[.,!?;:"'“”«»…·]/g, " ").replace(/\s+/g, " ").trim();
function variants(ans) {
  const a = strip(ans).replace(/\(.*?\)/g, "");
  const out = new Set([norm(a)]);
  a.split(/\s*\/\s*|\s+or\s+|\s*;\s*|,\s*(?:also|or)\s+/).forEach((x) => out.add(norm(x)));
  return [...out].filter(Boolean);
}
function isCorrect(typed, ans) {
  const t = norm(typed); if (!t) return false;
  const st = (x) => x.replace(/^(en|ett|att) /, "");
  return variants(ans).some((v) => v === t || st(v) === st(t));
}
function sayText(it) {
  if (it.type === "cell") { const cols = BOOK.sets[it.set].cols; return it.cells.filter((c, k) => !/english|rule|meaning|note|group/i.test(cols[k] || "")).join(", "); }
  if (it.type === "qa") return /[åäö]|\b(jag|det|är|och|hon|han|vi|de)\b/i.test(strip(it.a)) ? it.a : it.q;
  return it.sv || it.right || "";
}

function itemView(it) {
  const asking = T.phase === "ask";
  let q = "", input = "", answer = "", ask = "", mode = "self";
  if (it.type === "cell") {
    const st = BOOK.sets[it.set];
    if (T.hideFor !== it.id) { T.hideCol = it.hide.length ? it.hide[hashNum(it.id + T.done + T.wrong) % it.hide.length] : 1; T.hideFor = it.id; }
    const h = T.hideCol, col = st.cols[h] || "";
    mode = /english|rule|meaning|note/i.test(col) || strip(it.cells[h]).length > 30 ? "self" : "type";
    ask = `FYLL I · ${esc(col.toUpperCase())}`;
    q = `<table class="mini"><tr>${st.cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr><tr>${it.cells.map((c, k) => (k === h ? `<td class="hid">${asking ? "?" : c}</td>` : `<td>${c}</td>`)).join("")}</tr></table>`;
    answer = it.cells[h];
  } else if (it.type === "qa") {
    mode = /^(rätt|fel)\.?$/i.test(strip(it.a)) ? "rf" : it.check === "type" && it.a ? "type" : "self";
    ask = esc(BOOK.sets[it.set].title.toUpperCase()).slice(0, 80);
    q = `<div class="q ${strip(it.q).length > 40 ? "long" : ""}">${it.q.replace(/_{3,}/g, '<span class="gap"></span>')}</div>`;
    answer = it.a || "<span class='muted'>No fixed answer — compare with the book or ask your teacher.</span>";
  } else if (it.type === "cloze") {
    mode = "cloze"; ask = "FYLL I DET SOM SAKNAS";
    let k = 0;
    const h = it.sv.replace(/<b>(.*?)<\/b>/g, (m, g) => { const i = k++; return asking ? `<input class="gapin" data-gap="${i}" autocomplete="off" autocapitalize="off" spellcheck="false">` : `<b>${g}</b>`; });
    q = `<div class="q long">${h}</div><div class="sub">${it.en}</div>`; answer = it.sv;
  } else if (it.type === "sentence") {
    ask = "VAD BETYDER DET?"; q = `<div class="q long">${it.sv}</div>`; answer = it.en;
  } else if (it.type === "fix") {
    mode = "type"; ask = "HITTA FELET · write the correct sentence"; q = `<div class="wrongline">✗ ${it.wrong}</div>`; answer = it.right;
  } else if (it.type === "phrase") {
    mode = "say"; ask = "SÄG DET HÖGT · listen and repeat";
    q = `<div class="q long">${it.sv}</div><div class="row" style="justify-content:center;margin-top:14px"><button class="btn blue fill" data-say="${esc(strip(it.sv))}" data-au="${it.au || ""}">🔊 Lyssna</button></div>`;
  }
  T.mode = mode; T.answer = answer;
  const keys = `<div class="keys"><button type="button" data-key="å">å</button><button type="button" data-key="ä">ä</button><button type="button" data-key="ö">ö</button><button type="submit" class="go">Kolla ✓</button></div>`;
  if (asking && mode === "type") input = `<form class="answerin" id="ansform"><input id="typed" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="skriv här…">${keys}</form>`;
  if (asking && mode === "cloze") input = `<form class="answerin" id="ansform">${keys}</form>`;
  let res = "";
  if (!asking && mode !== "say") {
    const r = T.result;
    const verdict = r === true ? `<div class="verdict ok">✓ Rätt!</div>` : r === false ? `<div class="verdict no">✗ Inte riktigt</div>` : "";
    const yours = r === false && T.typed.some(Boolean) ? `<div class="yours">${esc(T.typed.join(" · "))}</div>` : "";
    const why = it.type === "fix" && it.note ? `<div class="why">${it.note}</div>` : "";
    res = `<div class="ans">${verdict}${yours}<div class="right">${answer}</div>${why}
      <div class="row" style="justify-content:center;margin-top:8px"><button class="iconbtn" data-say="${esc(strip(sayText(it)))}" data-au="${it.au || ""}">🔊</button></div></div>`;
  }
  const reactUrl = !asking && S.reactions && T.result !== null ? pic(T.result ? "right" : "wrong", it.id + T.done) : null;
  const react = reactUrl ? `<div class="react ${T.result ? "ok" : "no"}"><img src="${reactUrl}"></div>` : "";
  const mascot = asking && PICS.length ? `<div class="mascot"><img src="${pic("mascot", it.set)}"></div>` : "";
  return { html: `<div class="card"><div class="ask">${ask}</div>${q}${input}${res}${react}${mascot}</div>`, mode };
}

function viewTrain() {
  if (!T) return viewHome();
  if (!T.queue.length) {
    const url = pic("finish", T.key + T.done);
    return topbar(T.back, "klart") + win("klart.exe ✿", `<div class="finish"><div class="script s-l">bra jobbat!</div>
      ${url ? `<div class="fpic tilt-l">${picWin("klart.jpg", url)}</div>` : ""}
      <p style="font-size:20px">${T.total ? `<b>${T.done}</b> done${T.wrong ? ` · <b>${T.wrong}</b> practised again` : ""}` : "Nothing to train here right now."}</p>
      <div class="row" style="justify-content:center"><button class="btn fill" data-go="${T.back}">Tillbaka</button><button class="btn" data-go="#home">Hem</button></div></div>`);
  }
  const it = ITEMS[T.queue[0]], st = BOOK.sets[it.set], v = itemView(it), left = T.queue.length;
  let acts;
  if (T.phase === "ask") {
    acts = v.mode === "rf" ? `<div class="actions two"><button class="act good" data-rf="rätt">Rätt</button><button class="act again" data-rf="fel">Fel</button></div>`
      : v.mode === "say" ? `<div class="actions two"><button class="act again" data-rate="0">Igen</button><button class="act good" data-rate="2">Jag kunde ✓</button></div>`
      : `<div class="actions one"><button class="act show" data-reveal>${v.mode === "type" || v.mode === "cloze" ? "Vet inte — visa svaret" : "Visa svaret"}</button></div>`;
  } else {
    const rec = T.result === true ? 2 : T.result === false ? 0 : -1;
    acts = `<div class="actions"><button class="act again ${rec === 0 ? "glow" : ""}" data-rate="0">Igen<small>again now</small></button><button class="act hard" data-rate="1">Svårt<small>${label(it.id, 1)}</small></button><button class="act good ${rec === 2 ? "glow" : ""}" data-rate="2">Bra<small>${label(it.id, 2)}</small></button></div>
      ${T.result === false && T.typed.some(Boolean) ? `<button class="overrule" data-rate="2">My answer was also right → count it as Bra</button>` : ""}`;
  }
  const kind = BOOK.days[st.day]?.blocks.find((b) => b.num === st.block)?.kind || "grammar";
  return `<div class="top"><button class="back" data-go="${T.back}">← Sluta</button><span class="crumb">${esc(T.title).toLowerCase()} · dag ${st.day}</span><span class="note">${left} kvar</span></div>
    <div class="progress"><i style="width:${pct(T.done, T.done + left)}%"></i></div>
    <div class="b-${kind}">${win(`${SET_NAME[st.kind].toLowerCase()} ${S.progress[it.id] ? "· box " + S.progress[it.id].box : "· ny"}`, v.html)}</div>${acts}`;
}
function label(id, g) { const p = S.progress[id] || { box: 0 }; const box = g === 1 ? Math.max(1, p.box) : Math.min(p.box + 1, INTERVALS.length - 1); const d = g === 1 ? Math.max(1, Math.ceil(INTERVALS[box] / 2)) : INTERVALS[box]; return d === 1 ? "tomorrow" : `in ${d} days`; }
function check() {
  const it = ITEMS[T.queue[0]];
  if (T.mode === "type") { const v = document.getElementById("typed").value; T.typed = [v]; T.result = isCorrect(v, T.answer); }
  else if (T.mode === "cloze") { const vals = [...document.querySelectorAll(".gapin")].map((x) => x.value); T.typed = vals; T.result = it.gaps.every((g, i) => isCorrect(vals[i] || "", g)); }
  T.phase = "show"; render();
}
function next(grade) {
  const id = T.queue.shift(); rate(id, grade);
  if (grade === 0) { T.wrong++; T.queue.splice(Math.min(3, T.queue.length), 0, id); } else T.done++;
  T.phase = "ask"; T.result = null; T.typed = []; T.hideFor = null; render();
}

// ------------------------------------------------------------------ settings
let SLOTPICK = null;
function pickerModal() {
  return SLOTPICK ? `<div class="modal" data-closemodal>${win("choose a picture · " + esc(SLOTS.find((s) => s[0] === SLOTPICK)[1]), `<div class="pics"><button class="p" data-setslot="">random</button>${PICS.map((p) => `<button class="p" data-setslot="${p.id}"><img src="${p.url}"></button>`).join("")}</div>`)}</div>` : "";
}

// ------------------------------------------------------------------ adjust a picture inside its frame
const WIDE_SLOTS = ["home", "phase1", "phase2", "phase3"];
function viewCrop(slot) {
  const name = (SLOTS.find((s) => s[0] === slot) || [slot, slot])[1];
  const p = S.slots[slot] && PICS.find((x) => x.id === S.slots[slot]);
  const back = WIDE_SLOTS.includes(slot) ? (slot === "home" ? "#home" : "#phase/" + slot.slice(-1)) : "#settings";
  if (!p) return topbar(back, "justera bild") + win("justera · " + esc(name), `<p>First choose which picture goes here.</p><button class="btn fill" data-pickslot="${slot}">Välj bild</button>`);
  const c = S.crops[slot] || { x: 50, y: 50, z: 1, fit: false };
  return topbar(back, "justera bild · " + esc(name).toLowerCase()) + `
    <p class="center muted" style="margin-top:0">Drag the picture with your finger to choose what shows. Pinch or use the slider to zoom.</p>
    <div class="cropframe ${WIDE_SLOTS.includes(slot) ? "" : "square"}" id="cropframe">
      <div class="win pic"><div class="win-bar"><span>${esc(name)}</span><span class="ctl">— □ ×</span></div>
      <div class="win-body"><img id="cropimg" src="${p.url}" draggable="false" style="${cropStyle(slot)}"></div></div></div>
    <div class="cropctl">
      <label class="lbl">Zoom</label><input type="range" id="cropzoom" min="1" max="3" step="0.02" value="${c.z}" ${c.fit ? "disabled" : ""}>
    </div>
    <div class="row" style="justify-content:center;margin:14px 0">
      <button class="btn ${c.fit ? "fill" : ""}" data-cropfit>${c.fit ? "✓ " : ""}Hela bilden</button>
      <button class="btn" data-cropreset>Återställ</button>
      <button class="btn" data-pickslot="${slot}">Byt bild</button>
      <button class="btn fill" data-go="${back}">Klar ✓</button>
    </div>`;
}
function attachCrop(slot) {
  const frame = document.querySelector("#cropframe .win-body"), img = document.getElementById("cropimg"), zoom = document.getElementById("cropzoom");
  if (!frame || !img) return;
  const c = Object.assign({ x: 50, y: 50, z: 1, fit: false }, S.crops[slot]);
  const apply = () => { S.crops[slot] = Object.assign({}, c); img.setAttribute("style", cropStyle(slot)); };
  const pts = new Map(); let start = null;
  frame.style.touchAction = "none";
  frame.addEventListener("pointerdown", (e) => { frame.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); start = { c: Object.assign({}, c), pts: new Map([...pts].map(([k, v]) => [k, Object.assign({}, v)])) }; });
  frame.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId) || c.fit) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = frame.getBoundingClientRect();
    if (pts.size === 1 && start.pts.size === 1) {
      const s0 = [...start.pts.values()][0], now = pts.get(e.pointerId);
      c.x = Math.max(0, Math.min(100, start.c.x - ((now.x - s0.x) / r.width) * 120 / c.z));
      c.y = Math.max(0, Math.min(100, start.c.y - ((now.y - s0.y) / r.height) * 120 / c.z));
    } else if (pts.size === 2 && start.pts.size === 2) {
      const d = (m) => { const [a, b] = [...m.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
      c.z = Math.max(1, Math.min(3, start.c.z * (d(pts) / d(start.pts))));
      zoom.value = c.z;
    }
    apply();
  });
  const end = (e) => { pts.delete(e.pointerId); start = { c: Object.assign({}, c), pts: new Map([...pts].map(([k, v]) => [k, Object.assign({}, v)])) }; save(); };
  frame.addEventListener("pointerup", end); frame.addEventListener("pointercancel", end);
  zoom.addEventListener("input", () => { c.z = +zoom.value; apply(); save(); });
}

function viewSettings() {
  const slot = (k, l) => { const p = S.slots[k] && PICS.find((x) => x.id === S.slots[k]);
    return `<div class="slot"><button class="p" data-pickslot="${k}">${p ? `<img src="${p.url}" style="${cropStyle(k)}">` : "random"}</button><div class="l">${l}</div>
      <div class="row" style="justify-content:center;gap:6px;margin-top:4px"><button class="btn mini" data-pickslot="${k}">Välj</button>${p ? `<button class="btn mini" data-go="#crop/${k}">✎ Justera</button>` : ""}</div></div>`; };
  return topbar("#home", "inställningar") +
    win("bilder ✿ your pictures", `<p class="note" style="margin-top:0">Add pictures from your gallery. They are saved only on this tablet.</p>
      <div class="pics">${PICS.map((p) => `<div class="p"><img src="${p.url}"><button class="x" data-delpic="${p.id}">×</button></div>`).join("")}</div>
      <div class="row" style="margin-top:12px"><button class="btn fill" data-addpic>+ Add pictures</button><span class="note">${PICS.length} pictures</span></div>`) +
    win("where each picture goes", `<p class="note" style="margin-top:0">Tap a place to choose its picture. "random" = one of yours, chosen automatically.</p>
      <div class="slots">${SLOTS.map(([k, l]) => slot(k, l)).join("")}</div>
      <label style="display:flex;gap:10px;align-items:center;margin-top:14px;font-weight:800"><input type="checkbox" id="reactions" ${S.reactions ? "checked" : ""} style="width:22px;height:22px"> Show a reaction picture after each answer</label>`) +
    win("studier", `<div class="field"><label>I am on day (book)</label><input type="number" min="1" max="112" id="set-day" value="${S.currentDay}"></div>
      <div class="row"><button class="btn fill" data-savesettings>Spara</button><button class="btn" data-say="Hej! Jag heter Nadia och jag bor i Mariehamn." data-au="${(BOOK.items.find((x) => /Jag heter Nadia och jag bor i Mariehamn/.test(strip(x.sv || ""))) || {}).au || ""}">🔊 Test the voice</button></div>
      <div class="field" style="margin-top:12px"><label>Voice</label><select id="voice"><option value="book" ${S.voice !== "tablet" ? "selected" : ""}>Recorded Swedish voice (recommended)</option><option value="tablet" ${S.voice === "tablet" ? "selected" : ""}>Tablet's own voice</option></select></div>
      <label style="display:flex;gap:10px;align-items:center;font-weight:800"><input type="checkbox" id="autoplay" ${S.autoplay ? "checked" : ""} style="width:22px;height:22px"> Play the answer automatically</label>
      <div class="row" style="margin-top:12px"><button class="btn blue fill" data-dlall>⬇ Download all audio for offline (≈ 45 MB)</button></div>
      <p class="note">Each day's audio is also saved automatically when you open that day online.</p>
      <p class="note">${VOICE ? "Swedish voice: " + esc(VOICE.name) : "No Swedish voice yet: Samsung Settings → General management → Text-to-speech → Google Speech Services → install Svenska."}</p>`) +
    win("backup 💾", `<p class="note" style="margin-top:0">Your progress is saved only in this app on this tablet. Save a backup file now and then (e.g. to Google Drive).</p>
      <div class="row"><button class="btn fill" data-export="0">Save backup</button><button class="btn" data-export="1">Backup with pictures</button><button class="btn" data-import>Restore</button></div>
      <p class="note">${S.lastBackup ? "Last backup: " + new Date(S.lastBackup).toLocaleDateString() : "No backup yet."}</p>`) +
    win("om appen", `<p class="note" style="margin:0">${BOOK.items.length} training items from ${Object.keys(BOOK.days).length} days of the textbook. Review schedule: again now → 1 → 3 → 7 → 14 → 30 → 60 → 120 days.<br><button class="btn danger" data-reset style="margin-top:10px">Reset progress</button></p>`);
}

// ------------------------------------------------------------------ backup
async function exportBackup(withPics) {
  const data = { app: "svb1-trainer", version: 1, date: new Date().toISOString(), state: S, pictures: [] };
  if (withPics && DB) {
    const all = await new Promise((res) => { const q = DB.transaction("pics").objectStore("pics").getAll(); q.onsuccess = () => res(q.result || []); });
    for (const p of all) data.pictures.push({ id: p.id, data: await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(p.blob); }) });
  }
  S.lastBackup = Date.now(); data.state = S; save();
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
  a.download = `svenska-b1-traning-${today()}${withPics ? "-bilder" : ""}.json`; document.body.appendChild(a); a.click(); a.remove();
  toast("Backup saved ✓"); render();
}
async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== "svb1-trainer") throw new Error();
    if (!confirm("Replace the progress on this tablet with this backup?")) return;
    S = Object.assign({}, defaults, data.state); save();
    if (data.pictures?.length && DB) for (const p of data.pictures) await putPic(await (await fetch(p.data)).blob());
    await loadPics(); toast("Backup restored ✓"); go("#home");
  } catch (e) { alert("This file could not be read as a backup."); }
}

// ------------------------------------------------------------------ router + events
function render() {
  const [view, a, b] = (location.hash || "#home").slice(1).split("/");
  let html;
  if (view === "phase") html = viewPhase(+a);
  else if (view === "week") html = viewWeek(+a);
  else if (view === "day") html = viewDay(+a);
  else if (view === "read") html = viewRead(a);
  else if (view === "settings") html = viewSettings();
  else if (view === "crop") html = viewCrop(a);
  else if (view === "train") { const key = a + "/" + b; if (!T || T.key !== key) startTraining(a, b); html = viewTrain(); }
  else html = viewHome();
  if (view !== "train") T = null;
  $app.innerHTML = html + pickerModal();
  if (view === "crop") attachCrop(a);
  if (view === "day") setTimeout(() => prefetch(dayAudio(+a)), 400);
  if (view === "read") setTimeout(() => prefetch(BOOK.sets[a]?.au || []), 200);
  if (view === "train" && T && T.phase === "show" && S.autoplay && T.queue.length) { const it = ITEMS[T.queue[0]]; if (it.au && it.type !== "phrase") play(it.au, [sayText(it)]); }
  if (view === "train" && T && T.phase === "ask" && T.queue.length && ITEMS[T.queue[0]].type === "phrase" && S.autoplay) play(ITEMS[T.queue[0]].au || "", [strip(ITEMS[T.queue[0]].sv)]);
  const f = document.querySelector("#typed, .gapin"); if (f) f.focus({ preventScroll: true });
}

$app.addEventListener("click", async (e) => {
  const el = e.target.closest("[data-dlall],[data-cropfit],[data-cropreset],[data-go],[data-day],[data-say],[data-sayline],[data-sayall],[data-toggle],[data-key],[data-reveal],[data-rate],[data-rf],[data-addpic],[data-delpic],[data-pickslot],[data-setslot],[data-closemodal],[data-savesettings],[data-export],[data-import],[data-reset]");
  if (!el) return; const d = el.dataset;
  if (d.closemodal !== undefined && e.target !== el) return; // clicks inside the picker window
  if (d.cropfit !== undefined) { const k = location.hash.split("/")[1]; const c = Object.assign({ x: 50, y: 50, z: 1 }, S.crops[k]); c.fit = !c.fit; S.crops[k] = c; save(); render(); return; }
  if (d.cropreset !== undefined) { const k = location.hash.split("/")[1]; delete S.crops[k]; save(); render(); return; }
  if (d.go) { go(d.go); return; }
  if (d.day) { S.currentDay = Math.min(112, Math.max(1, S.currentDay + +d.day)); save(); render(); return; }
  if (d.dlall !== undefined) { el.textContent = "Downloading…"; downloadAll(); return; }
  if (d.say !== undefined) { play(d.au || "", [d.say]); return; }
  if (d.sayline !== undefined) { const st = BOOK.sets[location.hash.split("/")[1]]; play((st.au || [])[+d.sayline] || "", [st.text[+d.sayline]]); return; }
  if (d.sayall !== undefined) { const st = BOOK.sets[location.hash.split("/")[1]]; play(st.au && st.au.length ? st.au : "", st.text); return; }
  if (d.toggle) { document.getElementById(d.toggle).classList.toggle("hidden"); return; }
  if (d.key) { const t = document.activeElement?.matches("input.gapin, #typed") ? document.activeElement : document.querySelector("#typed, .gapin"); if (t) { t.value += d.key; t.focus(); } return; }
  if (d.reveal !== undefined && T) { if (T.mode === "type" || T.mode === "cloze") check(); else { T.phase = "show"; T.result = null; render(); } return; }
  if (d.rf && T) { T.typed = [d.rf]; T.result = norm(T.answer).startsWith(d.rf); T.phase = "show"; render(); return; }
  if (d.rate !== undefined && T) { next(+d.rate); return; }
  if (d.addpic !== undefined) { document.getElementById("pic-input").click(); return; }
  if (d.delpic) { if (confirm("Remove this picture?")) { await delPic(d.delpic); Object.keys(S.slots).forEach((k) => { if (S.slots[k] === d.delpic) delete S.slots[k]; }); save(); await loadPics(); render(); } return; }
  if (d.pickslot) { if (!PICS.length) return toast("Add pictures first"); SLOTPICK = d.pickslot; render(); return; }
  if (d.setslot !== undefined) { if (d.setslot) S.slots[SLOTPICK] = d.setslot; else delete S.slots[SLOTPICK]; save(); SLOTPICK = null; render(); return; }
  if (d.closemodal !== undefined) { SLOTPICK = null; render(); return; }
  if (d.savesettings !== undefined) { S.currentDay = Math.min(112, Math.max(1, +document.getElementById("set-day").value || 1)); save(); toast("Sparat ✓"); return; }
  if (d.export !== undefined) { exportBackup(d.export === "1"); return; }
  if (d.import !== undefined) { document.getElementById("import-input").click(); return; }
  if (d.reset !== undefined) { if (confirm("Delete all progress?") && confirm("Are you sure?")) { S.progress = {}; S.log = {}; save(); toast("Progress reset"); render(); } return; }
});
$app.addEventListener("change", (e) => {
  if (e.target.id === "reactions") { S.reactions = e.target.checked; save(); }
  if (e.target.id === "autoplay") { S.autoplay = e.target.checked; save(); }
  if (e.target.id === "voice") { S.voice = e.target.value; save(); }
});
$app.addEventListener("submit", (e) => { e.preventDefault(); if (e.target.id === "ansform" && T) check(); });
$app.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.classList.contains("gapin") && T) { e.preventDefault(); check(); } });
document.getElementById("pic-input").addEventListener("change", async (e) => {
  if (!DB) return alert("Pictures can't be saved in this browser.");
  for (const f of e.target.files) { const b = await resize(f); if (b) await putPic(b); }
  e.target.value = ""; await loadPics(); toast("Pictures added ✓"); render();
});
document.getElementById("import-input").addEventListener("change", (e) => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ""; });
document.addEventListener("keydown", (e) => {
  if (!T || !location.hash.startsWith("#train") || e.target.tagName === "INPUT") return;
  if (e.key === " " && T.phase === "ask") { e.preventDefault(); document.querySelector("[data-reveal]")?.click(); }
  else if (T.phase === "show" && ["1", "2", "3"].includes(e.key)) next(+e.key - 1);
});
window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });

(async function init() {
  try { const old = JSON.parse(localStorage.getItem("svb1.flashcards.v1") || "null"); if (old && !localStorage.getItem(LS_KEY)) { S.currentDay = old.currentDay || 1; save(); } } catch (e) {}
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  await loadPics(); render();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
