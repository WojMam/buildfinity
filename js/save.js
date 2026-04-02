(function (global) {
  "use strict";

  var SAVE_VERSION = 1;

  function clampInt(n, min, max) {
    var x = Math.floor(Number(n));
    if (x !== x) return min;
    return Math.max(min, Math.min(max, x));
  }

  function normalizePlots(rawPlots, gridSize) {
    var plots = {};
    var r;
    var c;
    var key;
    for (r = 0; r < gridSize; r++) {
      for (c = 0; c < gridSize; c++) {
        key = r + "-" + c;
        plots[key] = null;
      }
    }
    if (!rawPlots || typeof rawPlots !== "object") return plots;

    var S = global.BuildfinityState;
    var allowed = S.BUILDINGS;

    for (key in rawPlots) {
      if (!Object.prototype.hasOwnProperty.call(rawPlots, key)) continue;
      var parts = String(key).split("-");
      if (parts.length !== 2) continue;
      var row = parseInt(parts[0], 10);
      var col = parseInt(parts[1], 10);
      if (row !== row || col !== col || row < 0 || col < 0 || row >= gridSize || col >= gridSize) {
        continue;
      }
      var cell = rawPlots[key];
      var typeId = null;
      var level = 1;
      if (cell == null) {
        plots[key] = null;
        continue;
      }
      if (typeof cell === "string") {
        typeId = cell;
      } else if (typeof cell === "object" && cell.t) {
        typeId = cell.t;
        level = clampInt(cell.lv, 1, 99);
      } else if (Array.isArray(cell) && cell.length >= 1) {
        typeId = cell[0];
        level = clampInt(cell[1], 1, 99);
      }
      if (!typeId || !allowed[typeId]) continue;
      plots[key] = { type: typeId, level: level };
    }
    return plots;
  }

  function stateToSavePayload(state) {
    var plotsOut = {};
    var key;
    var cell;
    for (key in state.plots) {
      if (!Object.prototype.hasOwnProperty.call(state.plots, key)) continue;
      cell = state.plots[key];
      if (cell) {
        plotsOut[key] = { t: cell.type, lv: cell.level };
      }
    }
    var payload = {
      v: SAVE_VERSION,
      tick: clampInt(state.tick, 1, 1e9),
      res: {
        f: clampInt(state.resources.food, 0, 1e12),
        w: clampInt(state.resources.wood, 0, 1e12),
        s: clampInt(state.resources.stone, 0, 1e12),
        g: clampInt(state.resources.coins != null ? state.resources.coins : 0, 0, 1e12),
        p: clampInt(state.resources.population, 0, 1e6),
      },
      plots: plotsOut,
    };
    if (state.eventsPhase && Array.isArray(state.eventsPhase.ids)) {
      payload.ev = {
        p: clampInt(state.eventsPhase.period, -9999, 99999),
        i: state.eventsPhase.ids.slice(),
      };
    }
    return payload;
  }

  function normalizeEventIds(raw) {
    var E = global.BuildfinityEvents;
    if (!E || !Array.isArray(raw)) return [];
    var allowed = {};
    var i;
    for (i = 0; i < E.ALL_IDS.length; i++) {
      allowed[E.ALL_IDS[i]] = true;
    }
    var out = [];
    for (i = 0; i < raw.length; i++) {
      if (typeof raw[i] === "string" && allowed[raw[i]]) out.push(raw[i]);
    }
    return out;
  }

  function payloadToState(payload) {
    var S = global.BuildfinityState;
    if (!payload || typeof payload !== "object") {
      throw new Error("Invalid save data.");
    }
    var v = payload.v;
    if (v !== SAVE_VERSION) {
      throw new Error("Unsupported save version.");
    }
    var res = payload.res || {};
    var plots = normalizePlots(payload.plots, S.GRID_SIZE);
    var ev = payload.ev;
    var eventsPhase = { period: -999, ids: [] };
    if (ev && typeof ev === "object") {
      eventsPhase.period = clampInt(ev.p, -9999, 99999);
      eventsPhase.ids = normalizeEventIds(ev.i);
    }
    var coins = res.g;
    if (coins === undefined || coins === null) {
      var St = global.BuildfinityState;
      coins = St && St.getStarterResources ? St.getStarterResources().coins : 60;
    }
    return {
      tick: clampInt(payload.tick, 1, 1e9),
      resources: {
        food: clampInt(res.f, 0, 1e12),
        wood: clampInt(res.w, 0, 1e12),
        stone: clampInt(res.s, 0, 1e12),
        coins: clampInt(coins, 0, 1e12),
        population: clampInt(res.p, 0, 1e6),
      },
      plots: plots,
      eventsPhase: eventsPhase,
    };
  }

  function encodeState(state) {
    var payload = stateToSavePayload(state);
    var json = JSON.stringify(payload);
    try {
      return btoa(unescape(encodeURIComponent(json)));
    } catch (e) {
      throw new Error("Could not encode save.");
    }
  }

  function decodeToState(str) {
    if (str == null || String(str).trim() === "") {
      throw new Error("Paste a save string first.");
    }
    var json;
    try {
      json = decodeURIComponent(escape(atob(String(str).trim())));
    } catch (e) {
      throw new Error("That save string is corrupted or incomplete.");
    }
    var payload;
    try {
      payload = JSON.parse(json);
    } catch (e2) {
      throw new Error("That save string is not valid JSON.");
    }
    return payloadToState(payload);
  }

  global.BuildfinitySave = {
    SAVE_VERSION: SAVE_VERSION,
    encodeState: encodeState,
    decodeToState: decodeToState,
    stateToSavePayload: stateToSavePayload,
    payloadToState: payloadToState,
  };
})(typeof window !== "undefined" ? window : globalThis);
