const DEFAULTS = {
  angle: 0.10,
  arms: 4.0,
  strength: 0.55,
  repeat: 5.0,
  frameScale: 0.52,
  pivotX: 0.5,
  pivotY: 0.5,
};

export function installEscherControls() {
  const params = { ...DEFAULTS, enabled: true };
  const panel = document.getElementById("escherControls");
  const inputs = panel.querySelectorAll('input[type="range"]');

  inputs.forEach(input => {
    input.addEventListener("input", () => {
      params[input.id] = Number(input.value);
      input.nextElementSibling.textContent = Number(input.value).toFixed(2);
    });
  });
  document.getElementById("escherReset").addEventListener("click", event => {
    Object.assign(params, DEFAULTS);
    inputs.forEach(input => {
      input.value = DEFAULTS[input.id];
      input.nextElementSibling.textContent = Number(input.value).toFixed(2);
    });
    event.target.blur();
  });
  return { params };
}
