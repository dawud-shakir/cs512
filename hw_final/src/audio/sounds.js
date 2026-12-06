const SOUNDS = {
  flipper: "sounds/flipper_press.wav",
  launch: "sounds/ball_launch2.wav",
  bumper: "sounds/ball_hits_bumper2.mp3",
  wall: "sounds/ball_hits_wall2.wav",
};
const SOUND_GAP = 0.08;
const MUSIC_PATH = "sounds/edm.mp3";
const DEFAULT_MUSIC_VOLUME = 1.0;
const DEFAULT_SFX_VOLUME = 0.8;

export function createSoundPlayer({ isAttract = () => false, isGameOver = () => false } = {}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  const audio = new AudioCtx();
  const sfxGain = audio.createGain();
  sfxGain.connect(audio.destination);
  const soundBuffers = {};
  const lastPlayed = {};
  const musicElement = new Audio();
  musicElement.src = new URL(`../../${MUSIC_PATH}`, import.meta.url).href;
  musicElement.loop = true;
  musicElement.preload = "none";
  musicElement.volume = DEFAULT_MUSIC_VOLUME;
  let musicEnabled = true;
  let musicVolume = DEFAULT_MUSIC_VOLUME;
  let sfxEnabled = true;
  let sfxVolume = DEFAULT_SFX_VOLUME;
  let musicStartPending = false;
  let musicStartAttempt = 0;
  let userActivated = false;
  let autoplayBlocked = false;
  let pausedOutside = false;
  let musicPlaying = false;
  let isHelpOpen = () => false;

  function syncSfxGain() {
    sfxGain.gain.value = sfxEnabled ? sfxVolume : 0;
  }
  syncSfxGain();

  for (const [name, path] of Object.entries(SOUNDS)) {
    fetch(new URL(`../../${path}`, import.meta.url))
      .then(response => {
        if (!response.ok) throw new Error(`Failed to load sound ${path}: ${response.status}`);
        return response.arrayBuffer();
      })
      .then(data => audio.decodeAudioData(data))
      .then(buffer => { soundBuffers[name] = buffer; })
      .catch(error => console.error(error));
  }

  musicElement.addEventListener("error", () =>
    console.error(`Failed to load music ${MUSIC_PATH}:`, musicElement.error));
  musicElement.addEventListener("play", () => {
    if (musicElement.paused) return;
    pausedOutside = false;
    musicPlaying = true;
  });

  function pauseMusic() {
    musicStartAttempt++;
    musicStartPending = false;
    musicPlaying = false;
    musicElement.pause();
  }

  function startMusic() {
    if (musicPlaying && musicElement.paused && !musicStartPending && !document.hidden) {
      musicPlaying = false;
      pausedOutside = true;
    }
    if (!musicEnabled || autoplayBlocked || pausedOutside || isGameOver() || isHelpOpen() || document.hidden || musicElement.error || !musicElement.paused || musicStartPending) return;
    const attempt = ++musicStartAttempt;
    musicStartPending = true;
    musicPlaying = true;
    musicElement.play()
      .then(() => {
        if (attempt === musicStartAttempt) musicStartPending = false;
      })
      .catch(error => {
        if (attempt !== musicStartAttempt) return;
        musicStartPending = false;
        musicPlaying = false;
        if (error?.name === "NotAllowedError") {
          autoplayBlocked = true;
          return;
        }
        if (musicEnabled && !isHelpOpen() && !isGameOver() && error?.name !== "AbortError")
          console.error("Could not start music:", error);
      });
  }

  function syncGameState() {
    if (isGameOver()) {
      if (!musicElement.paused || musicStartPending) pauseMusic();
    } else if (!autoplayBlocked && !isHelpOpen() && !document.hidden) {
      startMusic();
      if (userActivated && audio.state === "suspended") {
        audio.resume().then(startMusic).catch(() => {});
      }
    }
  }

  function resume(event) {
    if (event?.target instanceof Element && event.target.closest("#musicToggle, #sfxToggle")) return;
    userActivated = true;
    autoplayBlocked = false;
    if (!isHelpOpen()) {
      startMusic();
      audio.resume().then(startMusic).catch(error => console.error("Could not resume audio:", error));
    }
  }

  window.addEventListener("keydown", resume, true);
  window.addEventListener("pointerdown", resume, true);
  window.addEventListener("touchend", resume, { capture: true, passive: true });
  window.addEventListener("keyup", syncGameState);
  window.addEventListener("pointerup", syncGameState);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pauseMusic();
      audio.suspend().catch(() => {});
    } else if (!isHelpOpen()) {
      if (userActivated) resume();
      else startMusic();
    }
  });

  function setMusicEnabled(enabled) {
    musicEnabled = Boolean(enabled);
    if (musicEnabled) startMusic();
    else pauseMusic();
  }

  function toggleMusic() {
    userActivated = true;
    autoplayBlocked = false;
    if (musicEnabled) {
      setMusicEnabled(false);
    } else {
      pausedOutside = false;
      setMusicEnabled(true);
      audio.resume().then(startMusic).catch(error => console.error("Could not resume audio:", error));
    }
    return musicEnabled;
  }

  function setSfxEnabled(enabled) {
    sfxEnabled = Boolean(enabled);
    syncSfxGain();
  }

  function toggleSfx() {
    userActivated = true;
    setSfxEnabled(!sfxEnabled);
    if (sfxEnabled && !isHelpOpen()) {
      audio.resume().catch(error => console.error("Could not resume audio:", error));
    }
    return sfxEnabled;
  }

  function tone(freq0, freq1, duration, type = "sine", gainPeak = 0.22, delay = 0) {
    const start = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq0, start);
    if (freq1 !== freq0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq1), start + duration);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(gainPeak, start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(g);
    g.connect(sfxGain);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  function playSynth(name) {
    if (name === "tick") {
      tone(780, 620, 0.06, "triangle", 0.22);
      return true;
    }
    if (name === "tickUrgent") {
      tone(1040, 1320, 0.08, "triangle", 0.28);
      return true;
    }
    if (name === "slowMo") {
      tone(540, 140, 0.30, "sine", 0.26);
      return true;
    }
    if (name === "fastMo") {
      tone(220, 880, 0.26, "sawtooth", 0.16);
      return true;
    }
    if (name === "levelClear") {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, f, 0.16, "triangle", 0.24, i * 0.075));
      return true;
    }
    if (name === "timeUp") {
      [330, 247, 165].forEach((f, i) => tone(f, f * 0.85, 0.22, "sawtooth", 0.14, i * 0.09));
      return true;
    }
    return false;
  }

  return {
    play(name) {
      if (isAttract() && name !== "levelClear" && name !== "timeUp") return;
      if (!sfxEnabled || audio.state !== "running") return;
      if (playSynth(name)) return;
      if (!soundBuffers[name] || audio.currentTime - (lastPlayed[name] ?? -SOUND_GAP) < SOUND_GAP) return;
      lastPlayed[name] = audio.currentTime;
      const source = audio.createBufferSource();
      source.buffer = soundBuffers[name];
      source.connect(sfxGain);
      source.start();
    },
    syncGameState,
    setMusicEnabled,
    toggleMusic,
    setMusicVolume(volume) {
      musicVolume = Math.max(0, Math.min(1, Number(volume)));
      musicElement.volume = musicVolume;
    },
    setSfxEnabled,
    toggleSfx,
    setSfxVolume(volume) {
      sfxVolume = Math.max(0, Math.min(1, Number(volume)));
      syncSfxGain();
    },
    suspend() {
      pauseMusic();
      audio.suspend().catch(error => console.error("Could not suspend audio:", error));
    },
    attachHelpDialog(dialog) {
      isHelpOpen = () => dialog.open;
      dialog.addEventListener("close", resume);
    },
  };
}
