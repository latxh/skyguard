import { useEffect, useRef } from 'react';
import { renderOffline, Sfx } from '../audio/sfx';
import { DIFFICULTIES, isDifficulty } from '../game/difficulty';
import { Game } from '../game/Game';
import { Terrain } from '../game/terrain';
import { Renderer } from '../render/Renderer';
import { CAMERA_MODES, CHASE_LEAD_FRAC, CHASE_VIEW_HALF, View, type CameraMode } from '../render/view';
import { drawHud } from './hud';
import { Keys } from './keys';

const HISCORE_KEY = 'skyguard.hiscore.v1';
const DIFFICULTY_KEY = 'skyguard.difficulty.v1';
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
    // High scores per difficulty (the first build kept one score: it counts as medium).
    for (const d of DIFFICULTIES) {
      const legacy = d === 'medium' ? localStorage.getItem(HISCORE_KEY) : null;
      game.hiscores[d] = Number(localStorage.getItem(`${HISCORE_KEY}.${d}`) ?? legacy ?? 0) || 0;
    }
    const savedDifficulty = localStorage.getItem(DIFFICULTY_KEY);
    if (isDifficulty(savedDifficulty)) game.difficulty = savedDifficulty;
    const sfx = new Sfx();
    sfx.muted = localStorage.getItem('skyguard.muted') === '1';
    const keys = new Keys();
    keys.onAny = () => sfx.unlock();
    const hctx = hud.getContext('2d')!;
    let paused = false;
    const saved = localStorage.getItem(CAMERA_KEY) as CameraMode;
    view.mode = CAMERA_MODES.includes(saved) ? saved : 'side';
    /** The rules' notion of "on screen" follows the camera. */
    const syncView = () => {
      const chase = view.mode !== 'side';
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
      Object.assign(window, { skyguard: { game, view, renderer, terrain, debug, renderSfx: renderOffline } });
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
      DIFFICULTIES.forEach((d, i) => {
        if (keys.take(`diff${i + 1}`)) game.setDifficulty(d);
      });
      if (keys.take('camera')) {
        view.mode = CAMERA_MODES[(CAMERA_MODES.indexOf(view.mode) + 1) % CAMERA_MODES.length];
        localStorage.setItem(CAMERA_KEY, view.mode);
        syncView();
      }
      const running = !paused && !debug.freeze;
      if (running) {
        game.update(dt, keys.read());
        const events = game.takeEvents();
        view.handle(events, game);
        sfx.handle(events);
        if (game.score > game.hiscore) {
          game.hiscore = game.score;
          localStorage.setItem(`${HISCORE_KEY}.${game.difficulty}`, String(game.hiscore));
        }
        if (localStorage.getItem(DIFFICULTY_KEY) !== game.difficulty) {
          localStorage.setItem(DIFFICULTY_KEY, game.difficulty);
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
