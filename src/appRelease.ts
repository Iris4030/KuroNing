import { version } from '../package.json';

export const APP_VERSION = version;
export const MY_RELEASES_URL = 'https://github.com/Iris4030/KuroNing/releases/latest';

export function ownReleasePage(url?: string | null): string {
  try {
    const parsed = new URL(url ?? '');
    if (parsed.origin === 'https://github.com' &&
      /^\/Iris4030\/KuroNing\/releases(?:\/|$)/i.test(parsed.pathname)) return parsed.href;
  } catch { /* Use this fork's download page. */ }
  return MY_RELEASES_URL;
}
