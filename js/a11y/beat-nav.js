/**
 * Manual controls — source B's rail nav, kept whole because it was already the
 * right answer: real <button>s, so keyboard and screen readers get the same
 * navigation the pointer does, and every beat is reachable without scrolling
 * (brief §7).
 *
 * Arrow keys follow the reading direction: in RTL, ArrowLeft is the next point.
 * Focus never enters the canvas — the canvas is aria-hidden and has no tabstop.
 */

import { beatOfPoint } from '../systems/points.js';

export function createBeatNav({ director, findings }) {
  const root = document.getElementById('beat-nav');
  const dots = document.getElementById('beat-nav-dots');
  const prev = document.getElementById('beat-nav-prev');
  const next = document.getElementById('beat-nav-next');
  if (!root || !dots) return { setBeat() {}, destroy() {} };

  const listeners = [];
  const on = (target, ev, fn, opts) => {
    target.addEventListener(ev, fn, opts);
    listeners.push([target, ev, fn]);
  };

  const last = director.plan.beats.length - 1;
  let current = 0;

  const buttons = findings.map((f, i) => {
    const li = document.createElement('li');
    li.className = 'beat-nav-dot';
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-label', `${f.title} — ${f.stat} ${f.unit}`);
    on(b, 'click', () => director.scrollToBeat(beatOfPoint(i)));
    const tip = document.createElement('span');
    tip.className = 'beat-nav-tip';
    tip.setAttribute('aria-hidden', 'true');
    tip.innerHTML = `<b>${f.word}</b>${f.title}`;
    li.append(b, tip);
    dots.appendChild(li);
    return b;
  });

  on(prev, 'click', () => director.scrollToBeat(current - 1));
  on(next, 'click', () => director.scrollToBeat(current + 1));

  on(window, 'keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); director.scrollToBeat(current + 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); director.scrollToBeat(current - 1); }
  });

  return {
    setBeat(index) {
      if (index === current) return;
      current = index;
      if (prev) prev.disabled = index <= 0;
      if (next) next.disabled = index >= last;
      buttons.forEach((b, i) => {
        b.setAttribute('aria-current', String(beatOfPoint(i) === index));
      });
    },
    destroy() {
      listeners.forEach(([t, ev, fn]) => t.removeEventListener(ev, fn));
      listeners.length = 0;
      dots.replaceChildren();
    },
  };
}
