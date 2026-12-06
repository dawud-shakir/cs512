import { game, nextMultiballTarget, resetBall, setGameMode, spawnBall, teleportBall } from "../game/physics.js";
import { CONFORMAL_FLOOR, SKY_2D, getOrbitCamera, resetRenderTracking } from "../render/renderer.js";

const DROP_POINTS = [[9.2, 29], [9.2, 60.8], [9.2, 72]];
const FIELD_KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit0: -1 };
const INSET_KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, Digit0: -1 };

export function createOptions({ toggleMusic, toggleSfx } = {}) {
  const state = {
    open: false,
    speed: game.mode === "arcade" ? 2.0 : 1.0,
    paused: false,
    stepPending: false,
    bloom: true,
    trail: true,
    shadows: true,
    palette: -1,
    mirror: 0.25,
    floor: CONFORMAL_FLOOR,
    sky: SKY_2D,
    inset: -1,
    viewField: -1,
  };
  let onViewField = null;

  const viewFieldBtn = document.getElementById("viewFieldBtn");
  const insetBtn = document.getElementById("insetBtn");
  const secondaryViewEl = document.getElementById("secondaryView");
  const btn = document.getElementById("optionsBtn");
  const panel = document.getElementById("optionsPanel");
  const closeBtn = document.getElementById("optionsClose");
  const speedInput = panel.querySelector("#devSpeed");
  const speedOutput = panel.querySelector("#devSpeedValue");
  const pauseBtn = panel.querySelector("#devPause");
  const debugSection = panel.querySelector("#optDebugSection");
  const statsEl = panel.querySelector("#devStats");
  const paletteBtns = [...panel.querySelectorAll("#devPalettes button")];
  const floorBtns = [...panel.querySelectorAll("#devFloors button")];
  const skyBtns = [...panel.querySelectorAll("#devSkyModes button")];
  const insetBtns = [...panel.querySelectorAll("#devInsetModes button")];
  const viewFieldBtns = [...panel.querySelectorAll("#devViewFields button")];
  const spawnBtn = panel.querySelector("#devSpawnBall");
  const modeBtns = [...panel.querySelectorAll("#devGameModes button")];
  const mirrorInput = panel.querySelector("#devMirror");
  const mirrorOutput = panel.querySelector("#devMirrorValue");
  const checkInputs = {
    bloom: panel.querySelector("#devBloom"),
    trail: panel.querySelector("#devTrail"),
    shadows: panel.querySelector("#devShadows"),
  };

  function setFloor(i) {
    state.floor = i;
    floorBtns.forEach((b, k) => b.classList.toggle("active", k === i));
  }

  function setSky(value) {
    state.sky = Number(value);
    for (const b of skyBtns) b.classList.toggle("active", Number(b.dataset.sky) === state.sky);
  }

  function setInset(value) {
    state.inset = Number(value);
    for (const b of insetBtns) b.classList.toggle("active", Number(b.dataset.inset) === state.inset);
    if (insetBtn) insetBtn.textContent = state.inset < 0 ? "Inset: Auto" : `Inset: B${state.inset + 1}`;
  }

  function setViewField(value) {
    state.viewField = Number(value);
    for (const b of viewFieldBtns) b.classList.toggle("active", Number(b.dataset.viewField) === state.viewField);
    if (viewFieldBtn) viewFieldBtn.textContent = state.viewField < 0 ? "Field: Auto" : `Field: F${state.viewField + 1}`;
    if (state.viewField >= 0) onViewField?.(state.viewField);
  }

  function setPalette(value) {
    state.palette = Number(value);
    for (const b of paletteBtns) b.classList.toggle("active", Number(b.dataset.palette) === state.palette);
  }

  function cyclePalette() {
    const idx = paletteBtns.findIndex(b => Number(b.dataset.palette) === state.palette);
    const next = paletteBtns[(idx + 1) % paletteBtns.length];
    setPalette(next.dataset.palette);
  }

  function toggleEffect(key) {
    state[key] = !state[key];
    if (checkInputs[key]) checkInputs[key].checked = state[key];
  }

  function setMirror(v) {
    state.mirror = Number(v);
    mirrorOutput.textContent = state.mirror.toFixed(2);
  }

  function toggle(force) {
    state.open = typeof force === "boolean" ? force : !state.open;
    panel.classList.toggle("open", state.open);
    btn.classList.toggle("active", state.open);
    btn.setAttribute("aria-expanded", String(state.open));
    btn.blur();
  }

  function setSpeed(v) {
    const snapped = Math.round(Number(v) * 4) / 4;
    state.speed = Math.min(2, Math.max(0.25, Number.isFinite(snapped) ? snapped : 1));
    speedInput.value = String(state.speed);
    speedOutput.textContent = `${state.speed.toFixed(2)}x`;
  }

  function setPaused(p) {
    state.paused = Boolean(p);
    pauseBtn.innerHTML = state.paused
      ? `Resume <span class="key-hint">(P)</span>`
      : `Pause <span class="key-hint">(P)</span>`;
    pauseBtn.classList.toggle("active", state.paused);
  }

  function stepFrame() {
    if (!state.paused) setPaused(true);
    state.stepPending = true;
  }

  function teleport(target) {
    if (game.balls <= 0) game.balls = 3;
    if (target === "plunger") {
      resetBall();
    } else {
      const i = Number(target);
      teleportBall(DROP_POINTS[i], i);
    }
    resetRenderTracking();
  }

  const CYCLE_ORDER = [-1, 0, 1, 2];
  viewFieldBtn?.addEventListener("click", () => {
    const next = CYCLE_ORDER[(CYCLE_ORDER.indexOf(state.viewField) + 1) % CYCLE_ORDER.length];
    setViewField(next);
    viewFieldBtn.blur();
  });
  const cycleInset = () => {
    const next = CYCLE_ORDER[(CYCLE_ORDER.indexOf(state.inset) + 1) % CYCLE_ORDER.length];
    setInset(next);
  };
  insetBtn?.addEventListener("click", () => { cycleInset(); insetBtn.blur(); });
  secondaryViewEl?.addEventListener("click", () => {
    if (document.body.classList.contains("touch")) cycleInset();
  });

  btn.addEventListener("click", () => toggle());
  closeBtn.addEventListener("click", () => toggle(false));
  for (const summary of panel.querySelectorAll("summary")) {
    summary.addEventListener("click", () => summary.blur());
  }
  floorBtns.forEach((b, i) => b.addEventListener("click", () => { setFloor(i); b.blur(); }));
  mirrorInput.addEventListener("input", () => setMirror(mirrorInput.value));
  mirrorInput.addEventListener("change", () => mirrorInput.blur());
  speedInput.addEventListener("input", () => setSpeed(speedInput.value));
  speedInput.addEventListener("change", () => speedInput.blur());
  pauseBtn.addEventListener("click", () => { setPaused(!state.paused); pauseBtn.blur(); });
  const stepBtn = panel.querySelector("#devStep");
  stepBtn.addEventListener("click", () => { stepFrame(); stepBtn.blur(); });

  for (const dropBtn of panel.querySelectorAll("[data-drop]")) {
    dropBtn.addEventListener("click", () => {
      teleport(dropBtn.dataset.drop);
      dropBtn.blur();
    });
  }

  for (const pBtn of paletteBtns) {
    pBtn.addEventListener("click", () => {
      setPalette(pBtn.dataset.palette);
      pBtn.blur();
    });
  }

  for (const sBtn of skyBtns) {
    sBtn.addEventListener("click", () => {
      setSky(sBtn.dataset.sky);
      sBtn.blur();
    });
  }

  spawnBtn.addEventListener("click", () => {
    spawnBall();
    spawnBtn.blur();
  });
  for (const mBtn of modeBtns) {
    mBtn.addEventListener("click", () => {
      const prevMode = game.mode;
      const mode = mBtn.dataset.mode;
      setGameMode(mode);
      if (game.mode !== prevMode) setSpeed(game.mode === "arcade" ? 2 : 1);
      modeBtns.forEach(b => b.classList.toggle("active", b.dataset.mode === game.mode));
      mBtn.blur();
    });
  }
  for (const iBtn of insetBtns) {
    iBtn.addEventListener("click", () => {
      setInset(iBtn.dataset.inset);
      iBtn.blur();
    });
  }
  for (const vBtn of viewFieldBtns) {
    vBtn.addEventListener("click", () => {
      setViewField(vBtn.dataset.viewField);
      vBtn.blur();
    });
  }

  for (const [key, el] of Object.entries(checkInputs)) {
    el.addEventListener("change", () => { state[key] = el.checked; el.blur(); });
  }

  let fps = 60;
  let statsElapsed = 0.1;

  return {
    state,
    toggle,
    setSpeed,
    setPaused,
    setViewField,
    setOnViewField(cb) { onViewField = cb; },
    teleport,
    handleKey(code, down, shiftKey = false, key = "") {
      if (code === "KeyO" || code === "Backquote") {
        if (down) toggle();
        return true;
      }
      if (code === "Escape" && state.open) {
        if (down) toggle(false);
        return true;
      }
      if (code === "KeyM") {
        if (down) toggleMusic?.();
        return true;
      }
      if (code === "KeyX") {
        if (down) toggleSfx?.();
        return true;
      }
      if (code === "KeyF") {
        if (down) setFloor((state.floor + 1) % floorBtns.length);
        return true;
      }
      if (code === "KeyY") {
        if (down) setSky((state.sky + 1) % skyBtns.length);
        return true;
      }
      if (code === "KeyK") {
        if (down) cyclePalette();
        return true;
      }
      if (code === "KeyB") {
        if (down) toggleEffect("bloom");
        return true;
      }
      if (code === "KeyT") {
        if (down) toggleEffect("trail");
        return true;
      }
      if (code === "KeyG") {
        if (down) toggleEffect("shadows");
        return true;
      }
      if (code === "KeyP") {
        if (down) setPaused(!state.paused);
        return true;
      }
      if (code === "Period" && (state.open || state.paused)) {
        if (down) stepFrame();
        return true;
      }
      if (code === "Equal" || code === "NumpadAdd" || key === "+") {
        if (down) spawnBall();
        return true;
      }
      if (shiftKey && code in INSET_KEYS) {
        if (down) setInset(INSET_KEYS[code]);
        return true;
      }
      if (!shiftKey && code in FIELD_KEYS) {
        if (down) setViewField(FIELD_KEYS[code]);
        return true;
      }
      return false;
    },
    stepDt(dt) {
      if (!state.paused) return dt * state.speed;
      if (state.stepPending) {
        state.stepPending = false;
        return 1 / 60;
      }
      return 0;
    },
    renderOptions(simDt) {
      return {
        bloom: state.bloom,
        trail: state.trail,
        shadows: state.shadows,
        palette: state.palette,
        mirror: state.mirror,
        floor: state.floor,
        sky: state.sky,
        inset: state.inset,
        viewField: state.viewField,
        simDt,
      };
    },
    updateStats(dt, zoom) {
      if (dt > 0) fps = fps * 0.9 + (1 / dt) * 0.1;
      if (!state.open || (debugSection && !debugSection.open)) return;
      statsElapsed += dt;
      if (statsElapsed < 0.1) return;
      statsElapsed = 0;
      const [x, y] = game.ball.p, [vx, vy] = game.ball.v;
      const { yaw, pitch } = getOrbitCamera();
      const mbTarget = nextMultiballTarget();
      const mbInfo = mbTarget === null ? "MB MAX" : `MB @${mbTarget}`;
      const comboInfo = `Combo ${game.combo} (${game.multiplier}x, ${game.comboTimer.toFixed(1)}s)`;
      statsEl.textContent =
        `FPS ${fps.toFixed(0).padStart(3)}   Field ${game.field + 1}   Balls ${game.activeBalls.length}   ${mbInfo}\n` +
        `Ball (${x.toFixed(2)}, ${y.toFixed(2)})  |v| ${Math.hypot(vx, vy).toFixed(1)}   ${state.paused ? "PAUSED" : `${state.speed.toFixed(2)}x`}\n` +
        `Cam  y:${yaw.toFixed(2)} p:${pitch.toFixed(2)} z:${zoom.toFixed(2)}\n` +
        `${comboInfo}`;
    },
  };
}
