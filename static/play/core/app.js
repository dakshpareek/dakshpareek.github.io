import {poll} from './input.js';
import {connectTick, discoverTick} from './calibrate.js';
import {summaryTick, pauseTick} from './menus.js';

// game: {id, actions, cta, confirm(): Binding, start(welcome), play(), pauseItems: [label, fn][], resumed?(), recap?(): html, pauseNote?(): html,
//        modes: {[mode]: tick(dt)}, draw(t, dt)}
export const app = {mode: 'connect', pausedMode: null, game: null, profile: null, entry: null};

export function boot(game){
  app.game = game;
  const ticks = {connect: connectTick, discover: discoverTick, summary: summaryTick, pause: pauseTick, ...game.modes};
  let last = performance.now();
  function frame(t){
    const dt = Math.min(.033, (t - last) / 1000); last = t;
    poll();
    ticks[app.mode](dt);
    game.draw(t, dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
