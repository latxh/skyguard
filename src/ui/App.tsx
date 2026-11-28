import { useEffect, useRef } from 'react';
import { Sfx } from '../audio/sfx';
import { Game } from '../game/Game';
import { Terrain } from '../game/terrain';
import { Renderer } from '../render/Renderer';
import { CHASE_LEAD_FRAC, CHASE_VIEW_HALF, View, type CameraMode } from '../render/view';
import { drawHud } from './hud';
import { chaseInput, Keys } from './keys';

const HISCORE_KEY = 'skyguard.hiscore.v1';
const CAMERA_KEY = 'skyguard.camera';

/** Hosts the WebGL canvas + the pixel HUD overlay and runs the game loop. */
export function App() {
  const glRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLCanvasElement>(null);
  const errRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = glRef.current!;
    const hud = hudRef.current!;
    let renderer: Renderer;
    try {
      renderer = new Renderer(canvas);
    } catch (e) {
      errRef.current!.textContent = `Skyguard needs WebGL2. ${(e as Error).message}`;
      return;
    }
    const terrain = new Terrain();
    const view = new View(renderer, terrain);
    const game = new Game();
    game.hiscore = Number(localStorage.getItem(HISCORE_KEY) ?? 0) || 0;
    const sfx = new Sfx();
    sfx.muted = localStorage.getItem('skyguard.muted') === '1';
    const keys = new Keys();
    keys.onAny = () => sfx.unlock();
    const hctx = hud.getContext('2d')!;
    let paused = false;
    view.mode = (localStorage.getItem(CAMERA_KEY) as CameraMode) === 'chase' ? 'chase' : 'side';
    /** The rules' notion of "on screen" follows the camera. */
    const syncView = () => {
      const chase = view.mode === 'chase';
      game.viewHalf = chase ? CHASE_VIEW_HALF : renderer.viewHalf;
      game.leadFrac = chase ? CHASE_LEAD_FRAC : 0.42;
    };
    /** `?debug`: freeze the simulation but keep rendering (for screenshots). */
    const debug = { freeze: false };

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      renderer.resize(window.innerWidth, window.innerHeight, dpr);
      hud.width = renderer.lw;
      hud.height = renderer.lh;
      // Line the overlay up with the blown-up image (it overshoots the window by < 1 pixel block).
      const w = (renderer.lw * renderer.scale) / dpr;
      const h = (renderer.lh * renderer.scale) / dpr;
      hud.style.width = `${w}px`;
      hud.style.height = `${h}px`;
      hud.style.left = `${Math.floor((window.innerWidth * dpr - renderer.lw * renderer.scale) / 2) / dpr}px`;
      hud.style.top = `${Math.floor((window.innerHeight * dpr - renderer.lh * renderer.scale) / 2) / dpr}px`;
      syncView();
    };
    resize();
    window.addEventListener('resize', resize);

    // `?debug` exposes the game for poking at from the console.
    if (new URLSearchParams(location.search).has('debug')) {
      Object.assign(window, { skyguard: { game, view, renderer, terrain, debug } });
    }

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (keys.take('pause') && game.phase !== 'title') paused = !paused;
      if (keys.take('mute')) {
        sfx.muted = !sfx.muted;
        localStorage.setItem('skyguard.muted', sfx.muted ? '1' : '0');
      }
      if (keys.take('camera')) {
        view.mode = view.mode === 'chase' ? 'side' : 'chase';
        localStorage.setItem(CAMERA_KEY, view.mode);
        syncView();
      }
      const running = !paused && !debug.freeze;
      // Always drain the tap so a stale press can't flip the ship later.
      const reverse = keys.take('left');
      if (running) {
        const raw = keys.read();
        game.update(
          dt,
          view.mode === 'chase' && game.phase !== 'title' ? chaseInput(raw, game.ship, reverse) : raw,
        );
        const events = game.takeEvents();
        view.handle(events, game);
        sfx.handle(events);
        if (game.score > game.hiscore) {
          game.hiscore = game.score;
          localStorage.setItem(HISCORE_KEY, String(game.hiscore));
        }
      } else {
        keys.read();
      }
      renderer.render(view.frame(game, running ? dt : 0));
      drawHud(hctx, game, view, renderer, terrain, paused);
    };
    raf = requestAnimationFrame(loop);

    const onVisibility = () => {
      if (document.hidden && game.phase === 'play') paused = true;
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      keys.dispose();
    };
  }, []);

  return (
    <div className="stage">
      <canvas ref={glRef} className="stage__gl" />
      <canvas ref={hudRef} className="stage__hud" />
      <div ref={errRef} className="stage__error" />
    </div>
  );
}
