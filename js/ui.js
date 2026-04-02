(function () {
  "use strict";

  var S = window.BuildfinityState;
  var G = window.BuildfinityGame;
  var Save = window.BuildfinitySave;
  var E = window.BuildfinityEvents;

  var BUILD_ORDER = ["hut", "farm", "lumber", "quarry", "granary"];
  var RADIAL_LEAVE_MS = 400;

  var state = null;
  var tickTimer = null;
  var timeMode = "normal";
  var MS_PER_DAY_NORMAL = 60000;
  var MS_PER_DAY_FAST = 10000;
  var MS_PER_DAY_ULTRA = 2000;
  var lastToast = "";
  var prevRes = null;
  var openModalId = null;
  var animatePlotKey = null;
  var radialTarget = null;
  var gameOver = false;
  var pausedForHelp = false;

  function $(id) {
    return document.getElementById(id);
  }

  function formatCost(c) {
    var parts = [];
    if (c.food) parts.push(c.food + " 🌾");
    if (c.wood) parts.push(c.wood + " 🪵");
    if (c.stone) parts.push(c.stone + " 🪨");
    if (c.coins) parts.push(c.coins + " 🪙");
    return parts.length ? parts.join(" · ") : "Free";
  }

  function formatCostChipsHTML(c) {
    if (!c) return '<span class="cost-chip cost-chip--free">Free</span>';
    var parts = [];
    if (c.food)
      parts.push(
        '<span class="cost-chip" title="Food"><span class="cost-chip__i" aria-hidden="true">🌾</span>' +
          c.food +
          "</span>"
      );
    if (c.wood)
      parts.push(
        '<span class="cost-chip" title="Wood"><span class="cost-chip__i" aria-hidden="true">🪵</span>' +
          c.wood +
          "</span>"
      );
    if (c.stone)
      parts.push(
        '<span class="cost-chip" title="Stone"><span class="cost-chip__i" aria-hidden="true">🪨</span>' +
          c.stone +
          "</span>"
      );
    if (c.coins)
      parts.push(
        '<span class="cost-chip" title="Coins"><span class="cost-chip__i" aria-hidden="true">🪙</span>' +
          c.coins +
          "</span>"
      );
    if (parts.length === 0) return '<span class="cost-chip cost-chip--free">Free</span>';
    return parts.join("");
  }

  function renderHelpBuildingsTable() {
    var tbody = $("help-buildings-body");
    if (!tbody) return;
    tbody.innerHTML = "";
    var i;
    for (i = 0; i < BUILD_ORDER.length; i++) {
      var id = BUILD_ORDER[i];
      var def = S.BUILDINGS[id];
      if (!def) continue;
      var cost = S.buildCost(id);
      var tr = document.createElement("tr");
      tr.innerHTML =
        '<td class="help-building"><span aria-hidden="true">' +
        def.icon +
        "</span> " +
        def.name +
        "</td>" +
        '<td class="help-cost">' +
        formatCost(cost) +
        "</td>" +
        "<td>" +
        S.getBuildingHelpEffect(id) +
        "</td>";
      tbody.appendChild(tr);
    }
  }

  function showScreen(which) {
    var menu = $("screen-menu");
    var game = $("screen-game");
    if (which === "menu") {
      gameOver = false;
      pausedForHelp = false;
      closeRadialThen(null);
      menu.classList.add("is-active");
      game.classList.remove("is-active");
      menu.setAttribute("aria-hidden", "false");
      game.setAttribute("aria-hidden", "true");
      stopTick();
    } else {
      menu.classList.remove("is-active");
      game.classList.add("is-active");
      menu.setAttribute("aria-hidden", "true");
      game.setAttribute("aria-hidden", "false");
      startTick();
    }
  }

  function openModal(id) {
    var backdrop = $("modal-backdrop");
    var modal = $(id);
    if (!modal) return;
    openModalId = id;
    backdrop.hidden = false;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    if (id === "modal-help") {
      var gameEl = $("screen-game");
      if (gameEl && gameEl.classList.contains("is-active") && !gameOver) {
        pausedForHelp = true;
        stopTick();
      }
    }
    var focusEl = modal.querySelector("textarea, input, button");
    if (focusEl) focusEl.focus();
  }

  function closeModal() {
    var backdrop = $("modal-backdrop");
    var closingId = openModalId;
    var resumeAfterHelp = pausedForHelp && closingId === "modal-help";
    if (openModalId) {
      var m = $(openModalId);
      if (m) m.hidden = true;
    }
    openModalId = null;
    backdrop.hidden = true;
    document.body.style.overflow = "";
    var err = $("load-error");
    if (err) {
      err.hidden = true;
      err.textContent = "";
    }
    if (resumeAfterHelp) {
      pausedForHelp = false;
      var gameEl = $("screen-game");
      if (gameEl && gameEl.classList.contains("is-active") && !gameOver) {
        startTick();
      }
    }
  }

  function setToast(msg, isError) {
    lastToast = msg || "";
    var t = $("game-toast");
    if (!t) return;
    t.textContent = lastToast;
    t.classList.toggle("is-error", !!isError);
  }

  function bumpResourceById(elId) {
    var el = $(elId);
    if (!el) return;
    el.classList.remove("is-bump");
    void el.offsetWidth;
    el.classList.add("is-bump");
    el.addEventListener(
      "animationend",
      function onEnd() {
        el.classList.remove("is-bump");
        el.removeEventListener("animationend", onEnd);
      },
      { once: true }
    );
  }

  function renderResources() {
    if (!state) return;
    var r = state.resources;
    $("res-food").textContent = String(Math.floor(r.food));
    $("res-wood").textContent = String(Math.floor(r.wood));
    $("res-stone").textContent = String(Math.floor(r.stone));
    $("res-coins").textContent = String(Math.floor(r.coins != null ? r.coins : 0));
    $("res-pop").textContent = String(Math.floor(r.population));
    $("res-cap").textContent = String(S.getTotalCapacity(state));
    $("game-tick").textContent = "Day " + state.tick;

    if (prevRes) {
      if (prevRes.food !== r.food) bumpResourceById("res-food");
      if (prevRes.wood !== r.wood) bumpResourceById("res-wood");
      if (prevRes.stone !== r.stone) bumpResourceById("res-stone");
      if (prevRes.coins !== (r.coins != null ? r.coins : 0)) bumpResourceById("res-coins");
      if (prevRes.population !== r.population) bumpResourceById("res-pop");
    }
    prevRes = {
      food: r.food,
      wood: r.wood,
      stone: r.stone,
      coins: r.coins != null ? r.coins : 0,
      population: r.population,
    };
    renderProductionRow();
  }

  function formatSigned(n) {
    if (n > 0) return "+" + n;
    return String(n);
  }

  function setProdArrowAndValue(arrowId, valId, n) {
    var arrow = $(arrowId);
    var val = $(valId);
    if (!arrow || !val) return;
    val.textContent = formatSigned(n);
    arrow.classList.remove("prod-stat__arrow--up", "prod-stat__arrow--down", "prod-stat__arrow--flat");
    if (n > 0) {
      arrow.textContent = "▲";
      arrow.classList.add("prod-stat__arrow--up");
    } else if (n < 0) {
      arrow.textContent = "▼";
      arrow.classList.add("prod-stat__arrow--down");
    } else {
      arrow.textContent = "—";
      arrow.classList.add("prod-stat__arrow--flat");
    }
  }

  function renderProductionRow() {
    if (!state || gameOver) {
      setProdArrowAndValue("prod-food-arrow", "prod-food-val", 0);
      setProdArrowAndValue("prod-wood-arrow", "prod-wood-val", 0);
      setProdArrowAndValue("prod-stone-arrow", "prod-stone-val", 0);
      setProdArrowAndValue("prod-coins-arrow", "prod-coins-val", 0);
      setProdArrowAndValue("prod-pop-arrow", "prod-pop-val", 0);
      return;
    }
    var p = G.previewTickEconomy(state);
    setProdArrowAndValue("prod-food-arrow", "prod-food-val", p.netFood);
    setProdArrowAndValue("prod-wood-arrow", "prod-wood-val", p.netWood);
    setProdArrowAndValue("prod-stone-arrow", "prod-stone-val", p.netStone);
    setProdArrowAndValue("prod-coins-arrow", "prod-coins-val", p.netCoins);
    setProdArrowAndValue("prod-pop-arrow", "prod-pop-val", p.netPop);
  }

  function renderEventsPanel() {
    var list = $("events-list");
    var hint = $("events-panel-hint");
    if (!list || !state) return;
    E.syncEventsForCurrentDay(state);
    if (hint) {
      if (state.tick < E.EVENT_FIRST_DAY) {
        hint.textContent =
          "Events start on day " +
          E.EVENT_FIRST_DAY +
          ". The list refreshes every " +
          E.EVENT_PERIOD_LENGTH +
          " in-game days.";
      } else {
        hint.textContent = "Hover a card on desktop, or tap on mobile, to see how it affects your village.";
      }
    }
    list.innerHTML = "";
    var ids = state.eventsPhase && state.eventsPhase.ids ? state.eventsPhase.ids : [];
    if (ids.length === 0) {
      var empty = document.createElement("p");
      empty.className = "events-panel__empty";
      empty.textContent =
        state.tick < E.EVENT_FIRST_DAY
          ? "No events yet — they begin after day " + (E.EVENT_FIRST_DAY - 1) + "."
          : "No events this period.";
      list.appendChild(empty);
      return;
    }
    var i;
    for (i = 0; i < ids.length; i++) {
      var def = E.EVENT_DEFS[ids[i]];
      if (!def) continue;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "event-card" + (def.polarity > 0 ? " event-card--pos" : " event-card--neg");
      btn.dataset.eventId = def.id;
      btn.innerHTML =
        '<span class="event-card__head">' +
        '<span class="event-card__name">' +
        def.name +
        "</span>" +
        '<span class="event-card__badge">' +
        (def.polarity > 0 ? "Good" : "Bad") +
        "</span></span>" +
        '<p class="event-card__detail">' +
        def.description +
        "</p>";
      btn.addEventListener("click", onEventCardClick);
      list.appendChild(btn);
    }
  }

  function onEventCardClick(ev) {
    var card = ev.currentTarget;
    var list = $("events-list");
    if (!list) return;
    list.querySelectorAll(".event-card.is-open").forEach(function (c) {
      if (c !== card) c.classList.remove("is-open");
    });
    card.classList.toggle("is-open");
  }

  function isRadialOpen() {
    var ov = $("radial-overlay");
    return ov && !ov.hidden;
  }

  function clampToViewport(cx, cy) {
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var margin = Math.min(132, Math.max(64, Math.floor(vw * 0.2)));
    return {
      x: Math.max(margin, Math.min(vw - margin, cx)),
      y: Math.max(margin, Math.min(vh - margin, cy)),
    };
  }

  function positionRadialAnchor(rect) {
    var anchor = $("radial-anchor");
    if (!anchor || !rect) return;
    var cx = rect.left + rect.width / 2;
    var cy = rect.top + rect.height / 2;
    var p = clampToViewport(cx, cy);
    anchor.style.left = p.x + "px";
    anchor.style.top = p.y + "px";
  }

  function populateRadialEmpty(ring) {
    if (!state) return;
    var n = BUILD_ORDER.length;
    var idx;
    for (idx = 0; idx < BUILD_ORDER.length; idx++) {
      var id = BUILD_ORDER[idx];
      var def = S.BUILDINGS[id];
      if (!def) continue;
      var cost = S.buildCost(id);
      var affordable = S.canAfford(state, cost);
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "radial-item";
      btn.setAttribute("role", "menuitem");
      btn.style.setProperty("--count", String(n));
      btn.style.setProperty("--idx", String(idx));
      btn.dataset.buildId = id;
      if (!affordable) btn.disabled = true;
      btn.title = def.name + " — " + formatCost(cost);
      btn.innerHTML =
        '<span class="radial-item__main">' +
        '<span class="radial-item__icon" aria-hidden="true">' +
        def.icon +
        "</span>" +
        '<span class="radial-item__label">' +
        def.name +
        "</span></span>" +
        '<span class="radial-item__costs">' +
        formatCostChipsHTML(cost) +
        "</span>";
      btn.addEventListener("click", onRadialPick);
      ring.appendChild(btn);
    }
  }

  function populateRadialUpgrade(ring, cell) {
    if (!state || !cell) return;
    var def = S.getBuildingDef(cell.type);
    if (!def) return;
    var nextLevel = cell.level + 1;
    var ucost = S.upgradeCost(cell.type, nextLevel);
    var affordable = ucost && S.canAfford(state, ucost);
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "radial-item radial-item--upgrade";
    btn.setAttribute("role", "menuitem");
    btn.style.setProperty("--count", "1");
    btn.style.setProperty("--idx", "0");
    btn.style.setProperty("--orbit", "92px");
    btn.dataset.buildId = cell.type;
    if (!affordable) btn.disabled = true;
    btn.title = "Upgrade to level " + nextLevel + " — " + formatCost(ucost);
    btn.innerHTML =
      '<span class="radial-item__main">' +
      '<span class="radial-item__icon" aria-hidden="true">' +
      def.icon +
      "</span>" +
      '<span class="radial-item__label">Up Lv' +
      nextLevel +
      "</span></span>" +
      '<span class="radial-item__costs">' +
      formatCostChipsHTML(ucost) +
      "</span>";
    btn.addEventListener("click", onRadialPick);
    ring.appendChild(btn);
  }

  function openRadial(config) {
    if (gameOver) return;
    var ov = $("radial-overlay");
    var ring = $("radial-ring");
    if (!ov || !ring || !state) return;
    radialTarget = config;
    ov.classList.remove("radial-overlay--leave");
    positionRadialAnchor(config.anchorRect);
    ring.innerHTML = "";
    if (config.mode === "empty") {
      populateRadialEmpty(ring);
    } else if (config.mode === "upgrade" && config.cell) {
      populateRadialUpgrade(ring, config.cell);
    }
    ov.hidden = false;
    ov.setAttribute("aria-hidden", "false");
  }

  function closeRadialThen(done) {
    var ov = $("radial-overlay");
    var ring = $("radial-ring");
    if (!ov || ov.hidden) {
      radialTarget = null;
      if (done) done();
      return;
    }
    ov.classList.add("radial-overlay--leave");
    window.setTimeout(function () {
      ov.hidden = true;
      ov.setAttribute("aria-hidden", "true");
      ov.classList.remove("radial-overlay--leave");
      if (ring) ring.innerHTML = "";
      radialTarget = null;
      if (done) done();
    }, RADIAL_LEAVE_MS);
  }

  function onRadialPick(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    var target = ev.currentTarget;
    if (target.disabled) {
      setToast("Not enough resources.", true);
      return;
    }
    var buildId = target.dataset.buildId;
    if (!radialTarget || !state || !buildId) return;
    var row = radialTarget.row;
    var col = radialTarget.col;
    var key = S.plotKey(row, col);
    closeRadialThen(function () {
      if (gameOver) return;
      var result = G.tryPlaceOrUpgrade(state, row, col, buildId);
      if (result.ok) {
        animatePlotKey = key;
        setToast(result.message, false);
        renderResources();
        renderGrid();
        renderEventsPanel();
        renderProductionRow();
      } else {
        setToast(result.message, true);
      }
    });
  }

  function renderGrid() {
    var grid = $("village-grid");
    if (!grid || !state) return;
    grid.innerHTML = "";
    var r;
    var c;
    for (r = 0; r < S.GRID_SIZE; r++) {
      for (c = 0; c < S.GRID_SIZE; c++) {
        var key = S.plotKey(r, c);
        var cell = state.plots[key];
        var btn = document.createElement("button");
        btn.type = "button";
        btn.setAttribute("role", "gridcell");
        btn.dataset.row = String(r);
        btn.dataset.col = String(c);
        btn.dataset.plotKey = key;

        if (cell) {
          var def = S.getBuildingDef(cell.type);
          btn.className = "plot plot--built";
          btn.disabled = true;
          btn.innerHTML =
            '<span class="plot__icon" aria-hidden="true">' +
            (def ? def.icon : "?") +
            "</span>" +
            '<span class="plot__name">' +
            (def ? def.name : cell.type) +
            "</span>" +
            '<span class="plot__level">Lv ' +
            cell.level +
            "</span>";
        } else {
          btn.className = "plot plot--empty";
          btn.addEventListener("click", onEmptyPlotClick);
        }
        grid.appendChild(btn);
      }
    }
    attachPlotHandlers();
    if (animatePlotKey) {
      var animEl = grid.querySelector('[data-plot-key="' + animatePlotKey + '"]');
      if (animEl) {
        animEl.classList.add("plot--new");
        animEl.addEventListener(
          "animationend",
          function onAnim() {
            animEl.classList.remove("plot--new");
            animEl.removeEventListener("animationend", onAnim);
          },
          { once: true }
        );
      }
      animatePlotKey = null;
    }
  }

  function onEmptyPlotClick(ev) {
    if (gameOver) return;
    ev.stopPropagation();
    var btn = ev.currentTarget;
    var row = parseInt(btn.dataset.row, 10);
    var col = parseInt(btn.dataset.col, 10);
    if (!state) return;
    var key = S.plotKey(row, col);
    if (state.plots[key]) return;
    openRadial({
      mode: "empty",
      row: row,
      col: col,
      anchorRect: btn.getBoundingClientRect(),
    });
  }

  function attachPlotHandlers() {
    var grid = $("village-grid");
    if (!grid) return;
    grid.querySelectorAll(".plot--built").forEach(function (btn) {
      btn.disabled = false;
      btn.addEventListener("click", onBuiltPlotClick);
    });
  }

  function onBuiltPlotClick(ev) {
    if (gameOver) return;
    ev.stopPropagation();
    var btn = ev.currentTarget;
    var row = parseInt(btn.dataset.row, 10);
    var col = parseInt(btn.dataset.col, 10);
    if (!state) return;
    var key = S.plotKey(row, col);
    var cell = state.plots[key];
    if (!cell) return;
    openRadial({
      mode: "upgrade",
      row: row,
      col: col,
      cell: { type: cell.type, level: cell.level },
      anchorRect: btn.getBoundingClientRect(),
    });
  }

  function onTick() {
    if (!state || gameOver) return;
    var info = G.advanceTick(state);
    if (info.gameOver) {
      gameOver = true;
      stopTick();
      timeMode = "paused";
      syncTimeControlButtons();
      setToast("");
      renderResources();
      renderEventsPanel();
      renderProductionRow();
      openModal("modal-game-over");
      return;
    }
    if (info.grewPop) {
      setToast("New settlers arrived.");
    }
    renderResources();
    renderEventsPanel();
    renderProductionRow();
  }

  function msForTimeMode(mode) {
    if (mode === "paused") return 0;
    if (mode === "ultra") return MS_PER_DAY_ULTRA;
    if (mode === "fast") return MS_PER_DAY_FAST;
    return MS_PER_DAY_NORMAL;
  }

  function syncTimeControlButtons() {
    var pauseBtn = $("time-pause");
    var normalBtn = $("time-normal");
    var fastBtn = $("time-fast");
    var ultraBtn = $("time-ultra");
    if (!pauseBtn || !normalBtn || !fastBtn || !ultraBtn) return;
    pauseBtn.classList.toggle("is-time-active", timeMode === "paused");
    normalBtn.classList.toggle("is-time-active", timeMode === "normal");
    fastBtn.classList.toggle("is-time-active", timeMode === "fast");
    ultraBtn.classList.toggle("is-time-active", timeMode === "ultra");
    pauseBtn.setAttribute("aria-pressed", timeMode === "paused" ? "true" : "false");
    normalBtn.setAttribute("aria-pressed", timeMode === "normal" ? "true" : "false");
    fastBtn.setAttribute("aria-pressed", timeMode === "fast" ? "true" : "false");
    ultraBtn.setAttribute("aria-pressed", timeMode === "ultra" ? "true" : "false");
  }

  function setTimeMode(mode) {
    if (mode !== "paused" && mode !== "normal" && mode !== "fast" && mode !== "ultra") return;
    timeMode = mode;
    syncTimeControlButtons();
    var gameEl = $("screen-game");
    if (gameEl && gameEl.classList.contains("is-active")) {
      startTick();
    }
  }

  function startTick() {
    stopTick();
    var ms = msForTimeMode(timeMode);
    if (ms > 0) {
      tickTimer = window.setInterval(onTick, ms);
    }
  }

  function stopTick() {
    if (tickTimer != null) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function beginNewGame() {
    gameOver = false;
    pausedForHelp = false;
    state = S.createNewGameState();
    prevRes = null;
    timeMode = "normal";
    syncTimeControlButtons();
    setToast("Tap an empty plot — a ring menu will appear to choose what to build.");
    showScreen("game");
    renderResources();
    renderGrid();
    renderEventsPanel();
    renderProductionRow();
  }

  function beginLoadedGame(loaded) {
    gameOver = false;
    pausedForHelp = false;
    state = loaded;
    if (!state.eventsPhase) {
      state.eventsPhase = { period: -999, ids: [] };
    }
    prevRes = null;
    timeMode = "normal";
    syncTimeControlButtons();
    setToast("Village loaded.");
    showScreen("game");
    renderResources();
    renderGrid();
    renderEventsPanel();
    renderProductionRow();
  }

  function init() {
    syncTimeControlButtons();
    $("time-pause").addEventListener("click", function () {
      setTimeMode("paused");
    });
    $("time-normal").addEventListener("click", function () {
      setTimeMode("normal");
    });
    $("time-fast").addEventListener("click", function () {
      setTimeMode("fast");
    });
    $("time-ultra").addEventListener("click", function () {
      setTimeMode("ultra");
    });

    renderHelpBuildingsTable();
    $("btn-help").addEventListener("click", function () {
      renderHelpBuildingsTable();
      openModal("modal-help");
    });

    $("radial-backdrop").addEventListener("click", function () {
      closeRadialThen(null);
    });
    $("radial-close").addEventListener("click", function () {
      closeRadialThen(null);
    });

    $("btn-new-game").addEventListener("click", function () {
      beginNewGame();
    });

    $("btn-open-load").addEventListener("click", function () {
      $("load-paste").value = "";
      openModal("modal-load");
    });

    $("btn-open-about").addEventListener("click", function () {
      openModal("modal-about");
    });

    $("btn-load-confirm").addEventListener("click", function () {
      var raw = $("load-paste").value;
      var errEl = $("load-error");
      try {
        var next = Save.decodeToState(raw);
        errEl.hidden = true;
        closeModal();
        beginLoadedGame(next);
      } catch (e) {
        errEl.textContent = e.message || "Could not load.";
        errEl.hidden = false;
      }
    });

    $("btn-save").addEventListener("click", function () {
      if (!state || gameOver) return;
      try {
        $("save-output").value = Save.encodeState(state);
        openModal("modal-save");
      } catch (e) {
        setToast(e.message || "Save failed.", true);
      }
    });

    $("btn-copy-save").addEventListener("click", function () {
      var ta = $("save-output");
      var text = ta.value;
      function fallbackCopy() {
        ta.select();
        document.execCommand("copy");
        setToast("Save string selected — copy with ⌘C / Ctrl+C.");
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(
          function () {
            setToast("Copied to clipboard.");
          },
          function () {
            fallbackCopy();
          }
        );
      } else {
        fallbackCopy();
      }
    });

    $("btn-to-menu").addEventListener("click", function () {
      openModal("modal-menu-confirm");
    });

    $("btn-menu-confirm").addEventListener("click", function () {
      closeModal();
      showScreen("menu");
    });

    $("btn-game-over-new").addEventListener("click", function () {
      closeModal();
      beginNewGame();
    });

    $("btn-game-over-menu").addEventListener("click", function () {
      closeModal();
      showScreen("menu");
    });

    document.querySelectorAll("[data-close-modal]").forEach(function (b) {
      b.addEventListener("click", closeModal);
    });

    $("modal-backdrop").addEventListener("click", function () {
      if (openModalId === "modal-game-over") return;
      closeModal();
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (openModalId === "modal-game-over") return;
        if (openModalId) {
          closeModal();
        } else if (isRadialOpen()) {
          closeRadialThen(null);
        }
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
