(function (global) {
  "use strict";

  var EVENT_FIRST_DAY = 15;
  /** New event set every this many in-game days */
  var EVENT_PERIOD_LENGTH = 7;
  /** After this many periods, +1 concurrent event (e.g. periods 0–4 → 1 event, 5–9 → 2, …) */
  var EVENT_TIER_SPAN = 5;

  var POSITIVE_IDS = [
    "golden_fields",
    "forest_boon",
    "deep_veins",
    "mild_season",
    "thrifty_village",
    "boom_spirit",
    "trade_winds",
  ];

  var NEGATIVE_IDS = [
    "drought",
    "locust_swarm",
    "rockslide",
    "flooded_mills",
    "harsh_winter",
    "endless_feast",
    "corruption",
  ];

  var EVENT_DEFS = {
    golden_fields: {
      id: "golden_fields",
      polarity: 1,
      name: "Golden Fields",
      description: "Rich soil this season: +22% food production from all farms.",
      foodMult: 1.22,
    },
    forest_boon: {
      id: "forest_boon",
      polarity: 1,
      name: "Forest Boon",
      description: "Easy timber: +28% wood from lumber camps.",
      woodMult: 1.28,
    },
    deep_veins: {
      id: "deep_veins",
      polarity: 1,
      name: "Deep Veins",
      description: "New stone layers found: +28% stone from quarries.",
      stoneMult: 1.28,
    },
    mild_season: {
      id: "mild_season",
      polarity: 1,
      name: "Mild Season",
      description: "Pleasant weather helps everyone: +12% food, wood, and stone production.",
      foodMult: 1.12,
      woodMult: 1.12,
      stoneMult: 1.12,
    },
    thrifty_village: {
      id: "thrifty_village",
      polarity: 1,
      name: "Thrifty Tables",
      description: "Villagers waste less: −22% food consumed per person each day.",
      eatMult: 0.78,
    },
    boom_spirit: {
      id: "boom_spirit",
      polarity: 1,
      name: "Boom Spirit",
      description: "Hope draws newcomers faster: population can grow every 2 days instead of 3 when fed.",
      fastGrowth: true,
    },
    trade_winds: {
      id: "trade_winds",
      polarity: 1,
      name: "Trade Winds",
      description: "Merchants pass through: +14% food and +14% wood production.",
      foodMult: 1.14,
      woodMult: 1.14,
    },
    drought: {
      id: "drought",
      polarity: -1,
      name: "Drought",
      description: "Dry skies hurt crops: −30% food production.",
      foodMult: 0.7,
    },
    locust_swarm: {
      id: "locust_swarm",
      polarity: -1,
      name: "Locust Swarm",
      description: "Pests devour stores-in-waiting: −35% food production.",
      foodMult: 0.65,
    },
    rockslide: {
      id: "rockslide",
      polarity: -1,
      name: "Rockslide",
      description: "The quarry is blocked: −32% stone production.",
      stoneMult: 0.68,
    },
    flooded_mills: {
      id: "flooded_mills",
      polarity: -1,
      name: "Flooded Mills",
      description: "Waterlogged timber: −32% wood production.",
      woodMult: 0.68,
    },
    harsh_winter: {
      id: "harsh_winter",
      polarity: -1,
      name: "Harsh Winter",
      description: "Cold slows all outdoor work: −14% food, wood, and stone production.",
      foodMult: 0.86,
      woodMult: 0.86,
      stoneMult: 0.86,
    },
    endless_feast: {
      id: "endless_feast",
      polarity: -1,
      name: "Endless Feast",
      description: "Celebrations run long: +35% food consumed per person each day.",
      eatMult: 1.35,
    },
    corruption: {
      id: "corruption",
      polarity: -1,
      name: "Corruption",
      description: "Waste and graft: −10% food, wood, and stone production.",
      foodMult: 0.9,
      woodMult: 0.9,
      stoneMult: 0.9,
    },
  };

  var ALL_IDS = POSITIVE_IDS.concat(NEGATIVE_IDS);

  function eventPeriodIndexForTick(tick) {
    if (tick < EVENT_FIRST_DAY) return -1;
    return Math.floor((tick - EVENT_FIRST_DAY) / EVENT_PERIOD_LENGTH);
  }

  function eventSlotCountForPeriod(periodIndex) {
    if (periodIndex < 0) return 0;
    return 1 + Math.floor(periodIndex / EVENT_TIER_SPAN);
  }

  function rollEventIds(count) {
    var pool = ALL_IDS.slice();
    var out = [];
    var i;
    var j;
    for (i = 0; i < count && pool.length > 0; i++) {
      j = Math.floor(Math.random() * pool.length);
      out.push(pool.splice(j, 1)[0]);
    }
    return out;
  }

  function ensureEventsPhaseShape(state) {
    if (!state.eventsPhase || typeof state.eventsPhase !== "object") {
      state.eventsPhase = { period: -999, ids: [] };
    }
    if (!Array.isArray(state.eventsPhase.ids)) {
      state.eventsPhase.ids = [];
    }
  }

  /**
   * Sync rolled events to match current in-game day (state.tick).
   */
  function syncEventsForCurrentDay(state) {
    ensureEventsPhaseShape(state);
    var tick = state.tick;
    var period = eventPeriodIndexForTick(tick);
    if (period < 0) {
      state.eventsPhase.period = -1;
      state.eventsPhase.ids = [];
      return;
    }
    if (state.eventsPhase.period !== period) {
      var n = eventSlotCountForPeriod(period);
      state.eventsPhase.period = period;
      state.eventsPhase.ids = rollEventIds(n);
    }
  }

  function getActiveEventDefs(state) {
    ensureEventsPhaseShape(state);
    var out = [];
    var i;
    var id;
    for (i = 0; i < state.eventsPhase.ids.length; i++) {
      id = state.eventsPhase.ids[i];
      if (EVENT_DEFS[id]) out.push(EVENT_DEFS[id]);
    }
    return out;
  }

  function aggregateModifiers(state) {
    var defs = getActiveEventDefs(state);
    var foodMult = 1;
    var woodMult = 1;
    var stoneMult = 1;
    var eatMult = 1;
    var fastGrowth = false;
    var d;
    var i;
    for (i = 0; i < defs.length; i++) {
      d = defs[i];
      if (d.foodMult) foodMult *= d.foodMult;
      if (d.woodMult) woodMult *= d.woodMult;
      if (d.stoneMult) stoneMult *= d.stoneMult;
      if (d.eatMult) eatMult *= d.eatMult;
      if (d.fastGrowth) fastGrowth = true;
    }
    return { foodMult: foodMult, woodMult: woodMult, stoneMult: stoneMult, eatMult: eatMult, fastGrowth: fastGrowth };
  }

  function applyProductionMultipliers(baseProd, mods) {
    return {
      food: baseProd.food * mods.foodMult,
      wood: baseProd.wood * mods.woodMult,
      stone: baseProd.stone * mods.stoneMult,
    };
  }

  global.BuildfinityEvents = {
    EVENT_FIRST_DAY: EVENT_FIRST_DAY,
    EVENT_PERIOD_LENGTH: EVENT_PERIOD_LENGTH,
    EVENT_TIER_SPAN: EVENT_TIER_SPAN,
    EVENT_DEFS: EVENT_DEFS,
    ALL_IDS: ALL_IDS,
    eventPeriodIndexForTick: eventPeriodIndexForTick,
    eventSlotCountForPeriod: eventSlotCountForPeriod,
    syncEventsForCurrentDay: syncEventsForCurrentDay,
    getActiveEventDefs: getActiveEventDefs,
    aggregateModifiers: aggregateModifiers,
    applyProductionMultipliers: applyProductionMultipliers,
    ensureEventsPhaseShape: ensureEventsPhaseShape,
  };
})(typeof window !== "undefined" ? window : globalThis);
