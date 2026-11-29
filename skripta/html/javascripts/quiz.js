// Procvičování (stránka procvicovani/index.html): filtr úloh podle typu testu a zdroje, průchod jednu po druhé,
// odškrtnutí „hotovo“ a poznámka ke každé úloze. Data (window.QUIZ_DATA) generuje tools/build_quiz.py.
// Stav (hotovo, poznámky, filtry) se ukládá jen v tomto prohlížeči (localStorage); záloha přes export/import JSON.
(function () {
  var app = document.getElementById("quiz-app");
  if (!app || !window.QUIZ_DATA) return;
  var DATA = window.QUIZ_DATA, TYPES = window.QUIZ_TYPES || {};
  var SOURCES = ["Typové úlohy", "Ukázkový test", "Cvičení", "Úlohy navíc", "Sbírka"];
  var KEY = "icc-quiz-v1", KEY_UI = "icc-quiz-ui-v1";
  var byId = {};
  DATA.forEach(function (u) { byId[u.id] = u; });

  function load(k, def) {
    try { var v = JSON.parse(localStorage.getItem(k)); return v || def; } catch (e) { return def; }
  }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var store = load(KEY, {});            // id -> {done: bool, note: string, t: čas změny}
  var ui = load(KEY_UI, {});
  var f = {
    types: ui.types || [1, 2, 3, 4], sources: ui.sources || SOURCES.slice(), status: ui.status || "all",
    q: "", shuffle: !!ui.shuffle, seed: ui.seed || 1
  };
  var list = [];

  function st(id) { return store[id] || {}; }
  function setSt(id, patch) {
    var s = Object.assign({}, st(id), patch, { t: Date.now() });
    if (!s.done && !s.note) delete store[id]; else store[id] = s;
    save(KEY, store);
  }
  function saveUi() { save(KEY_UI, { types: f.types, sources: f.sources, status: f.status, shuffle: f.shuffle, seed: f.seed }); }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function plain(html) { var d = document.createElement("div"); d.innerHTML = html; return d.textContent || ""; }
  var TEXT = {};
  function text(u) { return TEXT[u.id] || (TEXT[u.id] = (u.title + " " + plain(u.task)).toLowerCase()); }

  function rnd(seed) { return function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; }

  function compute() {
    var q = f.q.trim().toLowerCase();
    list = DATA.filter(function (u) {
      if (f.types.indexOf(u.type) < 0 || f.sources.indexOf(u.source) < 0) return false;
      var s = st(u.id);
      if (f.status === "todo" && s.done) return false;
      if (f.status === "done" && !s.done) return false;
      if (f.status === "note" && !s.note) return false;
      return !q || text(u).indexOf(q) >= 0;
    });
    if (f.shuffle) {
      var r = rnd(f.seed);
      for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var x = list[i]; list[i] = list[j]; list[j] = x; }
    }
  }

  function typeset(el) {
    if (window.MathJax && MathJax.startup && MathJax.startup.promise) {
      MathJax.startup.promise.then(function () { return MathJax.typesetPromise([el]); }).catch(function () {});
    }
  }

  function progress() {
    var h = '<div class="quiz-progress">';
    Object.keys(TYPES).forEach(function (t) {
      var all = DATA.filter(function (u) { return u.type == t; });
      var done = all.filter(function (u) { return st(u.id).done; }).length;
      var pct = all.length ? Math.round(100 * done / all.length) : 0;
      h += '<button class="quiz-prog' + (f.types.length === 1 && f.types[0] == t ? " is-on" : "") + '" data-only="' + t + '">' +
        '<span class="quiz-prog-name">' + t + " · " + esc(TYPES[t]) + '</span><span class="quiz-prog-num">' + done + " / " + all.length +
        '</span><span class="quiz-bar"><span style="width:' + pct + '%"></span></span></button>';
    });
    return h + "</div>";
  }

  function chips(name, values, on, label) {
    return '<div class="quiz-chips" data-group="' + name + '">' + values.map(function (v) {
      return '<button class="quiz-chip' + (on.indexOf(v) >= 0 ? " is-on" : "") + '" data-val="' + esc(v) + '">' + esc(label ? label(v) : v) + "</button>";
    }).join("") + "</div>";
  }

  function renderList() {
    compute();
    var h = progress();
    h += '<div class="quiz-filters">' +
      chips("types", [1, 2, 3, 4], f.types, function (t) { return t + " " + TYPES[t]; }) +
      chips("sources", SOURCES, f.sources) +
      '<div class="quiz-row">' +
      '<select class="quiz-status">' +
      [["all", "Všechny"], ["todo", "Nehotové"], ["done", "Hotové"], ["note", "S poznámkou"]].map(function (o) {
        return '<option value="' + o[0] + '"' + (f.status === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
      }).join("") + "</select>" +
      '<input class="quiz-search" type="search" placeholder="Hledat v zadání…" value="' + esc(f.q) + '">' +
      '<label class="quiz-check"><input type="checkbox" class="quiz-shuffle"' + (f.shuffle ? " checked" : "") + "> náhodné pořadí</label>" +
      "</div></div>";
    h += '<div class="quiz-actions"><button class="md-button md-button--primary quiz-start"' + (list.length ? "" : " disabled") +
      ">Začít (" + list.length + ")</button>" +
      '<button class="md-button quiz-start-todo">Náhodná nehotová</button></div>';
    h += '<ol class="quiz-list">' + list.map(function (u, i) {
      var s = st(u.id);
      return '<li class="quiz-item' + (s.done ? " is-done" : "") + '" data-i="' + i + '">' +
        '<span class="quiz-tick">' + (s.done ? "✓" : "") + "</span>" +
        '<span class="quiz-item-title">' + esc(u.title) + (u.snippet ? "<small>" + esc(u.snippet) + "</small>" : "") + "</span>" +
        '<span class="quiz-badge quiz-t' + u.type + '">' + u.type + "</span>" +
        '<span class="quiz-src">' + esc(u.source) + "</span>" +
        (s.note ? '<span class="quiz-has-note" title="' + esc(s.note) + '">✎</span>' : "") + "</li>";
    }).join("") + "</ol>";
    h += '<div class="quiz-backup">Pokrok a poznámky se ukládají jen v tomto prohlížeči. ' +
      '<button class="md-button quiz-export">Stáhnout zálohu</button> <label class="md-button quiz-import">Nahrát zálohu' +
      '<input type="file" accept="application/json" hidden></label></div>';
    app.innerHTML = h;
  }

  var cur = -1;
  function open(i) {
    if (!list.length) return;
    cur = (i + list.length) % list.length;
    var id = list[cur].id;
    if (location.hash !== "#u/" + id) history.replaceState(null, "", "#u/" + id);
    renderTask();
  }

  function renderTask() {
    var u = list[cur], s = st(u.id);
    app.innerHTML =
      '<div class="quiz-nav">' +
      '<button class="md-button quiz-back">← Seznam</button>' +
      '<button class="md-button quiz-prev">‹ Předchozí</button>' +
      '<span class="quiz-pos">' + (cur + 1) + " / " + list.length + "</span>" +
      '<button class="md-button quiz-next">Další ›</button></div>' +
      '<h2 class="quiz-title">' + esc(u.title) + "</h2>" +
      '<p class="quiz-meta"><span class="quiz-badge quiz-t' + u.type + '">' + u.type + "</span> " + esc(TYPES[u.type]) +
      " · " + esc(u.source) + ' · <a href="' + u.url + '">otevřít ve skriptech</a></p>' +
      '<div class="quiz-task">' + u.task + "</div>" +
      (u.solution ? '<div class="quiz-sol">' + u.solution + "</div>" : '<p><a href="' + u.url + '">Řešení je ve skriptech.</a></p>') +
      '<div class="quiz-mine">' +
      '<button class="md-button quiz-done' + (s.done ? " md-button--primary" : "") + '">' + (s.done ? "✓ Hotovo" : "Označit jako hotové") + "</button>" +
      '<textarea class="quiz-note" rows="4" placeholder="Poznámka k úloze (ukládá se sama)…">' + esc(s.note || "") + "</textarea>" +
      '<span class="quiz-saved"></span></div>' +
      '<div class="quiz-nav quiz-nav--bottom"><button class="md-button quiz-prev">‹ Předchozí</button>' +
      '<button class="md-button md-button--primary quiz-next">Další ›</button></div>' +
      '<p class="quiz-keys">Klávesy: ← → předchozí / další, H hotovo, R řešení.</p>';
    typeset(app);
    window.scrollTo(0, app.getBoundingClientRect().top + window.scrollY - 80);
  }

  function route() {
    var m = /^#u\/(.+)$/.exec(location.hash);
    compute();
    if (m && byId[m[1]]) {
      var i = list.findIndex(function (u) { return u.id === m[1]; });
      if (i < 0) { list = [byId[m[1]]]; i = 0; }
      cur = i; renderTask();
    } else { cur = -1; renderList(); }
  }

  function toggleDone() {
    var u = list[cur]; setSt(u.id, { done: !st(u.id).done });
    var b = app.querySelector(".quiz-done"), d = st(u.id).done;
    b.textContent = d ? "✓ Hotovo" : "Označit jako hotové";
    b.classList.toggle("md-button--primary", d);
  }

  app.addEventListener("click", function (e) {
    var t = e.target;
    var only = t.closest(".quiz-prog");
    if (only) { f.types = [parseInt(only.getAttribute("data-only"), 10)]; saveUi(); renderList(); return; }
    var chip = t.closest(".quiz-chip");
    if (chip) {
      var g = chip.parentNode.getAttribute("data-group"), v = chip.getAttribute("data-val");
      if (g === "types") v = parseInt(v, 10);
      var arr = f[g], k = arr.indexOf(v);
      if (k >= 0) arr.splice(k, 1); else arr.push(v);
      saveUi(); renderList(); return;
    }
    var it = t.closest(".quiz-item");
    if (it) { open(parseInt(it.getAttribute("data-i"), 10)); return; }
    if (t.closest(".quiz-start")) { open(0); return; }
    if (t.closest(".quiz-start-todo")) {
      compute();
      var todo = list.filter(function (u) { return !st(u.id).done; });
      if (!todo.length) return;
      var pick = todo[Math.floor(Math.random() * todo.length)];
      open(list.indexOf(pick)); return;
    }
    if (t.closest(".quiz-back")) { history.replaceState(null, "", location.pathname); renderList(); return; }
    if (t.closest(".quiz-prev")) { open(cur - 1); return; }
    if (t.closest(".quiz-next")) { open(cur + 1); return; }
    if (t.closest(".quiz-done")) { toggleDone(); return; }
    if (t.closest(".quiz-export")) {
      var blob = new Blob([JSON.stringify(store, null, 1)], { type: "application/json" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "icc-procvicovani.json"; a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    }
  });

  app.addEventListener("change", function (e) {
    var t = e.target;
    if (t.classList.contains("quiz-status")) { f.status = t.value; saveUi(); renderList(); }
    else if (t.classList.contains("quiz-shuffle")) { f.shuffle = t.checked; f.seed = Math.floor(Math.random() * 1e9) + 1; saveUi(); renderList(); }
    else if (t.type === "file" && t.files[0]) {
      var r = new FileReader();
      r.onload = function () {
        try {
          var d = JSON.parse(r.result);
          Object.keys(d).forEach(function (id) { if (!store[id] || (d[id].t || 0) > (store[id].t || 0)) store[id] = d[id]; });
          save(KEY, store); renderList();
        } catch (err) { t.value = ""; }
      };
      r.readAsText(t.files[0]);
    }
  });

  var noteT = 0;
  app.addEventListener("input", function (e) {
    var t = e.target;
    if (t.classList.contains("quiz-search")) {
      f.q = t.value; var pos = t.selectionStart; renderList();
      var n = app.querySelector(".quiz-search"); n.focus(); n.setSelectionRange(pos, pos);
    } else if (t.classList.contains("quiz-note")) {
      clearTimeout(noteT);
      var id = list[cur].id, val = t.value;
      noteT = setTimeout(function () {
        setSt(id, { note: val });
        var s = app.querySelector(".quiz-saved"); if (s) { s.textContent = "uloženo"; setTimeout(function () { s.textContent = ""; }, 1200); }
      }, 400);
    }
  });

  document.addEventListener("keydown", function (e) {
    if (cur < 0 || e.metaKey || e.ctrlKey || e.altKey) return;
    var tag = (e.target.tagName || "").toLowerCase();
    if (tag === "textarea" || tag === "input" || tag === "select") return;
    if (e.key === "ArrowRight") open(cur + 1);
    else if (e.key === "ArrowLeft") open(cur - 1);
    else if (e.key === "h" || e.key === "H") toggleDone();
    else if (e.key === "r" || e.key === "R") {
      var d = app.querySelector(".quiz-sol details"); if (d) d.open = !d.open;
    }
  });

  window.addEventListener("hashchange", route);
  route();
})();
