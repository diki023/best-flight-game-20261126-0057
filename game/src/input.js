// Keyboard and mouse: the stick. Arrows/WASD pitch and bank, W/S throttle,
// Space airbrake, G gear, C camera, P pause, R restart, M mute, Enter start.
// The mouse steers too: its offset from the screen centre is the stick.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';
export const ACTION_GEAR = 'gear';
export const ACTION_CAMERA = 'camera';

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyR: ACTION_RESTART,
  KeyM: ACTION_MUTE,
  KeyG: ACTION_GEAR,
  KeyC: ACTION_CAMERA,
};

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { active: false, x: 0, y: 0 };
  const pressed = new Set();
  const listeners = [];

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
  }
  function onKeyUp(e) {
    keys.delete(e.code);
  }
  function onMouseMove(e) {
    const r = canvas.getBoundingClientRect();
    mouse.active = true;
    mouse.x = (e.clientX - r.left) / r.width - 0.5;
    mouse.y = (e.clientY - r.top) / r.height - 0.5;
  }
  function onMouseLeave() {
    mouse.active = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mouseleave', onMouseLeave);
  listeners.push(
    () => window.removeEventListener('keydown', onKeyDown),
    () => window.removeEventListener('keyup', onKeyUp),
    () => canvas.removeEventListener('mousemove', onMouseMove),
    () => canvas.removeEventListener('mouseleave', onMouseLeave),
  );

  function axis(neg, pos) {
    return (keys.has(pos) ? 1 : 0) - (keys.has(neg) ? 1 : 0);
  }

  return {
    // Read the stick once a frame; actions are consumed, axes are live.
    read() {
      let pitch = axis('ArrowDown', 'ArrowUp');
      let roll = axis('ArrowLeft', 'ArrowRight');
      let throttle = axis('KeyS', 'KeyW');
      if (mouse.active) {
        const dead = 0.04;
        const mx = Math.abs(mouse.x) > dead ? mouse.x : 0;
        const my = Math.abs(mouse.y) > dead ? mouse.y : 0;
        if (mx !== 0) roll = Math.max(-1, Math.min(1, mx * 2.4));
        if (my !== 0) pitch = Math.max(-1, Math.min(1, -my * 2.4));
      }
      const actions = new Set();
      for (const code of pressed) {
        if (KEY_ACTIONS[code]) actions.add(KEY_ACTIONS[code]);
      }
      pressed.clear();
      return {
        pitch,
        roll,
        throttle,
        brake: keys.has('Space'),
        gear: actions.has(ACTION_GEAR),
        actions,
      };
    },
    destroy() {
      listeners.forEach((fn) => fn());
    },
  };
}
