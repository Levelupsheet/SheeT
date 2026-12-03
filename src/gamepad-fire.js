// Browser-standard controller mapping: south face button (A/Cross),
// right shoulder, or right trigger. One shot per press; no OS volume keys.
export function createGamepadFire() {
  let held = new Set();
  return {
    poll(gamepads) {
      const next = new Set();
      for (const pad of gamepads) {
        if (!pad?.connected || pad.mapping !== 'standard') continue;
        for (const button of [0,5,7]) {
          if (pad.buttons[button]?.pressed) next.add(pad.index + ':' + button);
        }
      }
      const fire = [...next].some(key => !held.has(key));
      held = next;
      return fire;
    },
    reset() { held.clear(); }
  };
}
