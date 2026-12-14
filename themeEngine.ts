import { AppIconTheme, AppSettings } from './timeTracking';

export const ICON_ASSETS: Record<
  AppIconTheme,
  { icon32: string; icon180: string; icon192: string; icon512: string }
> = {
  blue: {
    icon32: '/favicon_32.png',
    icon180: '/favicon_180.png',
    icon192: '/favicon_192.png',
    icon512: '/favicon_512.png',
  },
  rose: {
    icon32: '/favicon_rose_32.png',
    icon180: '/favicon_rose_180.png',
    icon192: '/favicon_rose_192.png',
    icon512: '/favicon_rose_512.png',
  },
};

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = s / 100;
  const lig = l / 100;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const color = lig - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function applyThemeToDocument(settings: AppSettings, isStartOrWatch: boolean): void {
  const root = document.documentElement;
  const clampedL = Math.min(66, Math.max(28, settings.appLightness));
  const clampedAsym = Math.min(100, Math.max(0, settings.appAsymIntensity));

  root.setAttribute('data-style', settings.appStyleMode);
  root.style.setProperty('--hue', String(settings.appHue));
  root.style.setProperty('--lightness', `${clampedL}%`);
  root.style.setProperty('--asym-intensity', (clampedAsym / 100).toFixed(3));

  const bgOklch = `oklch(96% 0.028 ${((settings.appHue + 120) % 360 + 360) % 360}deg)`;
  root.style.backgroundColor = bgOklch;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute(
      'content',
      isStartOrWatch ? hslToHex(settings.appHue, 44, 22) : hslToHex(settings.appHue + 120, 42, 95)
    );
  }

  const assets = ICON_ASSETS[settings.appIconTheme] || ICON_ASSETS.blue;
  const iconLinks = document.querySelectorAll('link[rel="icon"]');
  iconLinks.forEach((el) => {
    el.setAttribute('href', assets.icon192);
  });
  const appleLink = document.querySelector('link[rel="apple-touch-icon"]');
  if (appleLink) {
    appleLink.setAttribute('href', assets.icon180);
  }
}

export function safeVibrate(pattern: number | number[]): void {
  if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // ignore
  }
}

export async function showAppNotification(
  title: string,
  body: string,
  tag: string,
  iconTheme: AppIconTheme
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') {
    return;
  }
  const icon = (ICON_ASSETS[iconTheme] || ICON_ASSETS.blue).icon192;
  const options: NotificationOptions = { body, icon, badge: icon, tag };
  try {
    if ('serviceWorker' in navigator) {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, options);
        return;
      }
    }
  } catch {
    // fallback
  }
  try {
    new Notification(title, options);
  } catch {
    // ignore
  }
}
