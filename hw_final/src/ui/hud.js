import { COMBO_TIMEOUT, SWARM_COST, TIME_CHARGE_MAX, TIME_DILATION_COST, TRANSITION_DURATION } from "../game/table.js";
import {
  activeMaxBalls, activateFastMo, activateSlowMo, activateSwarm, currentLevelConfig, multiballProgress,
} from "../game/physics.js";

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

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function createHud(game, syncTouchControls, onReplay) {
  const scoreEl = document.getElementById("hudScore");
  const levelTagEl = document.getElementById("hudLevelTag");
  const goalTrackEl = document.getElementById("hudGoalTrack");
  const goalFillEl = document.getElementById("hudGoalFill");
  const goalLabelEl = document.getElementById("hudGoalLabel");
  const mbTrackEl = document.getElementById("hudMbTrack");
  const mbFillEl = document.getElementById("hudMbFill");
  const mbLabelEl = document.getElementById("hudMbLabel");
  const timerEl = document.getElementById("hudTimer");
  const timerValueEl = document.getElementById("hudTimerValue");
  const livesEl = document.getElementById("hudLives");
  const pipEls = [...livesEl.querySelectorAll(".hud-pip")];
  const activeBallsEl = document.getElementById("hudActiveBalls");
  const comboEl = document.getElementById("hudCombo");
  const comboCountEl = document.getElementById("hudComboCount");
  const comboMultEl = document.getElementById("hudComboMult");
  const comboFillEl = document.getElementById("hudComboFill");
  const multiballEl = document.getElementById("hudMultiball");
  const dilationBadgeEl = document.getElementById("hudDilationBadge");
  const chargeFillEl = document.getElementById("hudChargeFill");
  const slowMoBtn = document.getElementById("slowMoBtn");
  const fastMoBtn = document.getElementById("fastMoBtn");
  const swarmBtn = document.getElementById("swarmBtn");
  const vignetteEl = document.getElementById("arcadeVignette");
  const countdownEl = document.getElementById("hudCountdown");
  const popupsEl = document.getElementById("hudPopups");
  const levelOverlayEl = document.getElementById("levelOverlay");
  const levelOverlayTitleEl = document.getElementById("levelOverlayTitle");
  const stageScoreValEl = document.getElementById("stageScoreVal");
  const stageTimeLabelEl = document.getElementById("stageTimeLabel");
  const stageTimeValEl = document.getElementById("stageTimeVal");
  const stageBallLabelEl = document.getElementById("stageBallLabel");
  const stageBallValEl = document.getElementById("stageBallVal");
  const stageNextNameEl = document.getElementById("stageNextName");
  const stageNextChipsEl = document.getElementById("stageNextChips");
  const stageNextCountdownEl = document.getElementById("stageNextCountdown");
  const stageProgressFillEl = document.getElementById("stageProgressFill");
  const gameOverOverlayEl = document.getElementById("gameOverOverlay");
  const gameOverReasonEl = document.getElementById("gameOverReason");
  const goScoreValEl = document.getElementById("goScoreVal");
  const goLevelValEl = document.getElementById("goLevelVal");
  const playAgainBtn = document.getElementById("playAgainBtn");

  slowMoBtn?.addEventListener("click", () => { activateSlowMo(); slowMoBtn.blur(); });
  fastMoBtn?.addEventListener("click", () => { activateFastMo(); fastMoBtn.blur(); });
  swarmBtn?.addEventListener("click", () => { activateSwarm(); swarmBtn.blur(); });
  playAgainBtn?.addEventListener("click", () => { onReplay?.(); playAgainBtn.blur(); });

  const popupPool = Array.from({ length: 14 }, () => {
    const el = document.createElement("div");
    el.className = "world-popup";
    el.hidden = true;
    popupsEl.append(el);
    return el;
  });

  const prev = {
    mode: null,
    level: null,
    score: null,
    goalPct: null,
    goalLabel: null,
    clock: null,
    urgent: null,
    balls: null,
    activeBalls: null,
    maxBalls: null,
    combo: null,
    multiplier: null,
    tier: null,
    comboPct: null,
    mbMax: null,
    mbPct: null,
    mbNotice: null,
    chargePct: null,
    dilationMode: null,
    canDilate: null,
    canSwarm: null,
    vignette: null,
    countdown: null,
    transitionKey: null,
    gameOver: null,
    scorePop: false,
    comboPop: false,
  };

  return function updateHud() {
    syncTouchControls();
    const isArcade = game.mode === "arcade";
    const cfg = currentLevelConfig();

    if (game.mode !== prev.mode) {
      prev.mode = game.mode;
      levelTagEl.hidden = !isArcade;
      goalTrackEl.hidden = !isArcade;
      timerEl.hidden = !isArcade;
    }

    if (isArcade && game.level !== prev.level) {
      prev.level = game.level;
      levelTagEl.textContent = `LEVEL ${game.level + 1} · ${cfg.name}`;
    }

    if (game.score !== prev.score) {
      const gained = prev.score !== null && game.score > prev.score;
      prev.score = game.score;
      scoreEl.textContent = game.score.toLocaleString();
      if (gained) triggerPop(scoreEl, prev, "scorePop");
    }

    if (isArcade) {
      const span = Math.max(1, game.levelGoal - game.levelStartScore);
      const goalPct = Math.round(Math.max(0, Math.min(1, (game.score - game.levelStartScore) / span)) * 1000) / 1000;
      if (goalPct !== prev.goalPct) {
        prev.goalPct = goalPct;
        goalFillEl.style.transform = `scaleX(${goalPct})`;
      }
      const remainingPts = Math.max(0, game.levelGoal - game.score);
      const goalLabel = `Goal ${game.levelGoal.toLocaleString()}${remainingPts === 0 ? " ✓" : ""}`;
      if (goalLabel !== prev.goalLabel) {
        prev.goalLabel = goalLabel;
        goalLabelEl.textContent = goalLabel;
      }

      const clock = formatClock(game.timeLeft);
      if (clock !== prev.clock) {
        prev.clock = clock;
        timerValueEl.textContent = clock;
      }
      const urgent = game.state === "play" && game.timeLeft <= 10 && game.timeLeft > 0;
      if (urgent !== prev.urgent) {
        prev.urgent = urgent;
        timerEl.classList.toggle("is-urgent", urgent);
      }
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

    const ballCount = game.activeBalls.length;
    const maxBalls = activeMaxBalls();
    if (ballCount !== prev.activeBalls || maxBalls !== prev.maxBalls) {
      prev.activeBalls = ballCount;
      prev.maxBalls = maxBalls;
      activeBallsEl.hidden = ballCount <= 1;
      activeBallsEl.textContent = `${ballCount} / ${maxBalls} BALLS`;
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

    const chargePct = Math.round(Math.max(0, Math.min(1, game.timeCharge / TIME_CHARGE_MAX)) * 1000) / 1000;
    if (chargePct !== prev.chargePct) {
      prev.chargePct = chargePct;
      chargeFillEl.style.transform = `scaleX(${chargePct})`;
    }
    const canDilate = game.state === "play" && game.timeCharge >= TIME_DILATION_COST;
    const canSwarm = game.state === "play" && game.timeCharge >= SWARM_COST;
    if (game.dilationMode !== prev.dilationMode || canDilate !== prev.canDilate || canSwarm !== prev.canSwarm) {
      prev.dilationMode = game.dilationMode;
      prev.canDilate = canDilate;
      prev.canSwarm = canSwarm;
      slowMoBtn.disabled = !canDilate || game.dilationMode === "slow";
      fastMoBtn.disabled = !canDilate || game.dilationMode === "fast";
      if (swarmBtn) {
        swarmBtn.disabled = !canSwarm;
        swarmBtn.classList.toggle("ready", canSwarm);
      }
      slowMoBtn.classList.toggle("active", game.dilationMode === "slow");
      fastMoBtn.classList.toggle("active", game.dilationMode === "fast");
      dilationBadgeEl.hidden = game.dilationMode === "normal";
      dilationBadgeEl.classList.toggle("is-fast", game.dilationMode === "fast");
      if (game.dilationMode === "slow") dilationBadgeEl.textContent = `SLOW-MO ${game.dilationTimer.toFixed(1)}s`;
      else if (game.dilationMode === "fast") dilationBadgeEl.textContent = `HYPER 2x ${game.dilationTimer.toFixed(1)}s`;
    } else if (game.dilationMode !== "normal") {
      dilationBadgeEl.textContent = `${game.dilationMode === "slow" ? "SLOW-MO" : "HYPER 2x"} ${game.dilationTimer.toFixed(1)}s`;
    }

    const vignette = game.dilationMode === "slow" ? "is-slow"
      : game.dilationMode === "fast" ? "is-fast"
      : (isArcade && game.state === "play" && game.timeLeft <= 10 && game.timeLeft > 0) ? "is-urgent"
      : "";
    if (vignette !== prev.vignette) {
      prev.vignette = vignette;
      vignetteEl.className = vignette;
    }

    const countdownSec = isArcade && game.state === "play" && game.timeLeft <= 10 && game.timeLeft > 0
      ? Math.ceil(game.timeLeft)
      : null;
    if (countdownSec !== prev.countdown) {
      prev.countdown = countdownSec;
      countdownEl.hidden = countdownSec === null;
      if (countdownSec !== null) {
        countdownEl.textContent = String(countdownSec);
        countdownEl.classList.remove("tick-pop");
        void countdownEl.offsetWidth;
        countdownEl.classList.add("tick-pop");
      }
    }

    if (game.state === "transition" && game.transitionData) {
      const td = game.transitionData;
      const tKey = `${td.clearedLevel}`;
      if (tKey !== prev.transitionKey) {
        prev.transitionKey = tKey;
        levelOverlayEl.hidden = false;
        levelOverlayTitleEl.textContent = `LEVEL ${td.clearedLevel} CLEAR!`;
        stageScoreValEl.textContent = td.stageScore.toLocaleString();
        stageTimeLabelEl.textContent = `Time Bonus (+${td.timeLeft}s × 250)`;
        stageTimeValEl.textContent = `+${td.timeBonus.toLocaleString()}`;
        stageBallLabelEl.textContent = `Active Balls Bonus (×${td.activeBalls})`;
        stageBallValEl.textContent = `+${td.ballBonus.toLocaleString()}`;
        stageNextNameEl.textContent = `LEVEL ${td.nextLevel} · ${td.nextCfg.name}`;
        stageNextChipsEl.innerHTML =
          `<span class="stage-chip">${td.nextCfg.time}s Clock</span>` +
          `<span class="stage-chip">Goal +${td.nextCfg.goal.toLocaleString()}</span>` +
          `<span class="stage-chip">Max ${td.nextCfg.maxBalls} Balls</span>` +
          `<span class="stage-chip">+${td.nextCfg.burst} Burst</span>`;
      }
      stageNextCountdownEl.textContent = `RESUMING IN ${game.transitionTimer.toFixed(1)}s...`;
      const prog = Math.max(0, Math.min(1, 1 - game.transitionTimer / TRANSITION_DURATION));
      stageProgressFillEl.style.transform = `scaleX(${prog})`;
    } else if (prev.transitionKey !== null) {
      prev.transitionKey = null;
      levelOverlayEl.hidden = true;
    }

    const isGameOver = game.state === "over";
    if (isGameOver !== prev.gameOver) {
      prev.gameOver = isGameOver;
      gameOverOverlayEl.hidden = !isGameOver;
      if (isGameOver) {
        gameOverReasonEl.textContent = game.gameOverReason === "time" ? "TIME EXPIRED" : "OUT OF BALLS";
        goScoreValEl.textContent = game.score.toLocaleString();
        goLevelValEl.textContent = isArcade ? `${game.level + 1} (${cfg.name})` : "Classic";
      }
    }

    let usedPopups = 0;
    for (const p of game.popups) {
      if (p.sx === null || p.sy === null || usedPopups >= popupPool.length) continue;
      const el = popupPool[usedPopups++];
      const t = p.age / p.life;
      if (el.hidden) el.hidden = false;
      if (el.textContent !== p.text) el.textContent = p.text;
      if (el.dataset.tone !== p.tone) el.dataset.tone = p.tone;
      el.style.transform = `translate3d(${p.sx.toFixed(2)}vw, ${(p.sy - t * 4).toFixed(2)}vh, 0) translate(-50%, -50%)`;
      el.style.opacity = String(Math.max(0, 1 - t * t));
    }
    for (let i = usedPopups; i < popupPool.length; i++) {
      if (!popupPool[i].hidden) popupPool[i].hidden = true;
    }
  };
}
