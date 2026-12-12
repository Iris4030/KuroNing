import { isTauri } from '@tauri-apps/api/core';

export type BrowserPreviewPlatform = 'macos' | 'windows';

/** Platform selection only affects explicitly enabled browser previews. */
export function browserPreviewPlatform(): BrowserPreviewPlatform | null {
  if (typeof window === 'undefined' || typeof location === 'undefined') return null;
  if (isTauri() || !(import.meta.env.DEV || import.meta.env.MODE === 'web-review')) return null;
  const params = new URLSearchParams(location.search);
  if (!params.has('boyToolsPreview')) return null;
  const platform = params.get('previewPlatform') ?? params.get('shortcutPlatform');
  return platform === 'macos' || platform === 'windows' ? platform : null;
}
