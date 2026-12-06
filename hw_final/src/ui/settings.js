const CAMERAS = [
  { name: "Table Cam", ballCam: false, yaw: 0, pitch: 0, zoom: 1 },
  { name: "Corner Cam", ballCam: false, yaw: -5.42, pitch: -0.328, zoom: 1.98 },
  { name: "Ball Cam", ballCam: true, yaw: 0, pitch: 0, zoom: 1 },
];

export function createSettings({ game, help, options, audio, orbitCamera, setOrbitCamera, resetTilt }) {
  const canvas = document.getElementById("glcanvas");
  const cameraBtn = document.getElementById("cameraBtn");
  const difficultySlider = document.getElementById("difficultySlider");
  const difficultyValue = document.getElementById("difficultyValue");
  const musicToggle = document.getElementById("musicToggle");
  const musicVolume = document.getElementById("musicVolume");
  const musicVolumeValue = document.getElementById("musicVolumeValue");
  const sfxToggle = document.getElementById("sfxToggle");
  const sfxVolume = document.getElementById("sfxVolume");
  const sfxVolumeValue = document.getElementById("sfxVolumeValue");
  const helpBtn = document.getElementById("helpBtn");
  const optionsBtn = document.getElementById("optionsBtn");
  const escherControls = document.getElementById("escherControls");
  let cameraIndex = 0;
  let zoom = 1;
  let screenInsets = { top: 0, bottom: 0 };

  const narrowQuery = matchMedia("(max-width: 720px)");
  const isCompact = () => document.body.classList.contains("touch") || narrowQuery.matches;

  function updateCameraLabel() {
    const nextName = CAMERAS[(cameraIndex + 1) % CAMERAS.length].name;
    cameraBtn.textContent = isCompact()
      ? `Cam: ${nextName.replace(/ Cam$/, "")}`
      : `${nextName} (C)`;
  }

  function setCamera(index) {
    cameraIndex = index;
    setOrbitCamera(CAMERAS[index].yaw, CAMERAS[index].pitch);
    zoom = CAMERAS[index].zoom;
    updateCameraLabel();
  }

  function toggleCamera() {
    setCamera((cameraIndex + 1) % CAMERAS.length);
  }

  function exitBallCam() {
    if (CAMERAS[cameraIndex].ballCam) setCamera(0);
  }

  cameraBtn.addEventListener("click", () => {
    toggleCamera();
    cameraBtn.blur();
  });
  function syncDifficulty() {
    const level = Number(difficultySlider.value);
    game.difficulty = level / 10;
    difficultyValue.textContent = String(level);
  }
  difficultySlider.addEventListener("input", syncDifficulty);
  difficultySlider.addEventListener("change", () => difficultySlider.blur());
  syncDifficulty();

  let musicEnabled = true;
  function updateMusicToggle() {
    musicToggle.innerHTML = musicEnabled
      ? `Music On <span class="key-hint">(M)</span>`
      : `Music Off <span class="key-hint">(M)</span>`;
    musicToggle.setAttribute("aria-pressed", String(musicEnabled));
  }
  function toggleMusic() {
    musicEnabled = audio.toggleMusic();
    updateMusicToggle();
  }
  musicToggle.addEventListener("click", () => {
    toggleMusic();
    musicToggle.blur();
  });
  musicVolume.addEventListener("input", () => {
    const volume = Number(musicVolume.value);
    audio.setMusicVolume(volume);
    musicVolumeValue.textContent = `${Math.round(volume * 100)}%`;
  });
  musicVolume.addEventListener("change", () => musicVolume.blur());
  audio.setMusicEnabled(musicEnabled);
  audio.setMusicVolume(Number(musicVolume.value));
  updateMusicToggle();

  let sfxEnabled = true;
  function updateSfxToggle() {
    sfxToggle.innerHTML = sfxEnabled
      ? `SFX On <span class="key-hint">(X)</span>`
      : `SFX Off <span class="key-hint">(X)</span>`;
    sfxToggle.setAttribute("aria-pressed", String(sfxEnabled));
  }
  function toggleSfx() {
    sfxEnabled = audio.toggleSfx();
    updateSfxToggle();
  }
  sfxToggle.addEventListener("click", () => {
    toggleSfx();
    sfxToggle.blur();
  });
  sfxVolume.addEventListener("input", () => {
    const volume = Number(sfxVolume.value);
    audio.setSfxVolume(volume);
    sfxVolumeValue.textContent = `${Math.round(volume * 100)}%`;
  });
  sfxVolume.addEventListener("change", () => sfxVolume.blur());
  audio.setSfxEnabled(sfxEnabled);
  audio.setSfxVolume(Number(sfxVolume.value));
  updateSfxToggle();

  window.addEventListener("wheel", event => {
    if (help.open || (event.target instanceof Element && event.target.closest("#uiDock, #help"))) return;
    event.preventDefault();
    zoom = Math.min(4, Math.max(0.5, zoom * Math.exp(-event.deltaY * 0.002)));
  }, { passive: false });
  let dragId = null, lastX = 0, lastY = 0;
  canvas.addEventListener("pointerdown", event => {
    if (event.pointerType === "touch" || event.button !== 0 || dragId !== null) return;
    dragId = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    try { canvas.setPointerCapture(event.pointerId); } catch {}
  });
  canvas.addEventListener("pointermove", event => {
    if (event.pointerId !== dragId) return;
    orbitCamera(event.clientX - lastX, event.clientY - lastY);
    lastX = event.clientX;
    lastY = event.clientY;
  });
  const endDrag = event => {
    if (event.pointerId !== dragId) return;
    try {
      if (canvas.hasPointerCapture(dragId)) canvas.releasePointerCapture(dragId);
    } catch {}
    dragId = null;
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("lostpointercapture", endDrag);
  canvas.addEventListener("dblclick", () => setCamera(cameraIndex));

  function measureInsets() {
    const rects = [...document.querySelectorAll("#hud, #cameraRow, .pad, #touchLaunch, #touchTilt")]
      .map(element => element.getBoundingClientRect()).filter(rect => rect.height > 0);
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const padsBeside = document.body.classList.contains("touch") && width > height;
    screenInsets = {
      top: Math.max(0, ...rects.filter(rect => rect.top < height / 2).map(rect => rect.bottom)),
      bottom: padsBeside ? 0 : Math.max(0, ...rects.filter(rect => rect.top >= height / 2).map(rect => height - rect.top)),
    };
  }
  const onViewportChange = () => {
    syncMobileControls();
    measureInsets();
  };
  window.addEventListener("resize", onViewportChange);
  window.visualViewport?.addEventListener("resize", onViewportChange);
  window.addEventListener("orientationchange", () => requestAnimationFrame(onViewportChange));

  function updateOptionsLabel() {
    if (!optionsBtn) return;
    optionsBtn.textContent = isCompact() ? "⚙ Options" : "⚙ Options (O)";
    optionsBtn.classList.toggle("active", options.state.open);
  }

  function syncMobileControls() {
    const compact = isCompact();
    if (compact) escherControls.open = false;
    helpBtn.textContent = compact ? "Controls" : "Controls (H)";
    updateCameraLabel();
    updateOptionsLabel();
  }

  function setTouchMode(on) {
    if (document.body.classList.contains("touch") === on) return;
    document.body.classList.toggle("touch", on);
    if (!on) resetTilt();
    if (options.state.open) options.toggle(false);
    syncMobileControls();
    measureInsets();
  }

  document.body.classList.toggle("touch", matchMedia("(pointer: coarse)").matches);
  syncMobileControls();
  measureInsets();

  return {
    setTouchMode,
    measureInsets,
    toggleCamera,
    exitBallCam,
    toggleMusic,
    toggleSfx,
    get camera() { return CAMERAS[cameraIndex]; },
    get zoom() { return zoom; },
    get insets() { return screenInsets; },
  };
}
