# Buildfinity

### Live demo

The game is deployed with **GitHub Pages**. Play the current build here:

**[https://wojmam.github.io/buildfinity/](https://wojmam.github.io/buildfinity/)**

---

**A minimal village strategy game that ships as static files** — no bundler, no framework, no backend. Grow a settlement on a 5×5 grid, survive the economy, ride random events, and walk away with your whole game in a single copy-paste save string.

---

## The game

You run a small village from the **main menu**: start fresh, load from a string, or read **About**. In play, each **in-game day** advances on a timer you control (pause through ultra speed). You place and upgrade **huts, farms, lumber camps, quarries, and granaries** from a radial build menu on empty plots.

**Resources** matter: food feeds people; wood and stone pay for construction; **coins** come from population and pay build costs and daily **upkeep**. Industry (lumber / quarry) **consumes food** per day. **Events** appear in phases — bonuses and penalties that stack and scale in number over time. If you **cannot feed everyone** for a day, the settlement collapses (**game over**).

The UI includes a **Help** modal (time pauses while it is open), **Save** / **Load** via encoded string, production previews for the current day, and a layout tuned for **desktop and mobile**.

---

## Tech stack

| Layer | Choice |
|--------|--------|
| Markup | Semantic HTML, modals with `aria-*` |
| Style | One stylesheet — CSS variables, flex/grid, light motion, `prefers-reduced-motion` |
| Logic | ES5-style IIFEs on `window` — no modules, no transpile |
| Hosting | Any static host; paths are **relative** (works on GitHub Pages subpaths) |

---

## How the code is organized

Modules attach named objects to `window` so `index.html` can load scripts in order without a bundler:

| File | Role |
|------|------|
| `js/state.js` | `BuildfinityState` — grid size, building definitions, costs, production math, capacity, starter resources, `createNewGameState()` |
| `js/events.js` | `BuildfinityEvents` — event definitions, period/tier scheduling, modifiers merged into production and consumption |
| `js/game.js` | `BuildfinityGame` — `advanceTick()` (one day: produce, coins, drains, feeding, growth / game over), `previewTickEconomy()`, `tryPlaceOrUpgrade()` |
| `js/save.js` | `BuildfinitySave` — versioned JSON payload, **Base64** encode/decode, validation and clamping when loading |
| `js/ui.js` | DOM wiring: screens, grid, radial menu, time controls, toasts, modals, copy-save, game loop `setInterval` |
| `css/styles.css` | Theme tokens in `:root`, layout for header / grid / panels / modals |
| `index.html` | Shell, script tags, copy for Help / About / game over |

**Data flow:** `ui.js` holds the live `state` object, calls `BuildfinityGame.advanceTick(state)` on each tick, and re-renders. Saves are a snapshot of that state through `BuildfinitySave.encodeState` / `decodeState`.

**Save format:** Compact JSON (version field + resources + tick + plots + event phase), then Base64 for a portable string. Unknown or future versions can be rejected or normalized in `save.js`.

---

## Run it locally

From the repository root:

```bash
npx --yes serve .
```

Open the URL it prints (often `http://localhost:3000`). Using a local server matches **GitHub Pages** behavior; opening `index.html` as a `file://` URL can work but is less reliable.

---

## Deploy on GitHub Pages

1. Push this repo to GitHub.  
2. **Settings → Pages** → **Build and deployment** → **Deploy from a branch**.  
3. Branch: e.g. `main`, folder: **`/ (root)`** (where `index.html` lives).  

The site will be available at `https://<user>.github.io/<repo>/`. Relative asset paths keep CSS/JS loading under that base path.

---

## Author

**Wojciech Mamys** — [github.com/WojMam](https://github.com/WojMam)
