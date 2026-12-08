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

  /* ---------- search ---------- */
  var searchIndex = null, fromSearch = null;
  function norm(s) { return String(s).toLowerCase().replace(/\u00df/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  function norm2(s) { return String(s).toLowerCase().replace(/\u00e4/g, "ae").replace(/\u00f6/g, "oe").replace(/\u00fc/g, "ue").replace(/\u00df/g, "ss"); }
  function rowLabel(card) {
    var t = textFor(card);
    return card.kind === "pattern" && card.p.category === "Verbs" && card.p.verb ? card.p.verb + " \u2014 " + card.p.note.split("\n")[0].split(": ")[1] : t.en;
  }
  function buildIndex() {
    searchIndex = [];
    cats.forEach(function (c, ci) {
      c.cards.forEach(function (card, n) {
        var parts = [];
        if (card.kind === "fixed") parts.push(card.f.english, card.f.german, card.f.note || "");
        else {
          Object.keys(card.p.forms).forEach(function (k) { parts.push(card.p.forms[k].en, card.p.forms[k].de); });
          parts.push(card.p.note || "", card.p.verb || "");
        }
        var raw = parts.join(" ").replace(/\{q\}/g, " ");
        searchIndex.push({ ci: ci, n: n, card: card, hay: norm(raw) + " " + norm2(raw), cat: c.name });
      });
    });
  }
  function runSearch(q) {
    if (!searchIndex) buildIndex();
    var words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    var out = [];
    searchIndex.forEach(function (e, idx) {
      var score = 0;
      for (var i = 0; i < words.length; i++) {
        var p = e.hay.indexOf(words[i]);
        if (p < 0) return;
        if (p === 0 || e.hay.charAt(p - 1) === " ") score += 2;
      }
      out.push({ e: e, score: score, idx: idx });
    });
    out.sort(function (a, b) { return b.score - a.score || a.idx - b.idx; });
    return out.map(function (x) { return x.e; });
  }
  function drawResults(q) {
    var box = document.getElementById("results"), catsBox = document.getElementById("catsbox");
    if (!q.trim()) { box.innerHTML = ""; catsBox.hidden = false; return; }
    catsBox.hidden = true;
    var res = runSearch(q), shown = res.slice(0, 60);
    if (!res.length) { box.innerHTML = '<p class="small">No matches. Try a shorter word, or the English or German spelling.</p>'; return; }
    var html = '<p class="small">' + res.length + (res.length === 1 ? " match" : " matches") + (res.length > 60 ? " (showing the first 60)" : "") + '</p><ul class="list">';
    shown.forEach(function (e) {
      var t = textFor(e.card);
      html += '<li><button class="item" data-ci="' + e.ci + '" data-n="' + e.n + '"><span class="dot ' + status(e.card) + '"></span>' +
        '<span class="txt">' + esc(rowLabel(e.card)) + '<br><span class="small">' + esc(t.de) + '</span></span><span class="tag">' + esc(e.cat) + '</span></button></li>';
    });
    box.innerHTML = html + "</ul>";
    box.querySelectorAll(".item").forEach(function (b) { b.onclick = function () { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); fromSearch = { q: q, y: window.scrollY }; go("#/c/" + b.dataset.ci + "/" + b.dataset.n); }; });
  }

  function viewHome() {
    var total = 0, got = 0;
    cats.forEach(function (c) { total += c.cards.length; got += known(c); });
    var html = '<h1>English to German Flashcards</h1><p class="sub">English to German phrases for travel and everyday conversation.</p>' +
      '<div class="overall"><div class="bar"><i style="width:' + (total ? got / total * 100 : 0) + '%"></i></div>' +
      '<div class="small">' + got + ' of ' + total + ' cards marked Got it</div></div>' +
      '<input id="q" class="search" type="search" placeholder="Search English or German" style="display:block;width:100%;box-sizing:border-box;font-size:16px;-webkit-appearance:none;appearance:none" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search"><div id="results"></div>' +
      '<div id="catsbox"><h2>Categories</h2><ul class="cats" style="margin-top:12px">';
    cats.forEach(function (c, i) {
      var k = known(c);
      html += '<li><button class="cat" data-cat="' + i + '"><span class="name">' + esc(c.name) + (c.cards.length && k === c.cards.length ? ' <span class="done-star" title="All cards marked Got it">\u2605</span>' : '') + '</span>' +
        '<span class="meta">' + c.cards.length + ' cards · ' + k + ' got it</span>' +
        '<span class="bar"><i style="width:' + (c.cards.length ? k / c.cards.length * 100 : 0) + '%"></i></span></button></li>';
    });
    html += '</ul><button class="cat" id="sounds" style="margin-top:12px;width:100%"><span class="name">German sounds</span><span class="meta">How ä, ö, ü, ch and other letters sound</span></button></div><div class="themes"><div class="small">Color scheme</div><div class="row">';
    THEMES.forEach(function (t) {
      html += '<button class="swatch" data-theme="' + t.id + '" aria-pressed="' + (t.id === theme) + '"><i style="background:' + t.color + '"></i>' + t.name + '</button>';
    });
    html += '</div><button class="linkbtn" id="reset">Reset my progress</button></div>';
    app.innerHTML = html;
    app.querySelectorAll(".cat[data-cat]").forEach(function (b) { b.onclick = function () { go("#/c/" + b.dataset.cat); }; });
    document.getElementById("sounds").onclick = function () { go("#/sounds"); };
    document.getElementById("q").addEventListener("input", function (e) { drawResults(e.target.value); });
    if (fromSearch) {
      var fs = fromSearch; fromSearch = null;
      document.getElementById("q").value = fs.q; drawResults(fs.q);
      window.scrollTo(0, fs.y);
    }
    app.querySelectorAll(".swatch").forEach(function (b) {
      b.onclick = function () { theme = b.dataset.theme; store.set("gf.theme", theme); applyTheme(); viewHome(); };
    });
    document.getElementById("reset").onclick = function () {
      if (window.confirm("Clear all Got it / Still learning marks?")) { progress = {}; store.set("gf.progress", progress); viewHome(); }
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
    fromSearch = null;
    var c = cats[ci];
    var html = '<div class="topbar"><button class="back" id="home">← Categories</button><span class="count">' + known(c) + ' / ' + c.cards.length + ' got it</span></div>' +
      '<h2>' + esc(c.name) + '</h2><ul class="list">';
    c.cards.forEach(function (card, i) {
      var t = textFor(card);
      var tag = card.kind === "pattern" ? (card.p.slots ? "pronoun + number" : (effKey(card) === "default" ? "number" : "pronoun")) : "";
      html += '<li><button class="item" data-i="' + i + '"><span class="dot ' + status(card) + '" title="' + (status(card) || "new") + '"></span>' +
        '<span class="txt">' + esc(card.kind === "pattern" && card.p.category === "Verbs" && card.p.verb ? card.p.verb + " \u2014 " + card.p.note.split("\n")[0].split(": ")[1] : t.en) + '</span>' + (tag ? '<span class="tag">' + tag + '</span>' : "") + '</button></li>';
    });
    html += "</ul>";
    app.innerHTML = html;
    document.getElementById("home").onclick = function () { go("#/"); };
    app.querySelectorAll(".item").forEach(function (b) { b.onclick = function () { go("#/c/" + ci + "/" + b.dataset.i); }; });
    window.scrollTo(0, 0);
  }

  // Nouns found in the deck and their gender: m = der, f = die, n = das, p = plural only
  var NOUNS = {"WLAN-Passwort":"m","Abend":"m","Affe":"m","Anwalt":"m","Apfel":"m","Apfelsaft":"m","April":"m","Arm":"m","Arzt":"m","Aufzug":"m","August":"m","Badeanzug":"m","Bahnhof":"m","Balkon":"m","Bauch":"m","Bauer":"m","Baum":"m","Berg":"m","Berge":"m","Beinbruch":"m","Bär":"m","Boden":"m","Brei":"m","Bruder":"m","Brokkoli":"m","Bus":"m","Dank":"m","Daumen":"m","Dezember":"m","Dienstag":"m","Donnerstag":"m","Durst":"m","Eimern":"m","Elefant":"m","Fahrer":"m","Februar":"m","Fernseher":"m","Feuerwehrmann":"m","Finger":"m","Fisch":"m","Flug":"m","Flughafen":"m","Fluss":"m","Freitag":"m","Freund":"m","Fuchs":"m","Fuß":"m","Garten":"m","Geldbeutel":"m","Gott":"m","Gürtel":"m","Hals":"m","Handschuh":"m","Herd":"m","Himmel":"m","Hund":"m","Hunger":"m","Hut":"m","Hügel":"m","Ingenieur":"m","Januar":"m","Juli":"m","Juni":"m","Kaffee":"m","Kakao":"m","Keller":"m","Kellner":"m","Knoblauch":"m","Koch":"m","Kohl":"m","Kontakt":"m","Kopf":"m","Kopfsalat":"m","Krankenwagen":"m","Kuchen":"m","Kühlschrank":"m","Künstler":"m","Kürbis":"m","Lachs":"m","Lastwagen":"m","Lehrer":"m","Löwe":"m","Mai":"m","Mais":"m","Mantel":"m","Markt":"m","Mechaniker":"m","Meister":"m","Mittwoch":"m","Monat":"m","Mond":"m","Montag":"m","Morgen":"m","Mund":"m","Nachbars":"m","Nachmittag":"m","Nagel":"m","Nebel":"m","November":"m","Oktober":"m","Onkel":"m","Park":"m","Passwort":"m","Pfeffer":"m","Pfirsich":"m","Pilot":"m","Pilz":"m","Platz":"m","Polizist":"m","Pullover":"m","Regen":"m","Reis":"m","Reisepass":"m","Rettich":"m","Rock":"m","Rotwein":"m","Rücken":"m","Sack":"m","Saft":"m","Salat":"m","Samstag":"m","Schal":"m","Schinken":"m","Schlüssel":"m","Schnee":"m","Schrank":"m","Schreibtisch":"m","Schuh":"m","Sekt":"m","September":"m","Sessel":"m","Sinn":"m","Sohn":"m","Sonnenschein":"m","Sonntag":"m","Spargel":"m","Spaß":"m","Spiegel":"m","Spinat":"m","Stau":"m","Stern":"m","Stiefel":"m","Strand":"m","Student":"m","Stuhl":"m","Supermarkt":"m","Tag":"m","Tee":"m","Teppich":"m","Tisch":"m","Urlaub":"m","Vater":"m","Vogel":"m","Vorhang":"m","Wald":"m","Weg":"m","Wein":"m","Weißwein":"m","Wille":"m","Wind":"m","Wolf":"m","Wurm":"m","Zahn":"m","Zucker":"m","Zug":"m","März":"m","Blumenkohl":"m","Appetit":"m","Million":"f","Maus":"f","U-Bahn":"f","Ananas":"f","Apotheke":"f","Aprikose":"f","Badewanne":"f","Bahn":"f","Bank":"f","Banane":"f","Bettdecke":"f","Birne":"f","Blaubeere":"f","Blume":"f","Brille":"f","Brust":"f","Brücke":"f","Bushaltestelle":"f","Butter":"f","Bäckerei":"f","Cola":"f","Cousine":"f","Cousin":"f","Ehemann":"f","Großvater":"f","Kleiderschrank":"f","Käse":"f","See":"f","Decke":"f","Dusche":"f","Ehefrau":"f","Einladung":"f","Entschuldigung":"f","Erdbeere":"f","Fahrkarte":"f","Fahrkarten":"f","Familie":"f","Fähre":"f","Frau":"f","Freundin":"f","Garage":"f","Größe":"f","Gurke":"f","Gesundheit":"f","Großmutter":"f","Hand":"f","Haltestelle":"f","Hilfe":"f","Himbeere":"f","Hose":"f","Jacke":"f","Karotte":"f","Karte":"f","Kartoffel":"f","Katze":"f","Kirche":"f","Kirsche":"f","Kirschen":"f","Klappe":"f","Klemme":"f","Klimaanlage":"f","Kiwi":"f","Kokosnuss":"f","Kohlensäure":"f","Krankenschwester":"f","Kuh":"f","Küche":"f","Lampe":"f","Limette":"f","Limonade":"f","Mango":"f","Melone":"f","Metzgerei":"f","Milch":"f","Mutter":"f","Mütze":"f","Nacht":"f","Nase":"f","Nüsse":"f","Orange":"f","Paprika":"f","Person":"f","Personen":"f","Pflaume":"f","Pizza":"f","Polizei":"f","Polizeiwache":"f","Post":"f","Rechnung":"f","Reise":"f","Reservierung":"f","Ruhe":"f","Schule":"f","Schulter":"f","Schwester":"f","Socke":"f","Sonne":"f","Speisekarte":"f","Stadt":"f","Straße":"f","Straßenbahn":"f","Stunde":"f","Suppe":"f","Taten":"f","Tankstelle":"f","Tante":"f","Tochter":"f","Toilette":"f","Tomate":"f","Tomaten":"f","Treppe":"f","Tür":"f","Unterwäsche":"f","Wand":"f","Wassermelone":"f","Weintraube":"f","Wolke":"f","Woche":"f","Wurst":"f","Zeit":"f","Ziege":"f","Zitrone":"f","Zucchini":"f","Zwiebel":"f","Übung":"f","Sitten":"f","Ente":"f","Pferd":"n","T-Shirt":"n","Auge":"n","Augen":"n","Auto":"n","Baby":"n","Badezimmer":"n","Bein":"n","Bett":"n","Betten":"n","Bier":"n","Boot":"n","Brot":"n","Café":"n","Dach":"n","Dorf":"n","Dörfer":"n","Ei":"n","Eis":"n","Fahrrad":"n","Fenster":"n","Fleisch":"n","Flugzeug":"n","Foto":"n","Frühstück":"n","Gepäck":"n","Gesicht":"n","Gewitter":"n","Glas":"n","Gleis":"n","Haar":"n","Haus":"n","Hemd":"n","Herz":"n","Hotel":"n","Huhn":"n","Hähnchen":"n","Jahr":"n","Jubeljahre":"n","Kaninchen":"n","Kind":"n","Kinderspiel":"n","Kissen":"n","Kleid":"n","Knie":"n","Krankenhaus":"n","Länder":"n","Leben":"n","Meer":"n","Mineralwasser":"n","Motorrad":"n","Museum":"n","Ohr":"n","Problem":"n","Regal":"n","Reh":"n","Restaurant":"n","Rindfleisch":"n","Salz":"n","Schaf":"n","Schiff":"n","Schlafzimmer":"n","Schloss":"n","Schnitzel":"n","Schwein":"n","Schweinefleisch":"n","Shirt":"n","Sofa":"n","Stadtzentrum":"n","Taxi":"n","Wasser":"n","Wetter":"n","Wiedersehen":"n","Wochenende":"n","Wohnzimmer":"n","Worte":"n","Zimmer":"n","Eltern":"p","Nudeln":"p","Erbsen":"p","Bohnen":"p","Jeans":"p"};
  var GLABEL = { m: "masculine", f: "feminine", n: "neuter", p: "plural" };
  var DET = {};
  "der die das den dem des ein eine einen einem einer eines kein keine keinen keinem keiner mein meine meinen meinem meiner unser unsere unseren".split(" ").forEach(function (w) { DET[w] = 1; });
  function colorize(text) {
    var re = /([A-Za-z\u00c4\u00d6\u00dc\u00e4\u00f6\u00fc\u00df\u00e9]+(?:-[A-Za-z\u00c4\u00d6\u00dc\u00e4\u00f6\u00fc\u00df\u00e9]+)*)|([^A-Za-z\u00c4\u00d6\u00dc\u00e4\u00f6\u00fc\u00df\u00e9]+)/g;
    var parts = [], m;
    while ((m = re.exec(text))) parts.push({ w: m[1] || null, s: m[2] || m[1] });
    var chips = [], i;
    for (i = 0; i < parts.length; i++) {
      var w = parts[i].w;
      if (w && Object.prototype.hasOwnProperty.call(NOUNS, w)) {
        var start = i;
        if (i >= 2 && parts[i - 1].s === " " && parts[i - 2].w && DET[parts[i - 2].w.toLowerCase()]) start = i - 2;
        chips.push({ a: start, b: i, g: NOUNS[w] });
      }
    }
    if (!chips.length) return null;
    var out = "", p = 0;
    chips.forEach(function (c) {
      for (; p < c.a; p++) out += esc(parts[p].s);
      var txt = ""; for (var k = c.a; k <= c.b; k++) txt += parts[k].s;
      out += '<span class="art art-' + c.g + '" title="' + GLABEL[c.g] + '">' + esc(txt) + "</span>";
      p = c.b + 1;
    });
    for (; p < parts.length; p++) out += esc(parts[p].s);
    var single = chips.length === 1 && parts.slice(0, chips[0].a).length === 0 && parts.slice(chips[0].b + 1).every(function (x) { return !x.w; });
    return { html: out, single: single, g: chips[0].g };
  }
  function showGerman(t) {
    var el = document.getElementById("de"), r = colorize(t.de);
    if (!r) { el.textContent = t.de; return; }
    el.innerHTML = r.html + (r.single
      ? '<span class="gword">' + GLABEL[r.g] + '</span>'
      : '<span class="gleg"><span class="art art-m">der</span><span class="art art-f">die</span><span class="art art-n">das</span> noun colors</span>');
  }

  function celebrate(name, all, done) {
    var colors = ["#f5b301", "#e8695f", "#19c3b1", "#8e5ad7", "#ffd23f", "#4caf6a"], stars = "";
    for (var i = 0; i < (all ? 90 : 28); i++) {
      stars += '<i class="star" style="--x:' + Math.round(Math.random() * 100) + '%;--s:' + (16 + Math.round(Math.random() * 26)) + 'px;--d:' + (2.6 + Math.random() * 2.2).toFixed(2) + 's;--l:' + (Math.random() * 1.2).toFixed(2) + 's;--c:' + colors[i % colors.length] + '">\u2605</i>';
    }
    if (all) {
      for (var j = 0; j < 80; j++) {
        stars += '<i class="conf" style="--x:' + Math.round(Math.random() * 100) + '%;--d:' + (3 + Math.random() * 3).toFixed(2) + 's;--l:' + (Math.random() * 2.5).toFixed(2) + 's;--c:' + colors[j % colors.length] + ';--w:' + (6 + Math.round(Math.random() * 8)) + 'px"></i>';
      }
    }
    var el = document.createElement("div");
    el.className = "party" + (all ? " finale" : ""); el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Category complete");
    el.innerHTML = stars + '<div class="panel"><div class="bigstar">\u2605</div><h2>' + (all ? "You did it!" : "All done!") + '</h2>' +
      '<p>' + (all ? "Every single card in the app is marked Got it. Congratulations!" : "You got every card in \u201c" + esc(name) + "\u201d.") + '</p><button class="btn" id="partyok">Continue</button></div>';
    document.body.appendChild(el);
    var closed = false;
    function close() { if (closed) return; closed = true; el.remove(); done(); }
    el.querySelector("#partyok").onclick = close;
    el.onclick = function (e) { if (e.target === el) close(); };
    setTimeout(close, all ? 25000 : 9000);
    el.querySelector("#partyok").focus();
  }

  function viewCard(ci, n) {
    var c = cats[ci], card = c.cards[n];
    if (!card) return viewCat(ci);
    var hasPron = card.kind === "pattern" && Object.keys(card.p.forms).some(function (k) { return k !== "default"; });
    var hasQ = card.kind === "pattern" && card.p.slots;
    var canSpeak = true;

    var html = '<div class="topbar"><button class="back" id="back">← ' + (fromSearch ? "Search results" : esc(c.name)) + '</button><span class="count">' + (n + 1) + ' / ' + c.cards.length + '</span></div>' +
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
    html += '<div class="actions"><button class="btn learn" id="learn">Still learning</button><button class="btn know" id="know">Got it</button></div>' +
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
    function mark(s) {
      setStatus(card, s); update();
      if (s === "known" && status(card) === "known" && known(c) === c.cards.length) {
        var all = cats.every(function (x) { return known(x) === x.cards.length; });
        setTimeout(function () { celebrate(c.name, all, function () { go("#/c/" + ci); }); }, 250);
      } else if (status(card)) setTimeout(advance, 250);
    }
    document.getElementById("learn").onclick = function () { mark("learning"); };
    document.getElementById("know").onclick = function () { mark("known"); };
    document.getElementById("back").onclick = function () { go(fromSearch ? "#/" : "#/c/" + ci); };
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
    var keepY = fromSearch ? fromSearch.y : 0;
    viewHome(); window.scrollTo(0, keepY);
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
