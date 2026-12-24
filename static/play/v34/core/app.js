import {poll} from './input.js';
import {connectTick, discoverTick} from './calibrate.js';
import {summaryTick, pauseTick} from './menus.js';

// game: {id, actions, cta, confirm(): Binding, start(welcome), play(), pauseItems: [label, fn][], resumed?(), recap?(): html, pauseNote?(): html,
//        asks?: true to skip the press-every-button screen and ask for controls in the game, redo?(): set the controls up again,
//        summary?: {eyebrow, title}, go?(): Binding that leaves the summary (confirm by default),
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
