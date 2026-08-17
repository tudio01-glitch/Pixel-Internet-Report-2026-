/**
 * cameraPan() = f(travelDirection, localProgress).
 *
 * Source B moved a whole 3D world past a fixed camera; there is no world to move
 * now, so what is left is the part that was doing the communicating — the stage
 * drifts along the beat's own direction as the transition runs, and settles when
 * the beat locks. Transform only, on the compositor, outside the canvas.
 *
 * Pure, and the same on the way back: the pan is read from the beat coordinate,
 * never accumulated.
 */

import { easeInOutQuad } from '../engine/easing.js';

/** How much of a move's viewport-unit offset the stage actually travels. */
const PAN_SHARE = 0.12;

/**
 * @param {object} state the director's published state
 * @returns {{x:number, y:number, scale:number}} in CSS pixels / unitless scale
 */
export function cameraPanAt(state) {
  const { travelDirection: dir, travelDolly: dolly, phase, travelT } = state;
  // 1 → 0 across the travel: the stage arrives with the beat and stops
  const k = phase === 'travel' ? 1 - easeInOutQuad(travelT) : 0;
  return {
    x: dir.x * PAN_SHARE * k * window.innerWidth,
    y: -dir.y * PAN_SHARE * k * window.innerHeight,
    // a beat parked `dolly` screens deep renders at dist/(dist − dolly·dist)
    scale: 1 / (1 - dolly * PAN_SHARE * k),
  };
}

/** Write the pan onto an element. RTL-safe: this is visual travel, not reading order. */
export function applyCameraPan(el, pan) {
  if (!el) return;
  el.style.transform =
    `translate3d(${pan.x.toFixed(2)}px, ${pan.y.toFixed(2)}px, 0) scale(${pan.scale.toFixed(4)})`;
}
