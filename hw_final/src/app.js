import { createSoundPlayer } from "./audio/sounds.js";
import { installKeyboard } from "./input/keyboard.js";
import { installTouchControls } from "./input/touch.js";
import {
  activateFastMo, activateSlowMo, activateSwarm, currentLevelConfig, game, newGame, setFlipper,
  setPlunger, setTilt, setTiltStick, stepPhysics,
} from "./game/physics.js";
import { orbitCamera, render, setOrbitCamera } from "./render/renderer.js";
import { createHelpDialog } from "./ui/help.js";
import { createHud } from "./ui/hud.js";
import { installEscherControls } from "./ui/escher-controls.js";
import { createOptions } from "./ui/options.js";
import { createSettings } from "./ui/settings.js";
import { createSecondaryView } from "./ui/secondary-view.js";

export function startApp() {
  const audio = createSoundPlayer({
    isAttract: () => game.attract,
    isGameOver: () => game.state === "over",
  });
  const help = createHelpDialog(audio, () => releaseAllInputs());
  const escher = installEscherControls();
  const secondaryView = createSecondaryView();

  let touchControls;
  let settings;
  const options = createOptions({
    toggleMusic: () => settings.toggleMusic(),
    toggleSfx: () => settings.toggleSfx(),
  });
  settings = createSettings({
    game,
    help: help.dialog,
    options,
    audio,
    orbitCamera,
    setOrbitCamera,
    resetTilt: () => touchControls?.resetTilt(),
  });
  options.setOnViewField(() => settings.exitBallCam());
  touchControls = installTouchControls({
    game,
    setFlipper,
    setPlunger,
    setTiltStick,
    setTouchMode: settings.setTouchMode,
    getViewField: () => options.state.viewField,
    setViewField: value => options.setViewField(value),
  });

  function releaseAllInputs() {
    touchControls.reset();
    setFlipper(0, false);
    setFlipper(1, false);
    for (let i = 0; i < 4; i++) setTilt(i, false);
    if (game.charging) {
      game.charging = false;
      game.charge = 0;
    }
  }

  installKeyboard({
    help,
    setTouchMode: settings.setTouchMode,
    setFlipper,
    setTilt,
    setPlunger,
    toggleCamera: settings.toggleCamera,
    activateSlowMo,
    activateFastMo,
    activateSwarm,
    options,
    releaseAllInputs,
  });
  const updateHud = createHud(game, touchControls.sync, () => newGame());

  const THEMES = [
    { name: "blue", meta: "#020a1c" },
    { name: "pink", meta: "#140314" },
    { name: "amber", meta: "#160802" },
  ];
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  let activeTheme = null;
  function syncTheme() {
    const idx = options.state.palette >= 0
      ? options.state.palette
      : game.mode === "arcade"
        ? currentLevelConfig().palette
        : Math.max(0, Math.min(THEMES.length - 1, 3 - game.balls));
    const next = THEMES[idx] ?? THEMES[0];
    if (next.name === activeTheme) return;
    activeTheme = next.name;
    document.documentElement.dataset.theme = next.name;
    if (themeColorMeta) themeColorMeta.content = next.meta;
  }

  newGame();
  audio.syncGameState();
  syncTheme();
  updateHud();
  settings.measureInsets();

  let last;
  function frame(now) {
    const dt = Math.max(0, Math.min((now - last) / 1000, 1 / 30));
    last = now;
    const realSimDt = options.stepDt(dt);
    const simDt = realSimDt * game.timeScale;
    if (!help.dialog.open) stepPhysics(simDt, realSimDt);
    audio.syncGameState();
    for (const name of game.sounds) audio.play(name);
    game.sounds.clear();
    render(dt, settings.insets, settings.camera.ballCam, settings.zoom, {
      ...options.renderOptions(simDt),
      escherParams: escher.params,
      secondaryView,
      touch: document.body.classList.contains("touch"),
    });
    syncTheme();
    updateHud();
    options.updateStats(dt, settings.zoom);
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(now => {
    last = now;
    requestAnimationFrame(frame);
  });
}
