/* Svenska B1 · Ordkort — flashcards that follow the textbook.
   Everything is stored on this device: progress and own cards in localStorage, pictures in IndexedDB. */
"use strict";

const LS_KEY = "svb1.flashcards.v1";
const INTERVALS = [0, 1, 3, 7, 14, 30, 60, 120]; // box -> days (book: same day, D-1, D-3, D-7, D-14, then monthly)
const BOOK = window.BOOK || { cards: [], decks: [] };
const $app = document.getElementById("app");

// ------------------------------------------------------------------ state
const defaults = {
  currentDay: 1, newPerDay: 20, direction: "sv-en", answer: "flip",
  progress: {},          // id -> {box, due, lapses, reps, last}
  mine: [],              // own cards {id, sv, en, forms, deck:"day-N", mistake}
  starred: {},           // id -> true
  edits: {},             // id -> {sv, en, forms} overrides for book cards
  log: {},               // "YYYY-MM-DD" -> {reviews, new}
  lastBackup: null,
};
let S = load();

function load() {
  try { return Object.assign({}, defaults, JSON.parse(localStorage.getItem(LS_KEY) || "{}")); }
  catch (e) { return Object.assign({}, defaults); }
}
function save() { localStorage.setItem(LS_KEY, JSON.stringify(S)); }

const today = () => dateStr(new Date());
function dateStr(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function addDays(s, n) { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return dateStr(d); }
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ------------------------------------------------------------------ cards
function allCards() {
  const book = BOOK.cards.map((c) => (S.edits[c.id] ? Object.assign({}, c, S.edits[c.id]) : c));
  const mine = S.mine.map((c) => Object.assign({ type: "word", week: weekOf(c.deck), day: dayOf(c.deck), own: true }, c));
  return book.concat(mine);
}
let CARDS = [], BYID = {};
function refresh() { CARDS = allCards(); BYID = {}; CARDS.forEach((c) => (BYID[c.id] = c)); }
refresh();

function dayOf(deck) { const m = /^day-(\d+)$/.exec(deck || ""); return m ? +m[1] : 0; }
function weekOf(deck) { const d = dayOf(deck); return d ? Math.ceil(d / 7) : 0; }
function deckInfo(id) {
  if (id === "mine") return { id, label: "Mina ord", title: "Words and sentences you added" };
  if (id === "starred") return { id, label: "⭐ Markerade", title: "Cards you starred" };
  if (id === "hard") return { id, label: "Svåra ord", title: "Cards you got wrong twice or more" };
  if (id === "mistakes") return { id, label: "Mina misstag", title: "Your own mistakes" };
  const d = BOOK.decks.find((x) => x.id === id);
  if (d) return d;
  const n = dayOf(id);
  return { id, label: n ? "Day " + n : id, title: "" };
}
function deckCards(id) {
  if (id === "mine") return CARDS.filter((c) => c.own);
  if (id === "starred") return CARDS.filter((c) => S.starred[c.id]);
  if (id === "hard") return CARDS.filter((c) => (S.progress[c.id]?.lapses || 0) >= 2);
  if (id === "mistakes") return CARDS.filter((c) => c.own && c.mistake);
  return CARDS.filter((c) => c.deck === id);
}
const unlocked = (c) => c.own || c.day === 0 ? true : c.day <= S.currentDay;
function isDue(c) { const p = S.progress[c.id]; return p && p.due <= today(); }
function dueCards() { return CARDS.filter((c) => unlocked(c) && isDue(c) && (c.day !== 0 || S.progress[c.id])); }
function newToday() { return (S.log[today()] || {}).new || 0; }
function newCards(limit) {
  const left = Math.max(0, S.newPerDay - newToday());
  const n = limit === undefined ? left : Math.min(limit, left);
  return CARDS.filter((c) => !S.progress[c.id] && c.day > 0 && c.day <= S.currentDay)
    .sort((a, b) => a.day - b.day).slice(0, n);
}

// ------------------------------------------------------------------ scheduling
function rate(card, grade) { // grade: 0 again, 1 hard, 2 good
  const t = today();
  const p = S.progress[card.id] || { box: 0, due: t, lapses: 0, reps: 0, last: null };
  const isNew = !S.progress[card.id];
  if (grade === 0) { p.lapses = (p.lapses || 0) + (p.box > 0 ? 1 : 0); p.box = 0; p.due = t; }
  else if (grade === 1) { p.box = Math.max(1, p.box); p.due = addDays(t, Math.max(1, Math.ceil(INTERVALS[p.box] / 2))); }
  else { p.box = Math.min(p.box + 1, INTERVALS.length - 1); p.due = addDays(t, INTERVALS[p.box]); }
  p.reps = (p.reps || 0) + 1; p.last = t;
  S.progress[card.id] = p;
  const L = S.log[t] || (S.log[t] = { reviews: 0, new: 0 });
  L.reviews++; if (isNew) L.new++;
  save();
}

function streak() {
  let n = 0, d = today();
  if (!S.log[d]) d = addDays(d, -1);
  while (S.log[d] && S.log[d].reviews > 0) { n++; d = addDays(d, -1); }
  return n;
}

// ------------------------------------------------------------------ pictures (IndexedDB)
let DB = null, PICS = []; // [{id, url}]
function openDB() {
  return new Promise((res) => {
    if (!window.indexedDB) return res(null);
    const r = indexedDB.open("svb1-pics", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("pics", { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => res(null);
  });
}
async function loadPics() {
  DB = await openDB();
  if (!DB) return;
  const all = await new Promise((res) => { const q = DB.transaction("pics").objectStore("pics").getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => res([]); });
  PICS.forEach((p) => URL.revokeObjectURL(p.url));
  PICS = all.map((p) => ({ id: p.id, url: URL.createObjectURL(p.blob) }));
}
function putPic(blob) {
  return new Promise((res) => { const tx = DB.transaction("pics", "readwrite"); tx.objectStore("pics").put({ id: Date.now() + "-" + Math.random().toString(36).slice(2, 7), blob }); tx.oncomplete = res; tx.onerror = res; });
}
function delPic(id) { return new Promise((res) => { const tx = DB.transaction("pics", "readwrite"); tx.objectStore("pics").delete(id); tx.oncomplete = res; }); }
function resize(file, max = 900) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => res(b), "image/jpeg", 0.86);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => res(null);
    img.src = URL.createObjectURL(file);
  });
}
const randPic = () => (PICS.length ? PICS[Math.floor(Math.random() * PICS.length)].url : null);
const picHTML = (url, fallback = "") => url ? `<img src="${url}" alt="">` : fallback;

// ------------------------------------------------------------------ speech
let VOICE = null;
function pickVoice() {
  if (!("speechSynthesis" in window)) return;
  const vs = speechSynthesis.getVoices();
  VOICE = vs.find((v) => /^sv[-_]?SE/i.test(v.lang)) || vs.find((v) => /^sv/i.test(v.lang)) || null;
}
if ("speechSynthesis" in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speak(text) {
  if (!("speechSynthesis" in window)) return toast("No speech on this device");
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(text).replace(/\(.*?\)/g, "").replace(/…/g, ""));
  u.lang = "sv-SE"; if (VOICE) u.voice = VOICE; u.rate = 0.9;
  speechSynthesis.speak(u);
}

// ------------------------------------------------------------------ ui helpers
function win(label, body, cls = "") {
  return `<div class="win ${cls}"><div class="win-bar"><span>${label}</span><span class="ctl">— □ ×</span></div><div class="win-body">${body}</div></div>`;
}
function topbar(title, back = "#home") {
  return `<div class="top"><button class="back" data-go="${back}">← Tillbaka</button><h1>${title}</h1></div>`;
}
function toast(msg) {
  document.querySelectorAll(".toast").forEach((x) => x.remove());
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 1800);
}
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
function boxDot(c) { const p = S.progress[c.id]; return p ? `<span class="box-dot b${p.box}">${p.box ? "box " + p.box : "igen"}</span>` : ""; }

// ------------------------------------------------------------------ views
function viewHome() {
  const due = dueCards().length, nw = newCards().length;
  const started = Object.keys(S.progress).length, learned = Object.values(S.progress).filter((p) => p.box >= 3).length;
  const backupWarn = !S.lastBackup || (Date.now() - S.lastBackup > 7 * 864e5 && started > 20);
  const weeks = [];
  for (let w = 1; w <= 16; w++) {
    const decks = BOOK.decks.filter((d) => d.week === w && d.count > 0);
    if (!decks.length) continue;
    const total = decks.reduce((a, d) => a + d.count, 0);
    const done = decks.reduce((a, d) => a + deckCards(d.id).filter((c) => S.progress[c.id]).length, 0);
    const open = Math.ceil(S.currentDay / 7) === w;
    const locked = decks[0].day > S.currentDay;
    weeks.push(`<div class="week ${locked ? "locked" : ""}">
      <button class="week-h" data-toggle="w${w}"><span class="wn">Vecka ${w}</span><span class="wt">${total} kort</span><span class="wc">${done}/${total}</span></button>
      <div class="days" id="w${w}" ${open ? "" : "hidden"}>${decks.map(dayRow).join("")}</div></div>`);
  }
  const ref = BOOK.decks.filter((d) => d.week === 0 && d.count > 0);
  return `
  <div class="hero">
    ${win("ordkort.exe ✿ svenska b1", `
      <div class="script">ordkort</div>
      <div class="hero-title">Svenska <span>B1</span></div>
      <div class="dayset"><span class="lbl">Jag är på</span>
        <span class="stepper"><button data-day="-1">−</button><span class="val">Dag ${S.currentDay}</span><button data-day="1">+</button></span></div>
      <p class="note" style="margin:8px 0 0">New words come from the days you have reached in the book.</p>`)}
    ${win("bild.jpg", `<div class="hero-pic">${picHTML(randPic(), `<button class="btn" data-go="#settings">+ Add your pictures</button>`)}</div>`, "flat")}
  </div>
  <button class="bigbtn" data-go="#study/review" ${due + nw ? "" : "disabled"}><span>Repetera nu</span><span class="n">${due} + ${nw} nya</span></button>
  <button class="bigbtn alt" data-go="#study/listen"><span>🎧 Lyssna &amp; minns</span><span class="n">${due + nw || "–"}</span></button>
  <div class="grid3">
    <button class="tile" data-go="#add"><span class="ic">✎</span>Lägg till</button>
    <button class="tile" data-go="#deck/day-${S.currentDay}"><span class="ic">📖</span>Dag ${S.currentDay}</button>
    <button class="tile" data-go="#deck/mine"><span class="ic">♡</span>Mina ord <small>(${S.mine.length})</small></button>
    <button class="tile" data-go="#deck/mistakes"><span class="ic">✗</span>Misstag</button>
    <button class="tile" data-go="#deck/starred"><span class="ic">★</span>Markerade</button>
    <button class="tile" data-go="#deck/hard"><span class="ic">!</span>Svåra ord</button>
  </div>
  ${win("statistik", `<div class="stats">
    <div class="stat"><b>${streak()} 🔥</b><span>days in a row</span></div>
    <div class="stat"><b>${(S.log[today()] || {}).reviews || 0}</b><span>reviews today</span></div>
    <div class="stat"><b>${learned}</b><span>learned (box 3+)</span></div>
    <div class="stat"><b>${started}/${CARDS.length}</b><span>started</span></div></div>
    ${backupWarn ? `<p class="note" style="margin:10px 0 0">💾 Your cards live only on this tablet. <a href="#settings">Make a backup</a> now and then.</p>` : ""}`)}
  ${win("boken · vecka för vecka", weeks.join("") + `
    <div class="week"><button class="week-h" data-toggle="wref"><span class="wn" style="background:var(--revision)">Ämnen</span><span class="wt">Vocabulary reference · ${ref.reduce((a, d) => a + d.count, 0)} kort</span><span class="wc">A–I</span></button>
    <div class="days" id="wref" hidden>${ref.map(dayRow).join("")}</div></div>`)}
  <div class="row" style="justify-content:center"><button class="btn" data-go="#settings">⚙ Inställningar &amp; bilder</button></div>`;
}

function dayRow(d) {
  const cs = deckCards(d.id), done = cs.filter((c) => S.progress[c.id]).length;
  const fut = d.day && d.day > S.currentDay;
  return `<button class="dayrow ${fut ? "future" : ""}" data-go="#deck/${d.id}"><span class="dn">${esc(d.label)}</span>
    <span class="dt">${esc(d.title)}</span><span class="bar"><i style="width:${cs.length ? (100 * done / cs.length) : 0}%"></i></span></button>`;
}

function viewDeck(id) {
  const info = deckInfo(id), cs = deckCards(id);
  const list = cs.length ? `<ul class="clist">${cs.map((c) => `
    <li><button class="iconbtn" data-say="${esc(c.sv)}">🔊</button>
      <div class="txt"><div class="sv">${esc(c.sv)} ${boxDot(c)}</div>${c.forms ? `<div class="fm">${esc(c.forms)}</div>` : ""}${c.en ? `<div class="en">${esc(c.en)}</div>` : ""}</div>
      <button class="iconbtn ${S.starred[c.id] ? "on" : ""}" data-star="${c.id}">★</button>
      <button class="iconbtn" data-go="#edit/${c.id}">✎</button></li>`).join("")}</ul>`
    : `<div class="empty">No cards here yet.${id === "mine" || id === "mistakes" || dayOf(id) ? ` <br><br><button class="btn fill" data-go="#add/${id}">+ Add a card</button>` : ""}</div>`;
  const fut = dayOf(id) > S.currentDay;
  return topbar(`${esc(info.label)}${info.title ? ` <span class="script" style="font-size:22px">${esc(info.title)}</span>` : ""}`) + `
    ${fut ? `<p class="note">You haven't reached this day in the book yet. You can still read and practise it.</p>` : ""}
    <div class="row" style="margin-bottom:12px">
      <button class="btn fill" data-go="#study/deck/${id}" ${cs.length ? "" : "disabled"}>▶ Öva alla (${cs.length})</button>
      <button class="btn" data-go="#study/deckdue/${id}">Bara de som ska repeteras</button>
      <button class="btn" data-go="#add/${id}">+ Lägg till här</button>
    </div>
    ${win(`${esc(info.label).toLowerCase()} · ${cs.length} kort`, list, "flat")}`;
}

function viewAdd(deck, editId) {
  const c = editId ? BYID[editId] : null;
  const book = c && !c.own;
  const d = c ? c.deck : (deck || `day-${S.currentDay}`);
  const opts = [];
  for (let n = 1; n <= 112; n++) opts.push(`<option value="day-${n}" ${d === "day-" + n ? "selected" : ""}>Day ${n}${n === S.currentDay ? " (today)" : ""}</option>`);
  return topbar(c ? "Ändra kort" : "Nytt kort") + win(c ? "edit.txt" : "nytt_kort.txt", `
    <form id="cardform">
      <div class="field"><label>Svenska — word or sentence</label><input name="sv" required value="${esc(c?.sv)}" placeholder="t.ex. att träffa / Jag fyller år i februari." autocomplete="off"></div>
      <div class="field"><label>English / meaning</label><input name="en" value="${esc(c?.en)}" placeholder="to meet (someone)" autocomplete="off"></div>
      <div class="field"><label>Forms or example (optional)</label><input name="forms" value="${esc(c?.forms)}" placeholder="träffar · Vi träffar vänner." autocomplete="off"></div>
      ${book ? `<p class="note">This card is from the book. Your changes are saved only for you.</p>` : `
      <div class="row">
        <div class="field" style="flex:1;min-width:160px"><label>Book day</label><select name="deck">${opts.join("")}</select></div>
        <div class="field" style="flex:1;min-width:160px"><label>&nbsp;</label><label style="font-family:Body;font-weight:700;color:var(--ink)"><input type="checkbox" name="mistake" style="width:auto" ${c?.mistake || deck === "mistakes" ? "checked" : ""}> This was my mistake</label></div>
      </div>`}
      <div class="row">
        <button class="btn fill" type="submit">${c ? "Spara" : "Spara kortet"}</button>
        <button class="btn" type="button" data-say-field="sv">🔊 Lyssna</button>
        ${c && c.own ? `<button class="btn danger" type="button" data-delete="${c.id}">Ta bort</button>` : ""}
        ${book && S.edits[c.id] ? `<button class="btn danger" type="button" data-unedit="${c.id}">Återställ</button>` : ""}
      </div>
    </form>`) + (c ? "" : `<p class="note">Tip: add your own mistakes too (e.g. <i>fyller år</i>, <i>på morgonen</i>, <i>träffa / träffas</i>) and tick "my mistake" — they get their own deck.</p>`);
}

function viewSettings() {
  return topbar("Inställningar") +
    win("bilder ✿ your pictures", `
      <p class="note" style="margin-top:0">Your pictures appear on the home screen, on the cards and when you finish a session. They are saved only on this tablet.</p>
      <div class="pics">${PICS.map((p) => `<div><img src="${p.url}"><button data-delpic="${p.id}">×</button></div>`).join("")}</div>
      <div class="row" style="margin-top:12px"><button class="btn fill" data-addpic>+ Add pictures</button></div>`) +
    win("studier", `
      <div class="row">
        <div class="field" style="flex:1"><label>I am on day (book)</label><input type="number" min="1" max="112" id="set-day" value="${S.currentDay}"></div>
        <div class="field" style="flex:1"><label>New cards per day</label><input type="number" min="0" max="200" id="set-new" value="${S.newPerDay}"></div>
      </div>
      <div class="row"><button class="btn fill" data-savesettings>Spara</button><button class="btn" data-say="Hej! Jag heter Nadia och jag bor på Åland.">🔊 Test the Swedish voice</button></div>
      <p class="note">${VOICE ? "Swedish voice found: " + esc(VOICE.name) : "If you hear no Swedish voice: Samsung Settings → General management → Text-to-speech → install Swedish (Svenska) in Google Speech Services."}</p>`) +
    win("backup 💾", `
      <p class="note" style="margin-top:0">Everything is saved only in this browser on this tablet. Save a backup file now and then (e.g. to Google Drive), especially before clearing browser data.</p>
      <div class="row"><button class="btn fill" data-export="0">Save backup (cards + progress)</button><button class="btn" data-export="1">Backup with pictures</button><button class="btn" data-import>Restore from file</button></div>
      <p class="note">${S.lastBackup ? "Last backup: " + new Date(S.lastBackup).toLocaleDateString() : "No backup yet."}</p>`) +
    win("om appen", `<p class="note" style="margin:0">${BOOK.cards.length} cards from the textbook (${BOOK.decks.filter((d) => d.week).length} days + vocabulary reference). Review schedule like the book: again today → 1 → 3 → 7 → 14 → 30 → 60 → 120 days. <br><button class="btn danger" data-reset style="margin-top:10px">Reset all progress</button></p>`);
}

// ------------------------------------------------------------------ study session
let SES = null;
function startSession(kind, deck) {
  let cards;
  if (kind === "review" || kind === "listen") cards = shuffle(dueCards()).concat(newCards());
  else if (kind === "deck") cards = shuffle(deckCards(deck).slice());
  else if (kind === "deckdue") cards = deckCards(deck).filter((c) => !S.progress[c.id] || isDue(c));
  else cards = [];
  SES = { kind, deck, queue: cards.map((c) => c.id), total: cards.length, done: 0, shown: false, typed: null,
          dir: S.direction, answer: kind === "listen" ? "listen" : S.answer, wrong: 0, again: {} };
}
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function viewStudy() {
  if (!SES) return viewHome();
  const back = SES.deck ? `#deck/${SES.deck}` : "#home";
  if (!SES.queue.length) {
    const url = randPic();
    return topbar("Klart!", back) + win("klart.exe ✿", `<div class="finish">
      <div class="script" style="font-size:40px">bra jobbat!</div>
      ${url ? `<div class="pic"><img src="${url}"></div>` : ""}
      <p style="font-size:20px"><b>${SES.done}</b> cards done${SES.wrong ? ` · <b>${SES.wrong}</b> to practise again` : ""}.</p>
      <div class="row" style="justify-content:center"><button class="btn fill" data-go="#home">Hem</button>${SES.deck ? `<button class="btn" data-go="#study/deck/${SES.deck}">Öva igen</button>` : ""}</div></div>`);
  }
  const c = BYID[SES.queue[0]];
  if (!c) { SES.queue.shift(); return viewStudy(); }
  const phrase = !c.en;
  let dir = SES.dir === "mix" ? (hashNum(c.id + SES.done) % 2 ? "en-sv" : "sv-en") : SES.dir;
  if (phrase) dir = "sv-en";
  const listen = SES.answer === "listen";
  const typing = SES.answer === "type" && dir === "en-sv" && !phrase;
  const front = listen ? `<div class="hint">LYSSNA · what does it mean?</div><button class="bigbtn alt" style="width:auto;padding:14px 28px" data-say="${esc(c.sv)}">🔊 Spela igen</button>`
    : dir === "sv-en" ? `<div class="hint">${phrase ? "UTTRYCK · say it aloud" : "SVENSKA → ENGLISH"}</div><div class="q ${c.sv.length > 28 ? "long" : ""}">${esc(c.sv)}</div>`
    : `<div class="hint">ENGLISH → SVENSKA</div><div class="q ${c.en.length > 28 ? "long" : ""}">${esc(c.en)}</div>`;
  let verdict = "";
  if (SES.shown && typing && SES.typed !== null) {
    const ok = checkAnswer(SES.typed, c.sv);
    verdict = ok ? `<div class="verdict ok">✓ Rätt!</div>` : `<div class="verdict no">✗ Nästan…</div><div class="yours">${esc(SES.typed) || "(empty)"}</div>`;
  }
  const answer = SES.shown ? `<div class="a">${verdict}
      <div class="sv">${esc(c.sv)} <button class="iconbtn" data-say="${esc(c.sv)}">🔊</button></div>
      ${c.forms ? `<div class="fm">${esc(c.forms)}</div>` : ""}${c.en ? `<div class="en">${esc(c.en)}</div>` : ""}</div>` : "";
  const typebox = typing && !SES.shown ? `<form class="typein" id="typeform"><input id="typed" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="skriv på svenska…">
      <div class="keys"><button type="button" data-key="å">å</button><button type="button" data-key="ä">ä</button><button type="button" data-key="ö">ö</button><button type="submit" class="btn fill" style="width:auto">Kolla</button></div></form>` : "";
  const mascot = randPicStable(c.id);
  const pct = SES.total ? Math.round(100 * SES.done / (SES.done + SES.queue.length)) : 0;
  const acts = SES.shown
    ? `<div class="actions"><button class="act again" data-rate="0">Igen<small>again today</small></button><button class="act hard" data-rate="1">Svårt<small>${intervalLabel(c, 1)}</small></button><button class="act good" data-rate="2">Bra<small>${intervalLabel(c, 2)}</small></button></div>`
    : typing ? "" : `<div class="actions one"><button class="act show" data-show>Visa svaret</button></div>`;
  return `<div class="top"><button class="back" data-go="${back}">← Sluta</button><h1>${SES.kind === "listen" ? "Lyssna" : SES.deck ? esc(deckInfo(SES.deck).label) : "Repetera"}</h1><span class="note">${SES.queue.length} kvar</span></div>
    <div class="opts">
      ${["sv-en", "en-sv", "mix"].map((d) => `<button class="chip ${SES.dir === d ? "on" : ""}" data-dir="${d}">${{ "sv-en": "sv → en", "en-sv": "en → sv", mix: "blandat" }[d]}</button>`).join("")}
      ${["flip", "type", "listen"].map((a) => `<button class="chip ${SES.answer === a ? "on" : ""}" data-ans="${a}">${{ flip: "vänd kort", type: "skriv svaret", listen: "lyssna" }[a]}</button>`).join("")}
    </div>
    <div class="progress"><i style="width:${pct}%"></i></div>
    ${win(`${esc(c.own ? "mina ord" : deckInfo(c.deck).label.toLowerCase())} ${boxDotText(c)}`, `<div class="card">
      <div class="tools"><button class="iconbtn ${S.starred[c.id] ? "on" : ""}" data-star="${c.id}">★</button></div>
      ${front}${typebox}${answer}
      ${mascot ? `<div class="mascot"><img src="${mascot}"></div>` : ""}</div>`)}
    ${acts}`;
}
function boxDotText(c) { const p = S.progress[c.id]; return p ? `· box ${p.box}` : "· ny"; }
function intervalLabel(c, g) {
  const p = S.progress[c.id] || { box: 0 };
  const box = g === 1 ? Math.max(1, p.box) : Math.min(p.box + 1, INTERVALS.length - 1);
  const days = g === 1 ? Math.max(1, Math.ceil(INTERVALS[box] / 2)) : INTERVALS[box];
  return days === 1 ? "tomorrow" : `in ${days} days`;
}
function hashNum(s) { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; }
function randPicStable(id) { return PICS.length ? PICS[hashNum(id) % PICS.length].url : null; }

function norm(s) {
  return String(s).toLowerCase().replace(/\(.*?\)/g, " ").replace(/[.,!?;:"'“”«»…]/g, " ").replace(/\s+/g, " ").trim();
}
function checkAnswer(typed, sv) {
  const t = norm(typed); if (!t) return false;
  const opts = sv.split(/\s*[\/;]\s*|\s*,\s*/).map(norm).filter(Boolean);
  opts.push(norm(sv));
  const strip = (x) => x.replace(/^(en|ett|att) /, "");
  return opts.some((o) => o === t || strip(o) === strip(t));
}

function afterRate(grade) {
  const id = SES.queue.shift(), c = BYID[id];
  rate(c, grade);
  if (grade === 0) { SES.wrong++; SES.queue.splice(Math.min(3, SES.queue.length), 0, id); } else SES.done++;
  SES.shown = false; SES.typed = null;
  render();
  if (SES.answer === "listen" && SES.queue.length) setTimeout(() => speak(BYID[SES.queue[0]].sv), 250);
}

// ------------------------------------------------------------------ export / import
async function exportBackup(withPics) {
  const data = { app: "svb1-flashcards", version: 1, date: new Date().toISOString(), state: S, pictures: [] };
  if (withPics && DB) {
    const all = await new Promise((res) => { const q = DB.transaction("pics").objectStore("pics").getAll(); q.onsuccess = () => res(q.result || []); });
    for (const p of all) data.pictures.push({ id: p.id, data: await blobToDataURL(p.blob) });
  }
  S.lastBackup = Date.now(); data.state = S; save();
  const blob = new Blob([JSON.stringify(data)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
  a.download = `svenska-b1-ordkort-${today()}${withPics ? "-med-bilder" : ""}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  toast("Backup saved ✓"); render();
}
function blobToDataURL(b) { return new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); }); }
async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== "svb1-flashcards") throw new Error("not a backup");
    if (!confirm("Replace the cards and progress on this tablet with this backup?")) return;
    S = Object.assign({}, defaults, data.state); save(); refresh();
    if (data.pictures?.length && DB) for (const p of data.pictures) { const b = await (await fetch(p.data)).blob(); await putPic(b); }
    await loadPics(); toast("Backup restored ✓"); go("#home");
  } catch (e) { alert("This file could not be read as a backup."); }
}

// ------------------------------------------------------------------ router + events
function render() {
  const h = location.hash || "#home";
  const [_, view, a, b] = h.split("/").length ? ["", ...h.slice(1).split("/")] : [];
  let html;
  if (view === "deck") html = viewDeck(a);
  else if (view === "add") html = viewAdd(a);
  else if (view === "edit") html = viewAdd(null, a);
  else if (view === "settings") html = viewSettings();
  else if (view === "study") {
    const key = [a, b].join("/");
    if (!SES || SES.key !== key) { startSession(a, b); SES.key = key; if (a === "listen" && SES.queue.length) setTimeout(() => speak(BYID[SES.queue[0]].sv), 300); }
    html = viewStudy();
  } else { SES = null; html = viewHome(); }
  $app.innerHTML = html;
  if (view !== "study") SES = view === "study" ? SES : null;
  const t = document.getElementById("typed"); if (t) t.focus();
  window.scrollTo(0, view === "study" ? 0 : window.scrollY);
}

$app.addEventListener("click", async (e) => {
  const el = e.target.closest("button, a"); if (!el) return;
  const d = el.dataset;
  if (d.go) { e.preventDefault(); go(d.go); return; }
  if (d.toggle) { const box = document.getElementById(d.toggle); box.hidden = !box.hidden; return; }
  if (d.day) { S.currentDay = Math.min(112, Math.max(1, S.currentDay + +d.day)); save(); render(); return; }
  if (d.say) { speak(d.say); return; }
  if (d.sayField) { const v = document.querySelector(`[name=${d.sayField}]`).value; if (v) speak(v); return; }
  if (d.star) { if (S.starred[d.star]) delete S.starred[d.star]; else S.starred[d.star] = true; save(); el.classList.toggle("on"); return; }
  if (d.show !== undefined && SES) { SES.shown = true; render(); return; }
  if (d.rate && SES) { afterRate(+d.rate); return; }
  if (d.dir && SES) { SES.dir = d.dir; S.direction = d.dir; save(); SES.shown = false; render(); return; }
  if (d.ans && SES) { SES.answer = d.ans; if (d.ans !== "listen") { S.answer = d.ans; save(); } SES.shown = false; render(); if (d.ans === "listen" && SES.queue.length) speak(BYID[SES.queue[0]].sv); return; }
  if (d.key) { const t = document.getElementById("typed"); t.value += d.key; t.focus(); return; }
  if (d.addpic !== undefined) { document.getElementById("pic-input").click(); return; }
  if (d.delpic) { if (confirm("Remove this picture?")) { await delPic(d.delpic); await loadPics(); render(); } return; }
  if (d.savesettings !== undefined) {
    S.currentDay = Math.min(112, Math.max(1, +document.getElementById("set-day").value || 1));
    S.newPerDay = Math.min(200, Math.max(0, +document.getElementById("set-new").value || 0)); save(); toast("Sparat ✓"); return;
  }
  if (d.export !== undefined) { exportBackup(d.export === "1"); return; }
  if (d.import !== undefined) { document.getElementById("import-input").click(); return; }
  if (d.reset !== undefined) { if (confirm("Delete all progress? Your own cards stay.") && confirm("Are you sure?")) { S.progress = {}; S.log = {}; save(); toast("Progress reset"); render(); } return; }
  if (d.delete) { if (confirm("Delete this card?")) { S.mine = S.mine.filter((c) => c.id !== d.delete); delete S.progress[d.delete]; save(); refresh(); history.back(); } return; }
  if (d.unedit) { delete S.edits[d.unedit]; save(); refresh(); toast("Restored"); render(); return; }
});

$app.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id === "typeform" && SES) { SES.typed = document.getElementById("typed").value; SES.shown = true; render(); return; }
  if (e.target.id === "cardform") {
    const f = new FormData(e.target), h = location.hash.split("/");
    const sv = f.get("sv").trim(), en = (f.get("en") || "").trim(), forms = (f.get("forms") || "").trim();
    if (!sv) return;
    if (h[0] === "#edit") {
      const c = BYID[h[1]];
      if (c.own) Object.assign(S.mine.find((x) => x.id === c.id), { sv, en, forms, deck: f.get("deck") || c.deck, mistake: !!f.get("mistake") });
      else S.edits[c.id] = { sv, en, forms };
      save(); refresh(); toast("Sparat ✓"); history.back();
    } else {
      S.mine.push({ id: "m" + Date.now().toString(36), sv, en, forms, deck: f.get("deck"), mistake: !!f.get("mistake") });
      save(); refresh(); toast("Kortet sparat ✓");
      e.target.reset(); e.target.querySelector("[name=sv]").focus();
    }
  }
});

document.getElementById("pic-input").addEventListener("change", async (e) => {
  if (!DB) return alert("Pictures can't be saved in this browser.");
  for (const f of e.target.files) { const b = await resize(f); if (b) await putPic(b); }
  e.target.value = ""; await loadPics(); toast("Pictures added ✓"); render();
});
document.getElementById("import-input").addEventListener("change", (e) => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ""; });
document.addEventListener("keydown", (e) => {
  if (!SES || location.hash.indexOf("#study") !== 0 || e.target.tagName === "INPUT") return;
  if (e.key === " " && !SES.shown) { e.preventDefault(); SES.shown = true; render(); }
  else if (SES.shown && ["1", "2", "3"].includes(e.key)) afterRate(+e.key - 1);
});
window.addEventListener("hashchange", render);

(async function init() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  await loadPics();
  render();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
