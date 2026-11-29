import { useEffect, useRef } from 'react';
import { renderOffline, Sfx } from '../audio/sfx';
import { DIFFICULTIES, isDifficulty } from '../game/difficulty';
import { Game } from '../game/Game';
import { Renderer } from '../render/Renderer';
import { CAMERA_MODES, CHASE_LEAD_FRAC, CHASE_VIEW_HALF, View, type CameraMode } from '../render/view';
import { drawHud, hudHits, hudOptions } from './hud';
import { DebugPanel, type DebugFlags } from './DebugPanel';
import { Keys } from './keys';
import { blockBrowserZoom } from './noZoom';
import { dismissInstall, initInstall, install, startInstall } from './install';
import { isTouchDevice, TouchControls } from './touch';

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
    const view = new View(renderer);
    const game = new Game();
    // High scores per difficulty (the first build kept one score: it counts as medium).
    for (const d of DIFFICULTIES) {
      const legacy = d === 'medium' ? localStorage.getItem(HISCORE_KEY) : null;
      game.hiscores[d] = Number(localStorage.getItem(`${HISCORE_KEY}.${d}`) ?? legacy ?? 0) || 0;
    }
    const savedDifficulty = localStorage.getItem(DIFFICULTY_KEY);
    if (isDifficulty(savedDifficulty)) game.difficulty = savedDifficulty;
    /** What's in localStorage, so the loop doesn't read it back every frame. */
    let savedDiff: string | null = savedDifficulty;
    const sfx = new Sfx();
    sfx.muted = localStorage.getItem('skyguard.muted') === '1';
    const keys = new Keys();
    keys.onAny = () => sfx.unlock();

    // Phones: on-screen controls, audio unlocked by the first tap, and the HUD's touch wording.
    const stage = canvas.parentElement!;
    let touch: TouchControls | null = null;
    const toggleSound = () => {
      sfx.muted = !sfx.muted;
      localStorage.setItem('skyguard.muted', sfx.muted ? '1' : '0');
      return !sfx.muted;
    };
    const enableTouch = () => {
      if (touch) return;
      touch = new TouchControls(stage, keys);
      hudOptions.touch = true;
    };
    if (isTouchDevice()) enableTouch();
    const unlock = () => sfx.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('pointerup', unlock);
    window.addEventListener('touchend', unlock);
    const onTouchStart = () => enableTouch();
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    const noMenu = (e: Event) => e.preventDefault();
    window.addEventListener('contextmenu', noMenu);
    const stopInstall = initInstall();
    const stopZoomBlock = blockBrowserZoom();
    /** Taps on the canvas: menus, title picker, resume (and the install offer, by mouse too). */
    const onStageTap = (e: PointerEvent) => {
      if (e.target !== stage.querySelector('.stage__gl') && e.target !== stage) return;
      if (hudOptions.portrait) return;
      const rect = hud.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * hud.width;
      const y = ((e.clientY - rect.top) / rect.height) * hud.height;
      if (game.phase === 'title') {
        if (install.showHelp) {
          install.showHelp = false;
          return;
        }
        for (const h of hudHits) {
          if (x < h.x || y < h.y || x > h.x + h.w || y > h.y + h.h) continue;
          if (h.id === 'install') return startInstall();
          if (h.id === 'installX') return dismissInstall();
        }
      }
      if (paused) {
        // The pause menu's buttons (tap or click). Taps elsewhere do nothing, so a stray thumb
        // doesn't throw you back into the game.
        for (const h of hudHits) {
          if (x < h.x || y < h.y || x > h.x + h.w || y > h.y + h.h) continue;
          if (h.id === 'resume') paused = false;
          else if (h.id === 'sound') toggleSound();
          else if (h.id === 'camera') cycleCamera();
        }
        return;
      }
      if (!hudOptions.touch) return;
      if (game.phase === 'title') {
        for (const h of hudHits) {
          if (x < h.x || y < h.y || x > h.x + h.w || y > h.y + h.h) continue;
          if (h.id === 'start') {
            goFullscreen();
            keys.press('start');
          } else if (isDifficulty(h.id)) game.setDifficulty(h.id);
        }
      } else if (game.phase === 'over') keys.press('start');
    };
    stage.addEventListener('pointerdown', onStageTap);
    /** Android: go fullscreen and hold landscape once a game starts (iOS ignores both). */
    const goFullscreen = () => {
      const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
      if (document.fullscreenElement) return;
      const p = el.requestFullscreen?.({ navigationUI: 'hide' }) ?? el.webkitRequestFullscreen?.();
      Promise.resolve(p)
        .then(() =>
          (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.(
            'landscape',
          ),
        )
        .catch(() => {});
    };
    // iOS: play through the ringer switch like a game, not like a notification sound.
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = 'playback';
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
    /** Side → chase → cockpit (C / V, or the pause menu); the pick is remembered. */
    const cycleCamera = () => {
      view.mode = CAMERA_MODES[(CAMERA_MODES.indexOf(view.mode) + 1) % CAMERA_MODES.length];
      localStorage.setItem(CAMERA_KEY, view.mode);
      syncView();
    };
    /** `?debug`: freeze the simulation but keep rendering (for screenshots). */
    const debug: DebugFlags = { freeze: false };
    let panel: DebugPanel | null = null;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      renderer.resize(window.innerWidth, window.innerHeight, dpr);
      hud.width = renderer.lw;
      hud.height = renderer.lh;
      // Both canvases are low-res; the page blows them up by a whole number of device pixels,
      // centred (the image overshoots the window by < 1 pixel block).
      const w = (renderer.lw * renderer.scale) / dpr;
      const h = (renderer.lh * renderer.scale) / dpr;
      const left = Math.floor((window.innerWidth * dpr - renderer.lw * renderer.scale) / 2) / dpr;
      const top = Math.floor((window.innerHeight * dpr - renderer.lh * renderer.scale) / 2) / dpr;
      for (const c of [canvas, hud]) {
        c.style.width = `${w}px`;
        c.style.height = `${h}px`;
        c.style.left = `${left}px`;
        c.style.top = `${top}px`;
      }
      // One HUD pixel in CSS px, and the notch insets in HUD pixels.
      const hudPx = renderer.scale / dpr;
      stage.style.setProperty('--hud-px', `${hudPx}px`);
      const probe = document.createElement('div');
      probe.style.cssText =
        'position:fixed;visibility:hidden;padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)';
      document.body.appendChild(probe);
      const cs = getComputedStyle(probe);
      hudOptions.safeL = Math.ceil(parseFloat(cs.paddingLeft) / hudPx);
      hudOptions.safeR = Math.ceil(parseFloat(cs.paddingRight) / hudPx);
      probe.remove();
      hudOptions.portrait = hudOptions.touch && window.innerHeight > window.innerWidth;
      syncView();
    };
    resize();
    window.addEventListener('resize', resize);

    // `?debug` exposes the game for poking at from the console.
    if (new URLSearchParams(location.search).has('debug')) {
      panel = new DebugPanel(game, debug, () => {
        paused = false;
      });
      Object.assign(window, {
        skyguard: { game, view, renderer, debug, renderSfx: renderOffline, hudHits },
      });
    }

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      if (keys.take('pause') && game.phase !== 'title') paused = !paused;
      if (keys.take('mute')) toggleSound();
      DIFFICULTIES.forEach((d, i) => {
        if (keys.take(`diff${i + 1}`)) game.setDifficulty(d);
      });
      if (keys.take('install') && game.phase === 'title' && install.mode !== 'none') startInstall();
      // The iOS how-to closes with any key too, and never lets Enter start the game behind it.
      if (install.showHelp && keys.take('start')) install.showHelp = false;
      if (keys.take('camera')) cycleCamera();
      hudOptions.muted = sfx.muted;
      touch?.setVisible(
        !paused &&
          !hudOptions.portrait &&
          (game.phase === 'play' || game.phase === 'waveEnd' || game.phase === 'dead'),
      );
      const running = !paused && !debug.freeze && !hudOptions.portrait;
      if (running) {
        game.update(dt, keys.read());
        const events = game.takeEvents();
        view.handle(events, game);
        sfx.handle(events);
        if (game.score > game.hiscore) {
          game.hiscore = game.score;
          localStorage.setItem(`${HISCORE_KEY}.${game.difficulty}`, String(game.hiscore));
        }
        if (savedDiff !== game.difficulty) {
          savedDiff = game.difficulty;
          localStorage.setItem(DIFFICULTY_KEY, game.difficulty);
        }
      } else {
        keys.read();
      }
      renderer.render(view.frame(game, running ? dt : 0, running || paused ? dt : 0));
      drawHud(hctx, game, view, renderer, view.terrain, paused);
      panel?.update();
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
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('pointerup', unlock);
      window.removeEventListener('touchend', unlock);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('contextmenu', noMenu);
      stage.removeEventListener('pointerdown', onStageTap);
      touch?.dispose();
      panel?.dispose();
      keys.dispose();
      stopInstall();
      stopZoomBlock();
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
