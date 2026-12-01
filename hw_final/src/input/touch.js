function findTouch(touchList, id) {
  for (let i = 0; i < touchList.length; i++) {
    if (touchList[i].identifier === id) return touchList[i];
  }
  return null;
}

function holdControl(element, onChange) {
  const fingers = new Set();
  element.addEventListener("touchstart", event => {
    event.preventDefault();
    for (let i = 0; i < event.changedTouches.length; i++) {
      if (fingers.size === 0) {
        onChange(true);
        element.classList.add("down");
      }
      fingers.add(event.changedTouches[i].identifier);
    }
  }, { passive: false });

  element.addEventListener("touchmove", event => {
    event.preventDefault();
  }, { passive: false });

  const release = event => {
    event.preventDefault();
    for (let i = 0; i < event.changedTouches.length; i++) {
      if (!fingers.delete(event.changedTouches[i].identifier) || fingers.size > 0) continue;
      onChange(false);
      element.classList.remove("down");
    }
  };
  element.addEventListener("touchend", release, { passive: false });
  element.addEventListener("touchcancel", release, { passive: false });

  return () => {
    fingers.clear();
    element.classList.remove("down");
  };
}

function tiltStickControl(element, knob, onChange) {
  const DEADZONE = 0.08;
  let activeId = null;

  function apply(clientX, clientY) {
    const rect = element.getBoundingClientRect();
    const knobSize = knob.offsetWidth || rect.width * 0.46;
    const maxTravel = Math.max(12, (rect.width - knobSize) * 0.5 - 2);
    const inputRadius = Math.max(maxTravel, rect.width * 0.31);
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const distance = Math.hypot(dx, dy);
    const clamped = Math.min(distance, maxTravel);
    const kx = distance > 0 ? (dx / distance) * clamped : 0;
    const ky = distance > 0 ? (dy / distance) * clamped : 0;
    knob.style.transform = `translate(${kx.toFixed(1)}px, ${ky.toFixed(1)}px)`;

    const raw = Math.min(1, distance / inputRadius);
    const magnitude = raw <= DEADZONE ? 0 : (raw - DEADZONE) / (1 - DEADZONE);
    const ux = distance > 0 ? (dx / distance) * magnitude : 0;
    const uy = distance > 0 ? (-dy / distance) * magnitude : 0;
    onChange(ux, uy);
  }

  function reset() {
    activeId = null;
    element.classList.remove("down");
    knob.style.transform = "";
    onChange(0, 0);
  }

  element.addEventListener("touchstart", event => {
    event.preventDefault();
    if (activeId !== null) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    activeId = touch.identifier;
    element.classList.add("down");
    apply(touch.clientX, touch.clientY);
  }, { passive: false });
  element.addEventListener("touchmove", event => {
    event.preventDefault();
    if (activeId === null) return;
    const touch = findTouch(event.changedTouches, activeId);
    if (touch) apply(touch.clientX, touch.clientY);
  }, { passive: false });

  const release = event => {
    event.preventDefault();
    if (activeId === null) return;
    if (findTouch(event.changedTouches, activeId)) reset();
  };
  element.addEventListener("touchend", release, { passive: false });
  element.addEventListener("touchcancel", release, { passive: false });
  return reset;
}

export function installTouchControls({ game, setFlipper, setPlunger, setTiltStick, setTouchMode }) {
  const touchRoot = document.getElementById("touch");
  const flipperControl = index => down => {
    setFlipper(index, down);
    if (down) navigator.vibrate?.(8);
  };
  const cancelLeft = holdControl(document.getElementById("touchLeft"), flipperControl(0));
  const cancelRight = holdControl(document.getElementById("touchRight"), flipperControl(1));
  const cancelLaunch = holdControl(document.getElementById("touchLaunch"), setPlunger);
  const resetTilt = tiltStickControl(
    document.getElementById("touchTilt"),
    document.getElementById("touchTiltKnob"),
    setTiltStick,
  );

  let touchPlaying = null;
  function sync() {
    const playing = game.state === "play";
    if (playing === touchPlaying) return;
    touchPlaying = playing;
    touchRoot.classList.toggle("playing", playing);
    if (playing) cancelLaunch();
    else resetTilt();
  }

  function reset() {
    cancelLeft();
    cancelRight();
    cancelLaunch();
    resetTilt();
  }

  const preventTouch = event => event.preventDefault();
  touchRoot.addEventListener("touchstart", preventTouch, { passive: false });
  touchRoot.addEventListener("touchmove", preventTouch, { passive: false });
  touchRoot.addEventListener("touchend", preventTouch, { passive: false });
  for (const name of ["gesturestart", "gesturechange", "gestureend"]) {
    document.addEventListener(name, preventTouch, { passive: false });
  }
  document.addEventListener("dblclick", preventTouch);

  window.addEventListener("touchstart", () => setTouchMode(true), { capture: true, passive: true });
  window.addEventListener("pointerdown", event => {
    if (event.pointerType === "touch") setTouchMode(true);
    else if (event.pointerType === "mouse") setTouchMode(false);
  }, true);
  window.addEventListener("contextmenu", preventTouch);
  return { reset, sync, resetTilt };
}
