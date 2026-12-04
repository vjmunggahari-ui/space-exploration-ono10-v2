// input.js — keyboard and mouse, nothing else. Keys are read as a held set
// each frame so thrust feels analogue; Space queues one scan pulse; a
// click drops a nav marker on the sector map; Enter starts or restarts.
export function createInput(canvas, hooks) {
  const keys = new Set();
  const input = {
    keys,
    mouse: { x: 0, y: 0, inside: false },
    scanQueued: false,
  };

  function thrustVector() {
    let x = 0;
    let y = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    return { x, y };
  }

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
    if (event.code === 'Space' && !event.repeat) input.scanQueued = true;
    if (event.code === 'Enter' && !event.repeat && hooks.onEnter) hooks.onEnter();
    keys.add(event.code);
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    input.mouse.x = event.clientX - rect.left;
    input.mouse.y = event.clientY - rect.top;
    input.mouse.inside = true;
  }

  function onClick(event) {
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    if (hooks.onNavClick) hooks.onNavClick(x, y);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('click', onClick);

  input.thrustVector = thrustVector;
  input.consumeScan = function consumeScan() {
    const queued = input.scanQueued;
    input.scanQueued = false;
    return queued;
  };
  return input;
}
