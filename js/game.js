(function (global) {
  "use strict";

  var S = function () {
    return global.BuildfinityState;
  };

  var E = function () {
    return global.BuildfinityEvents;
  };

  function cloneState(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function parsePlotKey(key) {
    var parts = String(key).split("-");
    return { row: parseInt(parts[0], 10), col: parseInt(parts[1], 10) };
  }

  /**
   * Apply one game tick: production, pop coins, industry food drain, coin upkeep, pop food, growth / game over.
   */
  function advanceTick(state) {
    var st = S();
    var ev = E();
    ev.syncEventsForCurrentDay(state);
    var mods = ev.aggregateModifiers(state);
    var baseProd = st.productionPerTick(state);
    var adj = ev.applyProductionMultipliers(baseProd, mods);
    var r = state.resources;
    if (r.coins == null) r.coins = 0;

    r.food += Math.floor(adj.food);
    r.wood += Math.floor(adj.wood);
    r.stone += Math.floor(adj.stone);

    var coinIncome = Math.floor(r.population * st.COINS_PER_POP);
    r.coins += coinIncome;

    var drains = st.plotEconomyDrains(state);
    r.food -= drains.buildingFood;
    if (r.food < 0) r.food = 0;

    r.coins -= drains.coinUpkeep;
    if (r.coins < 0) r.coins = 0;

    var cap = st.getTotalCapacity(state);
    var eat = Math.ceil(r.population * st.FOOD_PER_POP * mods.eatMult);
    var hadEnoughFood = r.food >= eat;
    var grewPop = false;
    var gameOver = false;
    if (hadEnoughFood) {
      r.food -= eat;
      var growEvery = mods.fastGrowth ? 2 : 3;
      if (r.population < cap && state.tick % growEvery === 0) {
        r.population += 1;
        grewPop = true;
      }
    } else {
      r.food = 0;
      if (eat > 0) {
        gameOver = true;
        r.population = 0;
      }
    }

    state.tick += 1;
    return {
      grewPop: grewPop,
      gameOver: gameOver,
    };
  }

  /**
   * Net change preview for current day (before tick increments). For UI production row.
   */
  function previewTickEconomy(state) {
    var st = S();
    var r0 = state.resources;
    if (r0.population <= 0) {
      return {
        grossFood: 0,
        grossWood: 0,
        grossStone: 0,
        eat: 0,
        netFood: 0,
        netWood: 0,
        netStone: 0,
        netPop: 0,
        netCoins: 0,
      };
    }
    var ev = E();
    ev.syncEventsForCurrentDay(state);
    var mods = ev.aggregateModifiers(state);
    var baseProd = st.productionPerTick(state);
    var adj = ev.applyProductionMultipliers(baseProd, mods);
    var foodG = Math.floor(adj.food);
    var woodG = Math.floor(adj.wood);
    var stoneG = Math.floor(adj.stone);
    var r = state.resources;
    var coins0 = r.coins != null ? r.coins : 0;
    var coinIncome = Math.floor(r.population * st.COINS_PER_POP);
    var drains = st.plotEconomyDrains(state);

    var fAfterIndustry = r.food + foodG - drains.buildingFood;
    if (fAfterIndustry < 0) fAfterIndustry = 0;

    var coinsAfterIncome = coins0 + coinIncome;
    var coins1 = coinsAfterIncome - drains.coinUpkeep;
    if (coins1 < 0) coins1 = 0;
    var netCoins = coins1 - coins0;

    var eat = Math.ceil(r.population * st.FOOD_PER_POP * mods.eatMult);
    var cap = st.getTotalCapacity(state);
    var hadEnough = fAfterIndustry >= eat;
    var netFood;
    var netPop;
    if (hadEnough) {
      netFood = fAfterIndustry - eat - r.food;
      var growEvery = mods.fastGrowth ? 2 : 3;
      netPop = r.population < cap && state.tick % growEvery === 0 ? 1 : 0;
    } else {
      netFood = 0 - r.food;
      netPop = eat > 0 ? -r.population : 0;
    }

    return {
      grossFood: foodG,
      grossWood: woodG,
      grossStone: stoneG,
      eat: eat,
      netFood: netFood,
      netWood: woodG,
      netStone: stoneG,
      netPop: netPop,
      netCoins: netCoins,
    };
  }

  function tryPlaceOrUpgrade(state, row, col, buildTypeId) {
    var st = S();
    var key = st.plotKey(row, col);
    var def = st.getBuildingDef(buildTypeId);
    if (!def) {
      return { ok: false, message: "Unknown building." };
    }

    var cell = state.plots[key];
    if (cell) {
      if (cell.type !== buildTypeId) {
        return { ok: false, message: "This plot already has a different building." };
      }
      var nextLevel = cell.level + 1;
      var ucost = st.upgradeCost(buildTypeId, nextLevel);
      if (!st.canAfford(state, ucost)) {
        return { ok: false, message: "Not enough resources to upgrade." };
      }
      st.pay(state, ucost);
      cell.level = nextLevel;
      return { ok: true, message: def.name + " upgraded to level " + cell.level + ".", upgraded: true };
    }

    var cost = st.buildCost(buildTypeId);
    if (!st.canAfford(state, cost)) {
      return { ok: false, message: "Not enough resources to build." };
    }

    st.pay(state, cost);
    state.plots[key] = { type: buildTypeId, level: 1 };
    return { ok: true, message: def.name + " built.", upgraded: false };
  }

  global.BuildfinityGame = {
    cloneState: cloneState,
    parsePlotKey: parsePlotKey,
    advanceTick: advanceTick,
    previewTickEconomy: previewTickEconomy,
    tryPlaceOrUpgrade: tryPlaceOrUpgrade,
  };
})(typeof window !== "undefined" ? window : globalThis);
