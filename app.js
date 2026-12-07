(function () {
  "use strict";
  var D = window.DECK;
  var app = document.getElementById("app");

  /* ---------- storage (every access guarded) ---------- */
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var progress = store.get("gf.progress", {});
  var theme = store.get("gf.theme", "forest");
  var pronoun = store.get("gf.pronoun", "I");
  var SPEEDS = [{ r: 0.6, label: "Slow", x: "0.6\u00d7" }, { r: 0.8, label: "Medium", x: "0.8\u00d7" }, { r: 1, label: "Normal", x: "1\u00d7" }];
  var rate = +store.get("gf.rate", 1) || 1;
  var qState = {};
  var THEMES = [
    { id: "forest", name: "Forest", color: "#1f5b44", meta: "#1f5b44" },
    { id: "sunset", name: "Sunset", color: "#e8695f", meta: "#e8695f" },
    { id: "modern", name: "Modern", color: "#19c3b1", meta: "#17191c" }
  ];
  function applyTheme() {
    document.documentElement.setAttribute("data-theme", theme);
    var t = THEMES.filter(function (x) { return x.id === theme; })[0] || THEMES[0];
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute("content", t.meta);
  }

  /* ---------- deck ---------- */
  var byId = {};
  D.patterns.forEach(function (p) { byId[p.id] = p; });
  var cats = D.categories.map(function (c) {
    var cards = [];
    c.pattern_ids.forEach(function (id) { cards.push({ id: id, kind: "pattern", p: byId[id] }); });
    c.fixed_indexes.forEach(function (i) { cards.push({ id: "f" + ("00" + i).slice(-3), kind: "fixed", f: D.fixed[i] }); });
    return { name: c.name, cards: cards };
  });
  var PKEYS = D.pronouns.map(function (p) { return p.key; });

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function up(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function effKey(card) {
    var p = card.p;
    if (p.forms[pronoun]) return pronoun;
    if (p.forms["default"]) return "default";
    for (var i = 0; i < PKEYS.length; i++) if (p.forms[PKEYS[i]]) return PKEYS[i];
    return "default";
  }
  function qIndex(card) { var q = card.p.slots.q; return qState[card.id] != null ? qState[card.id] : q.default; }
  function textFor(card) {
    if (card.kind === "fixed") return { en: card.f.english, de: card.f.german, note: card.f.note || "" };
    var p = card.p, f = p.forms[effKey(card)], en = f.en, de = f.de;
    if (p.slots) { var o = p.slots.q.options[qIndex(card)]; en = en.replace("{q}", o.en); de = de.replace("{q}", o.de); }
    return { en: up(en), de: up(de), note: p.note || "" };
  }
  function status(card) { return progress[card.id] || ""; }
  function setStatus(card, s) { if (progress[card.id] === s) delete progress[card.id]; else progress[card.id] = s; store.set("gf.progress", progress); }
  function known(c) { return c.cards.filter(function (x) { return status(x) === "known"; }).length; }

  /* ---------- views ---------- */
  function go(h) { location.hash = h; }

  function viewHome() {
    var total = 0, got = 0;
    cats.forEach(function (c) { total += c.cards.length; got += known(c); });
    var html = '<h1>English to German Flashcards</h1><p class="sub">English to German phrases for travel and everyday conversation.</p>' +
      '<div class="overall"><div class="bar"><i style="width:' + (total ? got / total * 100 : 0) + '%"></i></div>' +
      '<div class="small">' + got + ' of ' + total + ' marked known</div></div>' +
      '<h2>Categories</h2><ul class="cats" style="margin-top:12px">';
    cats.forEach(function (c, i) {
      var k = known(c);
      html += '<li><button class="cat" data-cat="' + i + '"><span class="name">' + esc(c.name) + '</span>' +
        '<span class="meta">' + c.cards.length + ' cards · ' + k + ' known</span>' +
        '<span class="bar"><i style="width:' + (c.cards.length ? k / c.cards.length * 100 : 0) + '%"></i></span></button></li>';
    });
    html += '</ul><button class="cat" id="sounds" style="margin-top:12px;width:100%"><span class="name">German sounds</span><span class="meta">How ä, ö, ü, ch and other letters sound</span></button><div class="themes"><div class="small">Color scheme</div><div class="row">';
    THEMES.forEach(function (t) {
      html += '<button class="swatch" data-theme="' + t.id + '" aria-pressed="' + (t.id === theme) + '"><i style="background:' + t.color + '"></i>' + t.name + '</button>';
    });
    html += '</div><button class="linkbtn" id="reset">Reset my progress</button></div>';
    app.innerHTML = html;
    app.querySelectorAll(".cat[data-cat]").forEach(function (b) { b.onclick = function () { go("#/c/" + b.dataset.cat); }; });
    document.getElementById("sounds").onclick = function () { go("#/sounds"); };
    app.querySelectorAll(".swatch").forEach(function (b) {
      b.onclick = function () { theme = b.dataset.theme; store.set("gf.theme", theme); applyTheme(); viewHome(); };
    });
    document.getElementById("reset").onclick = function () {
      if (window.confirm("Clear all known / still-learning marks?")) { progress = {}; store.set("gf.progress", progress); viewHome(); }
    };
  }

  var SOUNDS = [
    ["ä", "Käse, spät", "Like the \u201ce\u201d in \u201cbed\u201d. Held longer, it is close to \u201cay\u201d. Shown as eh, ay or air (air only before an R)."],
    ["ö", "schön, möchte", "Say \u201ceh\u201d with your lips rounded. Shown as euh. No R sound."],
    ["ü", "für, fünf", "Say \u201cee\u201d with your lips rounded. Shown as ew."],
    ["ch after e, i, ä, ö, ü", "ich, nicht", "A soft hiss, like the h in \u201chuge\u201d. Shown as kh."],
    ["ch after a, o, u", "Buch, machen", "A rougher sound from farther back, like \u201cloch\u201d. Shown as kh."],
    ["z", "Zeit, zehn", "Always \u201cts\u201d, as in \u201ccats\u201d."],
    ["w", "Wasser, Wein", "Sounds like English V."],
    ["v", "viel, Vater", "Usually sounds like English F."],
    ["s before a vowel", "sehr, Sonne", "Sounds like English Z."],
    ["sch, st/sp at the start", "Schule, Stadt, spät", "sh, sht and shp."],
    ["ei", "mein, nein", "Like the word \u201ceye\u201d."],
    ["ie", "Bier, Liebe", "Like \u201cee\u201d."],
    ["eu, äu", "Deutsch, Häuser", "Like \u201coy\u201d in \u201cboy\u201d."],
    ["au", "Haus, Frau", "Like \u201cow\u201d in \u201ccow\u201d."],
    ["ß", "heiß, Straße", "A sharp \u201cs\u201d."],
    ["r", "rot, fahren", "Made in the throat, not with the tongue. At the end of a word it is almost just \u201cuh\u201d."]
  ];
  function viewSounds() {
    var html = '<div class="topbar"><button class="back" id="home">\u2190 Categories</button></div><h2>German sounds</h2>' +
      '<p class="small">Tap the speaker on any card to hear it. These are the sounds that trip up English speakers most.</p><ul class="list sounds">';
    SOUNDS.forEach(function (s) {
      html += '<li class="item sound"><span class="txt"><b>' + esc(s[0]) + '</b> <span class="small">' + esc(s[1]) + '</span><br>' + esc(s[2]) + '</span></li>';
    });
    app.innerHTML = html + "</ul>";
    document.getElementById("home").onclick = function () { go("#/"); };
    window.scrollTo(0, 0);
  }

  function viewCat(ci) {
    var c = cats[ci];
    var html = '<div class="topbar"><button class="back" id="home">← Categories</button><span class="count">' + known(c) + ' / ' + c.cards.length + ' known</span></div>' +
      '<h2>' + esc(c.name) + '</h2><ul class="list">';
    c.cards.forEach(function (card, i) {
      var t = textFor(card);
      var tag = card.kind === "pattern" ? (card.p.slots ? "pronoun + number" : (effKey(card) === "default" ? "number" : "pronoun")) : "";
      html += '<li><button class="item" data-i="' + i + '"><span class="dot ' + status(card) + '" title="' + (status(card) || "new") + '"></span>' +
        '<span class="txt">' + esc(card.kind === "pattern" && card.p.verb ? card.p.verb + " \u2014 " + card.p.note.split("\n")[0].split(": ")[1] : t.en) + '</span>' + (tag ? '<span class="tag">' + tag + '</span>' : "") + '</button></li>';
    });
    html += "</ul>";
    app.innerHTML = html;
    document.getElementById("home").onclick = function () { go("#/"); };
    app.querySelectorAll(".item").forEach(function (b) { b.onclick = function () { go("#/c/" + ci + "/" + b.dataset.i); }; });
    window.scrollTo(0, 0);
  }

  var GENDER = { der: ["m", "masculine"], die: ["f", "feminine"], das: ["n", "neuter"] };
  function showGerman(t) {
    var el = document.getElementById("de"), m = /^(der|die|das) (\S.*)$/.exec(t.de);
    var isNoun = m && !/[.?!,]/.test(t.de) && /^[A-ZÄÖÜ]/.test(m[2]);
    if (!isNoun) { el.textContent = t.de; return; }
    var g = GENDER[m[1]], plural = /plural only/i.test(t.note || "");
    var cls = plural ? "p" : g[0], label = plural ? "plural" : g[1];
    el.innerHTML = '<span class="art art-' + cls + '" title="' + label + '">' + esc(m[1]) + '</span> ' + esc(m[2]) +
      '<span class="gword">' + label + '</span>';
  }

  function viewCard(ci, n) {
    var c = cats[ci], card = c.cards[n];
    if (!card) return viewCat(ci);
    var hasPron = card.kind === "pattern" && Object.keys(card.p.forms).some(function (k) { return k !== "default"; });
    var hasQ = card.kind === "pattern" && card.p.slots;
    var canSpeak = true;

    var html = '<div class="topbar"><button class="back" id="back">← ' + esc(c.name) + '</button><span class="count">' + (n + 1) + ' / ' + c.cards.length + '</span></div>' +
      '<button class="card" id="card" aria-label="Flip card"><div class="face face-front"><span class="lang">English</span><div class="big" id="en"></div><div class="hint">Tap to see the German</div></div>' +
      '<div class="face face-back"><span class="lang">Deutsch</span><div class="big" id="de"></div><div class="sayit" id="sayit" hidden></div><div class="note" id="note" hidden></div></div></button>' +
      '<div class="pickers">';
    if (hasPron) {
      html += '<div><h3>Who</h3><div class="chips" id="pron">';
      D.pronouns.forEach(function (p) {
        html += '<button class="chip" data-k="' + p.key + '">' + esc(p.label.replace(/ \(.*\)/, "")) + '<small>' + esc(p.german) + '</small></button>';
      });
      html += "</div></div>";
    }
    if (hasQ) {
      html += '<div><h3>How many</h3><div class="chips" id="qty">';
      card.p.slots.q.options.forEach(function (o, i) { html += '<button class="chip" data-i="' + i + '">' + (i + 1) + "</button>"; });
      html += "</div></div>";
    }
    html += "</div>";
    if (canSpeak) html += '<div class="nav"><button class="btn say" id="say">▶ Hear it in German</button></div><div class="chips speed" id="speed" role="group" aria-label="Playback speed"></div><div class="small" id="sayStatus" role="status"></div>';
    html += '<div class="actions"><button class="btn learn" id="learn">Still learning</button><button class="btn know" id="know">Known</button></div>' +
      '<div class="nav"><button class="btn" id="prev">← Previous</button><button class="btn" id="next">Next →</button></div>';
    app.innerHTML = html;
    window.scrollTo(0, 0);

    var cardEl = document.getElementById("card");
    function update() {
      var t = textFor(card);
      document.getElementById("en").textContent = t.en;
      showGerman(t);
      var pr = window.PRON && window.PRON[t.de], sEl = document.getElementById("sayit");
      if (pr) {
        var h = ["CAPITAL letters = the stressed syllable."];
        if (/kh/.test(pr)) h.push("kh = a breathy hiss from the throat. After i or e it is soft, like the h in \u201chuge\u201d. After a, o or u it is rougher, like \u201cloch\u201d.");
        if (/ew/.test(pr)) h.push("ew = say \u201cee\u201d with your lips rounded, as if saying \u201coo\u201d.");
        if (/euh/i.test(pr)) h.push("euh = say \u201ceh\u201d with your lips rounded, as if saying \u201coh\u201d. No R sound.");
        sEl.innerHTML = '<span class="lang">Say it like</span><div class="phon">' + esc(pr) + '</div><div class="hints">' + h.map(esc).join("<br>") + "</div>";
        sEl.hidden = false;
      } else { sEl.hidden = true; }
      var noteEl = document.getElementById("note");
      noteEl.textContent = t.note; noteEl.hidden = !t.note;
      if (hasPron) {
        var ek = effKey(card);
        document.querySelectorAll("#pron .chip").forEach(function (b) {
          b.disabled = !card.p.forms[b.dataset.k];
          b.setAttribute("aria-pressed", String(b.dataset.k === ek));
        });
      }
      if (hasQ) {
        var qi = qIndex(card);
        document.querySelectorAll("#qty .chip").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.dataset.i === qi)); });
      }
      document.getElementById("learn").setAttribute("aria-pressed", String(status(card) === "learning"));
      document.getElementById("know").setAttribute("aria-pressed", String(status(card) === "known"));
    }
    update();

    cardEl.onclick = function () { cardEl.classList.toggle("flipped"); };
    if (hasPron) document.querySelectorAll("#pron .chip").forEach(function (b) {
      b.onclick = function () { pronoun = b.dataset.k; store.set("gf.pronoun", pronoun); update(); };
    });
    if (hasQ) document.querySelectorAll("#qty .chip").forEach(function (b) {
      b.onclick = function () { qState[card.id] = +b.dataset.i; update(); };
    });
    function advance() { if (n + 1 < c.cards.length) go("#/c/" + ci + "/" + (n + 1)); else go("#/c/" + ci); }
    function mark(s) { setStatus(card, s); update(); if (status(card)) setTimeout(advance, 250); }
    document.getElementById("learn").onclick = function () { mark("learning"); };
    document.getElementById("know").onclick = function () { mark("known"); };
    document.getElementById("back").onclick = function () { go("#/c/" + ci); };
    document.getElementById("prev").onclick = function () { if (n > 0) go("#/c/" + ci + "/" + (n - 1)); else go("#/c/" + ci); };
    document.getElementById("next").onclick = advance;
    if (canSpeak) {
      document.getElementById("say").onclick = function () { speak(textFor(card).de); };
      var spEl = document.getElementById("speed");
      var drawSpeed = function () {
        spEl.innerHTML = SPEEDS.map(function (s) { return '<button class="chip" data-r="' + s.r + '" aria-pressed="' + (s.r === rate) + '">' + s.label + "<small>" + s.x + "</small></button>"; }).join("");
        spEl.querySelectorAll(".chip").forEach(function (b) {
          b.onclick = function () { rate = +b.dataset.r; store.set("gf.rate", rate); drawSpeed(); speak(textFor(card).de); };
        });
      };
      drawSpeed();
    }
  }

  /* ---------- speech: uses the device's own voices, so it also works offline ---------- */
  var SILENT = "data:audio/wav;base64,UklGRsQPAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YaAPAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICA";
  var keepAlive = null, utterRef = null;
  /* iPhone: the silent switch mutes speech unless the page holds a "playback" audio session.
     A looping silent <audio> element (started inside the tap) and audioSession.type do that. */
  function openPlaybackSession() {
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
    try {
      if (!keepAlive) { keepAlive = new Audio(SILENT); keepAlive.loop = true; keepAlive.setAttribute("playsinline", ""); }
      var pr = keepAlive.play(); if (pr && pr.catch) pr.catch(function () {});
    } catch (e) {}
  }
  function closePlaybackSession() { try { if (keepAlive) keepAlive.pause(); } catch (e) {} }
  function germanVoice() {
    var vs = []; try { vs = window.speechSynthesis.getVoices() || []; } catch (e) {}
    for (var i = 0; i < vs.length; i++) if (/^de[-_]DE/i.test(vs[i].lang)) return vs[i];
    for (var j = 0; j < vs.length; j++) if (/^de/i.test(vs[j].lang)) return vs[j];
    return null;
  }
  function sayStatus(msg) { var el = document.getElementById("sayStatus"); if (el) el.textContent = msg; }
  /* Recorded German clips: one audio.bin holds them all. Each tap cuts out its clip and plays it through an
     <audio> element, which iPhones allow even with the silent switch on. */
  var clipUrl = null, playerEl = null, packBuf = null, packLoading = null;
  /* One shared, page-level <audio> element, and a "playback" audio session, so iPhones use the loudspeaker
     (not the earpiece) and ignore the silent switch. */
  function setPlaybackSession() { try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {} }
  function getPlayer() {
    if (!playerEl) {
      playerEl = document.createElement("audio");
      playerEl.setAttribute("playsinline", ""); playerEl.setAttribute("webkit-playsinline", "");
      playerEl.preload = "auto"; playerEl.style.display = "none";
      document.body.appendChild(playerEl);
    }
    return playerEl;
  }
  function loadPack() {
    if (packLoading) return packLoading;
    packLoading = fetch("audio.bin").then(function (r) { if (!r.ok) throw new Error("audio"); return r.arrayBuffer(); })
      .then(function (buf) { packBuf = buf; return buf; })
      .catch(function () { packLoading = null; return null; });
    return packLoading;
  }
  function speak(text) {
    var entry = window.AUDIO_MAP && window.AUDIO_MAP[text];
    if (!entry) return speakWithVoice(text);
    if (!packBuf) {
      sayStatus("Loading the audio\u2026 tap again in a moment.");
      loadPack().then(function (b) { if (b) sayStatus("Audio is ready. Tap the button again."); else speakWithVoice(text); });
      return;
    }
    try {
      setPlaybackSession();
      try { if (window.speechSynthesis && window.speechSynthesis.speaking) window.speechSynthesis.cancel(); } catch (e) {}
      var el = getPlayer();
      try { el.pause(); } catch (e) {}
      if (clipUrl) { try { URL.revokeObjectURL(clipUrl); } catch (e) {} }
      clipUrl = URL.createObjectURL(new Blob([packBuf.slice(entry[0], entry[0] + entry[1])], { type: "audio/mpeg" }));
      el.onplaying = function () { sayStatus("Playing\u2026"); };
      el.onended = function () { sayStatus(""); };
      el.onerror = function () { speakWithVoice(text); };
      el.defaultPlaybackRate = rate; el.playbackRate = rate;
      try { el.preservesPitch = true; el.webkitPreservesPitch = true; } catch (e) {}
      el.onloadedmetadata = function () { el.playbackRate = rate; };
      el.src = clipUrl;
      var pr = el.play();
      if (pr && pr.catch) pr.catch(function () { speakWithVoice(text); });
    } catch (e) { speakWithVoice(text); }
  }
  function speakWithVoice(text) {
    var syn = window.speechSynthesis;
    if (!syn) { sayStatus("Audio is not available in this browser."); return; }
    try {
      openPlaybackSession();
      var v = germanVoice(), u = new SpeechSynthesisUtterance(text);
      u.lang = "de-DE"; u.rate = 0.9 * rate; u.volume = 1;
      if (v) u.voice = v;
      u.onstart = function () { sayStatus("Playing\u2026"); };
      u.onend = function () { sayStatus(""); closePlaybackSession(); };
      u.onerror = function (ev) { sayStatus("Could not play the audio (" + (ev && ev.error ? ev.error : "error") + ")."); closePlaybackSession(); };
      utterRef = u; /* keep a reference so the browser does not discard it mid-speech */
      var go = function () { try { syn.resume(); } catch (e) {} syn.speak(u); };
      if (syn.speaking || syn.pending) { syn.cancel(); setTimeout(go, 80); } else { go(); }
      var hasVoices = (syn.getVoices() || []).length > 0;
      if (hasVoices && !v) sayStatus("No German voice is installed on this device, so it may sound off. Add one in the device's language and speech settings.");
    } catch (e) { sayStatus("Speech is not available in this browser."); closePlaybackSession(); }
  }
  if ("speechSynthesis" in window) { try { window.speechSynthesis.getVoices(); window.speechSynthesis.onvoiceschanged = function () { window.speechSynthesis.getVoices(); }; } catch (e) {} }

  function route() {
    var h = location.hash.replace(/^#\/?/, "").split("/");
    if (h[0] === "sounds") return viewSounds();
    if (h[0] === "c" && cats[+h[1]]) {
      if (h[2] !== undefined) return viewCard(+h[1], +h[2]);
      return viewCat(+h[1]);
    }
    viewHome(); window.scrollTo(0, 0);
  }
  document.addEventListener("keydown", function (e) {
    var card = document.getElementById("card");
    if (!card || e.target.closest("button, a, input")) return;
    if (e.key === " " || e.key === "Enter") { e.preventDefault(); card.click(); }
    if (e.key === "ArrowRight") document.getElementById("next").click();
    if (e.key === "ArrowLeft") document.getElementById("prev").click();
  });
  window.addEventListener("hashchange", route);
  applyTheme();
  route();
  setPlaybackSession();
  window.addEventListener("load", function () { loadPack(); });

  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
})();
