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

export function installTouchControls({
  game, setFlipper, setPlunger, setTiltStick, setTouchMode, getViewField, setViewField,
}) {
  const touchRoot = document.getElementById("touch");
  const leftZone = document.getElementById("touchLeft");
  const rightZone = document.getElementById("touchRight");
  const leftPad = leftZone.querySelector(".pad");
  const flipperControl = index => down => {
    setFlipper(index, down);
    if (down) navigator.vibrate?.(8);
  };
  const cancelLeft = holdControl(leftZone, flipperControl(0));
  const cancelRight = holdControl(rightZone, flipperControl(1));
  const cancelLaunch = holdControl(document.getElementById("touchLaunch"), setPlunger);
  const resetTilt = tiltStickControl(
    document.getElementById("touchTilt"),
    document.getElementById("touchTiltKnob"),
    setTiltStick,
  );

  const DRAG_THRESHOLD = 18;
  const STEP_PX = 56;
  let dragId = null;
  let dragStartY = 0;
  let dragLastY = 0;
  let draggingView = false;

  const upperViewerTouch = touch => {
    const padTop = leftPad?.getBoundingClientRect().top || window.innerHeight - 140;
    return touch.clientY < padTop - 16;
  };

  touchRoot.addEventListener("touchstart", event => {
    if (dragId !== null || !setViewField) return;
    if (event.target !== leftZone && event.target !== rightZone) return;
    const touch = event.changedTouches[0];
    if (!touch || !upperViewerTouch(touch)) return;
    dragId = touch.identifier;
    dragStartY = touch.clientY;
    dragLastY = touch.clientY;
    draggingView = false;
  }, { capture: true, passive: true });

  touchRoot.addEventListener("touchmove", event => {
    if (dragId === null) return;
    const touch = findTouch(event.changedTouches, dragId);
    if (!touch) return;
    if (!draggingView && Math.abs(touch.clientY - dragStartY) >= DRAG_THRESHOLD) {
      draggingView = true;
      cancelLeft();
      cancelRight();
      setFlipper(0, false);
      setFlipper(1, false);
      dragLastY = touch.clientY;
    }
    if (!draggingView) return;
    let dy = touch.clientY - dragLastY;
    while (Math.abs(dy) >= STEP_PX) {
      const cur = getViewField?.() ?? -1;
      const base = cur < 0 ? game.field : cur;
      if (dy > 0) {
        setViewField(Math.min(2, base + 1));
        dragLastY += STEP_PX;
      } else {
        setViewField(cur <= 0 ? -1 : cur - 1);
        dragLastY -= STEP_PX;
      }
      dy = touch.clientY - dragLastY;
    }
  }, { capture: true, passive: true });

  const endViewDrag = event => {
    if (dragId === null) return;
    if (!findTouch(event.changedTouches, dragId)) return;
    dragId = null;
    draggingView = false;
  };
  touchRoot.addEventListener("touchend", endViewDrag, { capture: true, passive: true });
  touchRoot.addEventListener("touchcancel", endViewDrag, { capture: true, passive: true });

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
    dragId = null;
    draggingView = false;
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
