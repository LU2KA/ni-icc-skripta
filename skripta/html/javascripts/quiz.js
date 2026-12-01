// Procvičování (stránka procvicovani/index.html): filtr úloh podle typu testu, obtížnosti, zdroje, stavu a vlastních
// skupin, průchod jednu po druhé, odškrtnutí „hotovo“, poznámka a zařazení do skupin u každé úlohy.
// Data (window.QUIZ_DATA, u každé úlohy level L/S/T) generuje tools/build_quiz.py ze src/obtiznost.json.
// Stav se ukládá jen v tomto prohlížeči (localStorage); záloha přes export/import JSON.
(function () {
  var app = document.getElementById("quiz-app");
  if (!app || !window.QUIZ_DATA) return;
  var DATA = window.QUIZ_DATA, TYPES = window.QUIZ_TYPES || {};
  var SOURCES = ["Typové úlohy", "Testové úlohy", "Ukázkový test", "Cvičení", "Úlohy navíc", "Sbírka"];
  var LEVELS = ["L", "S", "T"], LNAME = { L: "lehká", S: "střední", T: "těžká", "": "bez hodnocení" };
  var LORD = { L: 0, S: 1, T: 2, "": 3 };
  var KEY = "icc-quiz-v1", KEY_UI = "icc-quiz-ui-v2";
  var byId = {}, order = {};
  DATA.forEach(function (u, i) { byId[u.id] = u; order[u.id] = i; u.level = u.level || ""; });

  function load(k, def) {
    try { var v = JSON.parse(localStorage.getItem(k)); return v || def; } catch (e) { return def; }
  }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  // store: id -> {done, note, groups: [...], t}; store.__groups = seznam názvů skupin (kvůli pořadí a prázdným skupinám)
  var store = load(KEY, {});
  if (!Array.isArray(store.__groups)) store.__groups = [];
  var ui = load(KEY_UI, {});
  var f = {
    types: ui.types || [1, 2, 3, 4], levels: ui.levels || ["L", "S", "T", ""], sources: ui.sources || SOURCES.slice(),
    status: ui.status || "all", group: ui.group || "", sort: ui.sort || "default", seed: ui.seed || 1, q: ""
  };
  var list = [], cur = -1, armed = null;
  if (ui.sources && !(ui.knownSources || []).length) {   // nový zdroj (Testové úlohy) zapnout i se starým uloženým filtrem
    SOURCES.forEach(function (x) { if ((ui.sources || []).indexOf(x) < 0 && x === "Testové úlohy") f.sources.push(x); });
  }

  function groups() { return store.__groups; }
  function st(id) { return store[id] || {}; }
  function setSt(id, patch) {
    var s = Object.assign({}, st(id), patch, { t: Date.now() });
    if (!s.done && !s.note && !(s.groups && s.groups.length)) delete store[id]; else store[id] = s;
    save(KEY, store);
  }
  function saveUi() {
    save(KEY_UI, { knownSources: SOURCES, types: f.types, levels: f.levels, sources: f.sources, status: f.status, group: f.group, sort: f.sort, seed: f.seed });
  }
  function addGroup(name) {
    name = name.trim();
    if (name && groups().indexOf(name) < 0) { groups().push(name); save(KEY, store); }
    return name;
  }
  function delGroup(name) {
    store.__groups = groups().filter(function (g) { return g !== name; });
    Object.keys(store).forEach(function (id) {
      if (id !== "__groups" && store[id].groups) setSt(id, { groups: store[id].groups.filter(function (g) { return g !== name; }) });
    });
    if (f.group === name) f.group = "";
    save(KEY, store); saveUi();
  }
  function toggleMember(id, name) {
    var g = (st(id).groups || []).slice(), k = g.indexOf(name);
    if (k >= 0) g.splice(k, 1); else g.push(name);
    setSt(id, { groups: g });
  }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function plain(html) { var d = document.createElement("div"); d.innerHTML = html; return d.textContent || ""; }
  var TEXT = {};
  function text(u) { return TEXT[u.id] || (TEXT[u.id] = (u.title + " " + plain(u.task)).toLowerCase()); }
  function rnd(seed) { return function () { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; }

  function compute() {
    var q = f.q.trim().toLowerCase();
    list = DATA.filter(function (u) {
      if (f.types.indexOf(u.type) < 0 || f.sources.indexOf(u.source) < 0 || f.levels.indexOf(u.level) < 0) return false;
      var s = st(u.id);
      if (f.status === "todo" && s.done) return false;
      if (f.status === "done" && !s.done) return false;
      if (f.status === "note" && !s.note) return false;
      if (f.group === "__none" && s.groups && s.groups.length) return false;
      if (f.group && f.group !== "__none" && (!s.groups || s.groups.indexOf(f.group) < 0)) return false;
      return !q || text(u).indexOf(q) >= 0;
    });
    if (f.sort === "level") {
      list.sort(function (a, b) { return LORD[a.level] - LORD[b.level] || a.type - b.type || order[a.id] - order[b.id]; });
    } else if (f.sort === "random") {
      var r = rnd(f.seed);
      for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)); var x = list[i]; list[i] = list[j]; list[j] = x; }
    }
  }

  function tmath(t) {
    return esc(t).replace(/\\\(([\s\S]*?)\\\)/g, function (m) { return '<span class="arithmatex">' + m + "</span>"; });
  }

  function typeset(el) {
    if (window.MathJax && MathJax.startup && MathJax.startup.promise) {
      MathJax.startup.promise.then(function () { return MathJax.typesetPromise([el]); }).catch(function () {});
    }
  }

  function lvl(l) { return '<span class="quiz-lvl quiz-lvl-' + (l || "x") + '" title="obtížnost: ' + LNAME[l] + '">' + esc(LNAME[l]) + "</span>"; }

  function progress() {
    var h = '<div class="quiz-progress">';
    Object.keys(TYPES).forEach(function (t) {
      var all = DATA.filter(function (u) { return u.type == t; });
      var done = all.filter(function (u) { return st(u.id).done; }).length;
      var pct = all.length ? Math.round(100 * done / all.length) : 0;
      var per = LEVELS.map(function (l) {
        var a = all.filter(function (u) { return u.level === l; });
        return '<span class="quiz-lvl-mini quiz-lvl-' + l + '">' + l + " " + a.filter(function (u) { return st(u.id).done; }).length + "/" + a.length + "</span>";
      }).join(" ");
      h += '<button class="quiz-prog' + (f.types.length === 1 && f.types[0] == t ? " is-on" : "") + '" data-only="' + t + '">' +
        '<span class="quiz-prog-name">' + t + " · " + esc(TYPES[t]) + '</span><span class="quiz-prog-num">hotovo ' + done + " / " + all.length +
        '</span><span class="quiz-bar"><span style="width:' + pct + '%"></span></span><span class="quiz-prog-lv">' + per + "</span></button>";
    });
    return h + "</div>";
  }

  function chips(name, values, on, label) {
    return '<div class="quiz-chips" data-group="' + name + '">' + values.map(function (v) {
      return '<button class="quiz-chip' + (on.indexOf(v) >= 0 ? " is-on" : "") + '" data-val="' + esc(v) + '">' + label(v) + "</button>";
    }).join("") + "</div>";
  }
  function seg(name, opts, val) {
    return '<div class="quiz-seg" data-seg="' + name + '">' + opts.map(function (o) {
      return '<button class="quiz-seg-b' + (val === o[0] ? " is-on" : "") + '" data-val="' + o[0] + '">' + o[1] + "</button>";
    }).join("") + "</div>";
  }

  function groupBar() {
    var h = '<div class="quiz-groups"><span class="quiz-lab">Moje skupiny:</span>';
    h += '<button class="quiz-gchip' + (f.group === "" ? " is-on" : "") + '" data-g="">všechny úlohy</button>';
    groups().forEach(function (g) {
      var n = DATA.filter(function (u) { var s = st(u.id); return s.groups && s.groups.indexOf(g) >= 0; }).length;
      h += '<span class="quiz-gwrap"><button class="quiz-gchip' + (f.group === g ? " is-on" : "") + '" data-g="' + esc(g) + '">' + esc(g) +
        ' <small>' + n + '</small></button><button class="quiz-gdel" data-del="' + esc(g) + '" title="smazat skupinu">' +
        (armed === g ? "smazat?" : "×") + "</button></span>";
    });
    if (groups().length) h += '<button class="quiz-gchip' + (f.group === "__none" ? " is-on" : "") + '" data-g="__none">bez skupiny</button>';
    h += '<input class="quiz-newgroup" type="text" placeholder="+ nová skupina (Enter)"></div>';
    return h;
  }

  function renderList() {
    compute();
    var h = progress();
    h += '<div class="quiz-filters">' +
      '<div class="quiz-frow"><span class="quiz-lab">Typ:</span>' + chips("types", [1, 2, 3, 4], f.types, function (t) { return t + " " + esc(TYPES[t]); }) + "</div>" +
      '<div class="quiz-frow"><span class="quiz-lab">Obtížnost:</span>' + chips("levels", ["L", "S", "T"], f.levels, function (l) { return LNAME[l]; }) +
      '<span class="quiz-hint">střední = úroveň ukázkového testu</span></div>' +
      '<div class="quiz-frow"><span class="quiz-lab">Zdroj:</span>' + chips("sources", SOURCES, f.sources, esc) + "</div>" +
      '<div class="quiz-frow"><span class="quiz-lab">Stav:</span>' +
      seg("status", [["all", "vše"], ["todo", "nesplněné"], ["done", "splněné"], ["note", "s poznámkou"]], f.status) + "</div>" +
      '<div class="quiz-frow"><span class="quiz-lab">Řadit:</span>' +
      seg("sort", [["default", "podle zdroje"], ["level", "od nejlehčí"], ["random", "náhodně"]], f.sort) + "</div>" +
      groupBar() +
      '<div class="quiz-frow"><input class="quiz-search" type="search" placeholder="Hledat v zadání…" value="' + esc(f.q) + '"></div>' +
      "</div>";
    h += '<div class="quiz-actions"><button class="md-button md-button--primary quiz-start"' + (list.length ? "" : " disabled") +
      ">Začít (" + list.length + ")</button>" +
      '<button class="md-button quiz-start-todo">Náhodná nesplněná</button></div>';
    var last = null;
    h += '<ol class="quiz-list">';
    list.forEach(function (u, i) {
      if (f.sort === "level" && u.level !== last) {
        last = u.level;
        var n = list.filter(function (x) { return x.level === last; });
        h += '<li class="quiz-head">' + lvl(last) + " " + n.filter(function (x) { return st(x.id).done; }).length + " / " + n.length + " splněno</li>";
      }
      var s = st(u.id);
      h += '<li class="quiz-item' + (s.done ? " is-done" : "") + '" data-i="' + i + '">' +
        '<span class="quiz-tick">' + (s.done ? "✓" : "") + "</span>" +
        '<span class="quiz-item-title">' + tmath(u.title) + (u.snippet ? "<small>" + esc(u.snippet) + "</small>" : "") + "</span>" +
        (s.groups && s.groups.length ? '<span class="quiz-ingroups">' + s.groups.map(esc).join(", ") + "</span>" : "") +
        lvl(u.level) +
        '<span class="quiz-badge quiz-t' + u.type + '">' + u.type + "</span>" +
        '<span class="quiz-src">' + esc(u.source) + "</span>" +
        (s.note ? '<span class="quiz-has-note" title="' + esc(s.note) + '">✎</span>' : "") + "</li>";
    });
    h += "</ol>";
    h += '<div class="quiz-backup">Pokrok, poznámky a skupiny se ukládají jen v tomto prohlížeči. ' +
      '<button class="md-button quiz-export">Stáhnout zálohu</button> <label class="md-button quiz-import">Nahrát zálohu' +
      '<input type="file" accept="application/json" hidden></label></div>';
    app.innerHTML = h;
    typeset(app);
  }

  function open(i) {
    if (!list.length) return;
    cur = (i + list.length) % list.length;
    var id = list[cur].id;
    if (location.hash !== "#u/" + id) history.replaceState(null, "", "#u/" + id);
    renderTask();
  }

  function taskGroups(u) {
    var mine = st(u.id).groups || [];
    return '<div class="quiz-tgroups"><span class="quiz-lab">Skupiny:</span>' + groups().map(function (g) {
      return '<button class="quiz-gchip' + (mine.indexOf(g) >= 0 ? " is-on" : "") + '" data-tg="' + esc(g) + '">' + esc(g) + "</button>";
    }).join("") + '<input class="quiz-newgroup quiz-newgroup--task" type="text" placeholder="+ nová skupina (Enter)"></div>';
  }

  function renderTask() {
    var u = list[cur], s = st(u.id);
    app.innerHTML =
      '<div class="quiz-nav">' +
      '<button class="md-button quiz-back">← Seznam</button>' +
      '<button class="md-button quiz-prev">‹ Předchozí</button>' +
      '<span class="quiz-pos">' + (cur + 1) + " / " + list.length + "</span>" +
      '<button class="md-button quiz-next">Další ›</button></div>' +
      '<h2 class="quiz-title">' + tmath(u.title) + "</h2>" +
      '<p class="quiz-meta"><span class="quiz-badge quiz-t' + u.type + '">' + u.type + "</span> " + esc(TYPES[u.type]) + " · " +
      lvl(u.level) + " · " + esc(u.source) + ' · <a href="' + u.url + '">otevřít ve skriptech</a></p>' +
      '<div class="quiz-task">' + u.task + "</div>" +
      (u.solution ? '<div class="quiz-sol">' + u.solution + "</div>" : '<p><a href="' + u.url + '">Řešení je ve skriptech.</a></p>') +
      '<div class="quiz-mine">' +
      '<button class="md-button quiz-done' + (s.done ? " md-button--primary" : "") + '">' + (s.done ? "✓ Splněno" : "Označit jako splněné") + "</button>" +
      '<div class="quiz-tg-holder">' + taskGroups(u) + "</div>" +
      '<textarea class="quiz-note" rows="4" placeholder="Poznámka k úloze (ukládá se sama)…">' + esc(s.note || "") + "</textarea>" +
      '<span class="quiz-saved"></span></div>' +
      '<div class="quiz-nav quiz-nav--bottom"><button class="md-button quiz-prev">‹ Předchozí</button>' +
      '<button class="md-button md-button--primary quiz-next">Další ›</button></div>' +
      '<p class="quiz-keys">Klávesy: ← → předchozí / další, H splněno, R řešení.</p>';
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
    b.textContent = d ? "✓ Splněno" : "Označit jako splněné";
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
      if (g === "levels") { var kk = arr.indexOf(""); if (arr.length === 3 && kk < 0) arr.push(""); else if (arr.length < 4 && kk >= 0) arr.splice(kk, 1); }
      saveUi(); renderList(); return;
    }
    var sb = t.closest(".quiz-seg-b");
    if (sb) {
      var name = sb.parentNode.getAttribute("data-seg"); f[name] = sb.getAttribute("data-val");
      if (name === "sort" && f.sort === "random") f.seed = Math.floor(Math.random() * 1e9) + 1;
      saveUi(); renderList(); return;
    }
    var del = t.closest(".quiz-gdel");
    if (del) {
      var dn = del.getAttribute("data-del");
      if (armed === dn) { armed = null; delGroup(dn); } else armed = dn;
      renderList(); return;
    }
    var gc = t.closest(".quiz-gchip[data-g]");
    if (gc) { f.group = gc.getAttribute("data-g"); armed = null; saveUi(); renderList(); return; }
    var tg = t.closest(".quiz-gchip[data-tg]");
    if (tg) { toggleMember(list[cur].id, tg.getAttribute("data-tg")); app.querySelector(".quiz-tg-holder").innerHTML = taskGroups(list[cur]); return; }
    var it = t.closest(".quiz-item");
    if (it) { open(parseInt(it.getAttribute("data-i"), 10)); return; }
    if (t.closest(".quiz-start")) { open(0); return; }
    if (t.closest(".quiz-start-todo")) {
      compute();
      var todo = list.filter(function (u) { return !st(u.id).done; });
      if (!todo.length) return;
      open(list.indexOf(todo[Math.floor(Math.random() * todo.length)])); return;
    }
    if (t.closest(".quiz-back")) { history.replaceState(null, "", location.pathname); cur = -1; renderList(); return; }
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

  app.addEventListener("keydown", function (e) {
    var t = e.target;
    if (e.key !== "Enter" || !t.classList.contains("quiz-newgroup")) return;
    var name = addGroup(t.value);
    if (!name) return;
    if (cur >= 0) {
      if ((st(list[cur].id).groups || []).indexOf(name) < 0) toggleMember(list[cur].id, name);
      app.querySelector(".quiz-tg-holder").innerHTML = taskGroups(list[cur]);
      app.querySelector(".quiz-newgroup--task").focus();
    } else { renderList(); app.querySelector(".quiz-newgroup").focus(); }
  });

  app.addEventListener("change", function (e) {
    var t = e.target;
    if (t.type === "file" && t.files[0]) {
      var r = new FileReader();
      r.onload = function () {
        try {
          var d = JSON.parse(r.result);
          (d.__groups || []).forEach(addGroup);
          Object.keys(d).forEach(function (id) {
            if (id === "__groups") return;
            if (!store[id] || (d[id].t || 0) > (store[id].t || 0)) store[id] = d[id];
            (store[id].groups || []).forEach(addGroup);
          });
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
