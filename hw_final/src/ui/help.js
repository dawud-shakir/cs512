export function createHelpDialog(audio, onOpen) {
  const dialog = document.getElementById("help");
  audio.attachHelpDialog(dialog);

  function toggle() {
    if (dialog.open) dialog.close();
    else {
      onOpen?.();
      dialog.showModal();
      audio.suspend();
    }
  }

  dialog.addEventListener("click", event => {
    if (event.target === dialog) dialog.close();
  });
  document.getElementById("helpBtn").addEventListener("click", toggle);
  return { dialog, toggle };
}
