import { version } from '../package.json';

export const APP_VERSION = version;
export const MY_RELEASES_URL = 'https://github.com/Iris4030/KuroNing/releases/latest';
export const DOWNLOAD_PAGE_URL = 'https://weibo.com/u/6406096528';
export const AUTHOR_PAGE_URL = 'https://xhslink.com/o/AcIg17z9tsg';
const RELEASE_TAG = /^withning-v(\d+\.\d+\.\d+)$/i;

export interface ReleaseVersionInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
}

/** Match the native updater's version comparison without fetching any installer. */
export function isNewerVersion(latest: string, current: string): boolean {
  const parts = (version: string) => version.trim().replace(/^[vV]+/, '').split('-')[0]
    .split('.').slice(0, 3).map(part => /^\d+$/.test(part) ? Number(part) : 0);
  const a = parts(latest), b = parts(current);
  for (let i = 0; i < 3; i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference) return difference > 0;
  }
  return false;
}

/** Browser review uses the same release source as the app; this only reads metadata. */
export async function checkLatestReleaseVersion(): Promise<ReleaseVersionInfo> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch('https://api.github.com/repos/Iris4030/KuroNing/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Version check failed: HTTP ${response.status}`);
    const release = await response.json();
    if (typeof release.tag_name !== 'string') throw new Error('Version check returned an invalid release tag');
    // Versions before WithNing have their own numbering.
    const latestVersion = RELEASE_TAG.exec(release.tag_name)?.[1] ?? APP_VERSION;
    return { currentVersion: APP_VERSION, latestVersion, hasUpdate: isNewerVersion(latestVersion, APP_VERSION) };
  } finally {
    clearTimeout(timeout);
  }
}

export function ownReleasePage(url?: string | null): string {
  try {
    const parsed = new URL(url ?? '');
    if (parsed.origin === 'https://github.com' &&
      /^\/Iris4030\/KuroNing\/releases(?:\/|$)/i.test(parsed.pathname)) return parsed.href;
  } catch { /* Use this fork's download page. */ }
  return MY_RELEASES_URL;
}
