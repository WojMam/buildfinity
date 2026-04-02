(function (global) {
  "use strict";

  var GRID_SIZE = 5;
  var BASE_CAPACITY = 5;
  var HUT_CAPACITY_PER_LEVEL = 4;
  var FOOD_PER_POP = 1;
  /** Coins produced per living villager per in-game day */
  var COINS_PER_POP = 2;

  /**
   * Building definitions: costs are for first level; upgrade scales coins too.
   * consumesPerTick.food = workers' food per level each day.
   * coinUpkeepPerLevel = coins per level each day to maintain the building.
   */
  var BUILDINGS = {
    hut: {
      id: "hut",
      name: "Hut",
      icon: "🏠",
      cost: { food: 0, wood: 14, stone: 0, coins: 10 },
      capacityPerLevel: HUT_CAPACITY_PER_LEVEL,
      coinUpkeepPerLevel: 2,
    },
    farm: {
      id: "farm",
      name: "Farm",
      icon: "🌾",
      cost: { food: 6, wood: 20, stone: 0, coins: 12 },
      produces: { food: 4 },
      coinUpkeepPerLevel: 3,
    },
    lumber: {
      id: "lumber",
      name: "Lumber",
      icon: "🪓",
      cost: { food: 0, wood: 10, stone: 7, coins: 16 },
      produces: { wood: 3 },
      consumesPerTick: { food: 2 },
      coinUpkeepPerLevel: 3,
    },
    quarry: {
      id: "quarry",
      name: "Quarry",
      icon: "⛏",
      cost: { food: 8, wood: 24, stone: 0, coins: 18 },
      produces: { stone: 2 },
      consumesPerTick: { food: 2 },
      coinUpkeepPerLevel: 3,
    },
    granary: {
      id: "granary",
      name: "Granary",
      icon: "🛖",
      cost: { food: 22, wood: 38, stone: 14, coins: 32 },
      foodBonusPerLevel: 0.2,
      coinUpkeepPerLevel: 4,
    },
  };

  function emptyPlots() {
    var plots = {};
    var r;
    var c;
    for (r = 0; r < GRID_SIZE; r++) {
      for (c = 0; c < GRID_SIZE; c++) {
        plots[r + "-" + c] = null;
      }
    }
    return plots;
  }

  /**
   * Starting stock: enough to place one farm, one lumber, and one quarry, plus a small buffer.
   */
  function getStarterResources() {
    var need = { food: 0, wood: 0, stone: 0, coins: 0 };
    var starterIds = ["farm", "lumber", "quarry"];
    var i;
    var id;
    var c;
    for (i = 0; i < starterIds.length; i++) {
      id = starterIds[i];
      c = BUILDINGS[id].cost;
      need.food += c.food;
      need.wood += c.wood;
      need.stone += c.stone;
      need.coins += c.coins != null ? c.coins : 0;
    }
    return {
      food: need.food + 10,
      wood: need.wood + 6,
      stone: need.stone + 4,
      coins: need.coins + 14,
      population: 3,
    };
  }

  function createNewGameState() {
    var res = getStarterResources();
    return {
      tick: 1,
      resources: {
        food: res.food,
        wood: res.wood,
        stone: res.stone,
        coins: res.coins,
        population: res.population,
      },
      plots: emptyPlots(),
      eventsPhase: { period: -999, ids: [] },
    };
  }

  function getBuildingDef(typeId) {
    return BUILDINGS[typeId] || null;
  }

  function plotKey(row, col) {
    return row + "-" + col;
  }

  function getTotalCapacity(state) {
    var cap = BASE_CAPACITY;
    var key;
    var cell;
    var def;
    for (key in state.plots) {
      if (!Object.prototype.hasOwnProperty.call(state.plots, key)) continue;
      cell = state.plots[key];
      if (!cell || cell.type !== "hut") continue;
      def = BUILDINGS.hut;
      cap += def.capacityPerLevel * cell.level;
    }
    return cap;
  }

  function countGranaries(state) {
    var n = 0;
    var key;
    var cell;
    for (key in state.plots) {
      if (!Object.prototype.hasOwnProperty.call(state.plots, key)) continue;
      cell = state.plots[key];
      if (cell && cell.type === "granary") n += cell.level;
    }
    return n;
  }

  function productionPerTick(state) {
    var out = { food: 0, wood: 0, stone: 0 };
    var granaries = countGranaries(state);
    var foodMult = 1;
    if (granaries > 0 && BUILDINGS.granary.foodBonusPerLevel) {
      foodMult = 1 + BUILDINGS.granary.foodBonusPerLevel * granaries;
    }
    var key;
    var cell;
    var def;
    var res;
    var amt;
    for (key in state.plots) {
      if (!Object.prototype.hasOwnProperty.call(state.plots, key)) continue;
      cell = state.plots[key];
      if (!cell) continue;
      def = BUILDINGS[cell.type];
      if (!def || !def.produces) continue;
      for (res in def.produces) {
        if (!Object.prototype.hasOwnProperty.call(def.produces, res)) continue;
        amt = def.produces[res] * cell.level;
        if (res === "food") amt *= foodMult;
        out[res] = (out[res] || 0) + amt;
      }
    }
    return out;
  }

  /**
   * Food eaten by industry (lumber/quarry workers) and total building coin upkeep per tick.
   */
  function plotEconomyDrains(state) {
    var buildingFood = 0;
    var coinUpkeep = 0;
    var key;
    var cell;
    var def;
    for (key in state.plots) {
      if (!Object.prototype.hasOwnProperty.call(state.plots, key)) continue;
      cell = state.plots[key];
      if (!cell) continue;
      def = BUILDINGS[cell.type];
      if (!def) continue;
      if (def.consumesPerTick && def.consumesPerTick.food) {
        buildingFood += def.consumesPerTick.food * cell.level;
      }
      if (def.coinUpkeepPerLevel) {
        coinUpkeep += def.coinUpkeepPerLevel * cell.level;
      }
    }
    return { buildingFood: buildingFood, coinUpkeep: coinUpkeep };
  }

  function upgradeCost(typeId, nextLevel) {
    var def = BUILDINGS[typeId];
    if (!def) return null;
    var mult = Math.max(1, nextLevel);
    var baseCoins = def.cost.coins != null ? def.cost.coins : 0;
    return {
      food: Math.ceil(def.cost.food * mult * 0.85),
      wood: Math.ceil(def.cost.wood * mult * 0.85),
      stone: Math.ceil(def.cost.stone * mult * 0.85),
      coins: Math.ceil(baseCoins * mult * 0.85),
    };
  }

  function buildCost(typeId) {
    var def = BUILDINGS[typeId];
    if (!def) return null;
    return {
      food: def.cost.food,
      wood: def.cost.wood,
      stone: def.cost.stone,
      coins: def.cost.coins != null ? def.cost.coins : 0,
    };
  }

  function canAfford(state, cost) {
    var r = state.resources;
    var needCoins = cost.coins != null ? cost.coins : 0;
    return (
      r.food >= cost.food &&
      r.wood >= cost.wood &&
      r.stone >= cost.stone &&
      r.coins >= needCoins
    );
  }

  function pay(state, cost) {
    state.resources.food -= cost.food;
    state.resources.wood -= cost.wood;
    state.resources.stone -= cost.stone;
    state.resources.coins -= cost.coins != null ? cost.coins : 0;
    if (state.resources.coins < 0) state.resources.coins = 0;
  }

  function getBuildingHelpEffect(typeId) {
    var d = BUILDINGS[typeId];
    if (!d) return "";
    if (typeId === "hut") {
      return (
        "Adds +" +
        HUT_CAPACITY_PER_LEVEL +
        " population capacity per level. Base capacity is " +
        BASE_CAPACITY +
        " before any huts. Upkeep: " +
        d.coinUpkeepPerLevel +
        " coins per day per level."
      );
    }
    var bits = [];
    if (d.produces && d.produces.food) {
      bits.push(
        "Produces " + d.produces.food + " food per in-game day per level (before granary bonuses)."
      );
    }
    if (d.produces && d.produces.wood) {
      bits.push("Produces " + d.produces.wood + " wood per in-game day per level.");
    }
    if (d.produces && d.produces.stone) {
      bits.push("Produces " + d.produces.stone + " stone per in-game day per level.");
    }
    if (d.consumesPerTick && d.consumesPerTick.food) {
      bits.push(
        "Uses " + d.consumesPerTick.food + " food per day per level to supply workers."
      );
    }
    if (d.coinUpkeepPerLevel) {
      bits.push("Costs " + d.coinUpkeepPerLevel + " coins per day per level in upkeep.");
    }
    if (bits.length) return bits.join(" ");
    if (d.foodBonusPerLevel) {
      var g =
        "No direct production. Each level adds +" +
        Math.round(d.foodBonusPerLevel * 100) +
        "% to food from all farms. Bonuses from multiple granaries add together.";
      if (d.coinUpkeepPerLevel) {
        g += " Upkeep: " + d.coinUpkeepPerLevel + " coins per day per level.";
      }
      return g;
    }
    return bits.length ? bits.join(" ") : "";
  }

  global.BuildfinityState = {
    GRID_SIZE: GRID_SIZE,
    BASE_CAPACITY: BASE_CAPACITY,
    FOOD_PER_POP: FOOD_PER_POP,
    COINS_PER_POP: COINS_PER_POP,
    BUILDINGS: BUILDINGS,
    createNewGameState: createNewGameState,
    getStarterResources: getStarterResources,
    getBuildingDef: getBuildingDef,
    plotKey: plotKey,
    getTotalCapacity: getTotalCapacity,
    productionPerTick: productionPerTick,
    plotEconomyDrains: plotEconomyDrains,
    upgradeCost: upgradeCost,
    buildCost: buildCost,
    canAfford: canAfford,
    pay: pay,
    emptyPlots: emptyPlots,
    getBuildingHelpEffect: getBuildingHelpEffect,
  };
})(typeof window !== "undefined" ? window : globalThis);
