/**
 * "Install the app" offer. Chrome / Edge / Android hand us a `beforeinstallprompt` event we can fire
 * from our own button; iOS has no such event, so there we explain Share → Add to Home Screen. Nothing
 * is offered when already running as an installed app, or for a while after the player says no.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'skyguard.install.dismissed';
/** Ask again this long after a "not now". */
const SNOOZE_MS = 7 * 24 * 3600 * 1000;

export const install = {
  /** What we can offer: a real install prompt, iOS instructions, or nothing. */
  mode: 'none' as 'none' | 'prompt' | 'ios',
  /** The iOS how-to is open. */
  showHelp: false,
};

let deferred: BeforeInstallPromptEvent | null = null;

function standalone(): boolean {
  return (
    matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function snoozed(): boolean {
  const t = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
  return Date.now() - t < SNOOZE_MS;
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac, but a Mac has no touch screen.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function initInstall(): () => void {
  const onPrompt = (e: Event) => {
    // Keep the browser's own banner from popping up mid-game; we offer it on the title screen.
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    if (!standalone() && !snoozed()) install.mode = 'prompt';
  };
  const onInstalled = () => {
    deferred = null;
    install.mode = 'none';
    install.showHelp = false;
  };
  window.addEventListener('beforeinstallprompt', onPrompt);
  window.addEventListener('appinstalled', onInstalled);
  if (isIos() && !standalone() && !snoozed()) install.mode = 'ios';
  return () => {
    window.removeEventListener('beforeinstallprompt', onPrompt);
    window.removeEventListener('appinstalled', onInstalled);
  };
}

/** The INSTALL button: the browser's install dialog, or the iOS how-to. */
export function startInstall(): void {
  if (install.mode === 'ios') {
    install.showHelp = true;
    return;
  }
  const e = deferred;
  if (!e) return;
  deferred = null;
  void e.prompt().then(() =>
    e.userChoice.then((c) => {
      if (c.outcome === 'accepted') install.mode = 'none';
      else dismissInstall();
    }),
  );
}

/** "Not now": hide the offer for a week. */
export function dismissInstall(): void {
  install.mode = 'none';
  install.showHelp = false;
  localStorage.setItem(DISMISS_KEY, String(Date.now()));
}
