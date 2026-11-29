import { COMBO_TIMEOUT } from "../game/table.js";
import { multiballProgress } from "../game/physics.js";

function comboTier(multiplier) {
  if (multiplier >= 4) return "3";
  if (multiplier >= 2) return "2";
  return "1";
}

function triggerPop(el, state, key) {
  state[key] = !state[key];
  el.classList.toggle("pop-a", state[key]);
  el.classList.toggle("pop-b", !state[key]);
}

export function createHud(game, syncTouchControls) {
  const scoreEl = document.getElementById("hudScore");
  const mbTrackEl = document.getElementById("hudMbTrack");
  const mbFillEl = document.getElementById("hudMbFill");
  const mbLabelEl = document.getElementById("hudMbLabel");
  const livesEl = document.getElementById("hudLives");
  const pipEls = [...livesEl.querySelectorAll(".hud-pip")];
  const comboEl = document.getElementById("hudCombo");
  const comboCountEl = document.getElementById("hudComboCount");
  const comboMultEl = document.getElementById("hudComboMult");
  const comboFillEl = document.getElementById("hudComboFill");
  const multiballEl = document.getElementById("hudMultiball");
  const statusEl = document.getElementById("hudStatus");

  const prev = {
    score: null,
    balls: null,
    combo: null,
    multiplier: null,
    tier: null,
    comboPct: null,
    mbMax: null,
    mbPct: null,
    mbNotice: null,
    status: null,
    statusOver: null,
    scorePop: false,
    comboPop: false,
  };

  return function updateHud() {
    syncTouchControls();
    const touch = document.body.classList.contains("touch");

    if (game.score !== prev.score) {
      const gained = prev.score !== null && game.score > prev.score;
      prev.score = game.score;
      scoreEl.textContent = game.score.toLocaleString();
      if (gained) triggerPop(scoreEl, prev, "scorePop");
    }

    const { target: mbTarget, progress: mbProgress } = multiballProgress();
    const isMax = mbTarget === null;
    const mbPct = Math.round(mbProgress * 1000) / 1000;
    if (isMax !== prev.mbMax) {
      prev.mbMax = isMax;
      mbTrackEl.classList.toggle("is-max", isMax);
      mbLabelEl.textContent = isMax ? "Max" : "+1 ball";
    }
    if (mbPct !== prev.mbPct) {
      prev.mbPct = mbPct;
      mbFillEl.style.transform = `scaleX(${mbPct})`;
    }

    if (game.balls !== prev.balls) {
      prev.balls = game.balls;
      livesEl.setAttribute("aria-label", `Lives remaining: ${game.balls}`);
      pipEls.forEach((pip, i) => pip.classList.toggle("on", i < game.balls));
    }

    const comboActive = game.combo > 0;
    if (game.combo !== prev.combo || game.multiplier !== prev.multiplier) {
      const incremented = prev.combo !== null && game.combo > prev.combo;
      prev.combo = game.combo;
      prev.multiplier = game.multiplier;
      comboEl.hidden = !comboActive;
      if (comboActive) {
        comboCountEl.textContent = `COMBO ${game.combo}`;
        comboMultEl.textContent = `${game.multiplier}x`;
        const tier = comboTier(game.multiplier);
        if (tier !== prev.tier) {
          prev.tier = tier;
          comboEl.dataset.tier = tier;
        }
        if (incremented) triggerPop(comboEl, prev, "comboPop");
      } else {
        prev.tier = null;
      }
    }

    const comboPct = comboActive
      ? Math.round(Math.max(0, Math.min(1, game.comboTimer / COMBO_TIMEOUT)) * 1000) / 1000
      : 0;
    if (comboPct !== prev.comboPct) {
      prev.comboPct = comboPct;
      comboFillEl.style.transform = `scaleX(${comboPct})`;
    }

    const showMultiball = game.multiballNotice > 0;
    if (showMultiball !== prev.mbNotice) {
      prev.mbNotice = showMultiball;
      multiballEl.hidden = !showMultiball;
    }

    const status = game.state === "over"
      ? (touch ? "GAME OVER · TAP LAUNCH" : "GAME OVER · PRESS SPACE")
      : game.state === "ready"
        ? (touch ? "HOLD LAUNCH" : "HOLD SPACE TO LAUNCH")
        : "";
    const isOver = game.state === "over";
    if (status !== prev.status || isOver !== prev.statusOver) {
      prev.status = status;
      prev.statusOver = isOver;
      statusEl.hidden = !status;
      statusEl.classList.toggle("is-over", isOver);
      if (status) statusEl.textContent = status;
    }
  };
}
