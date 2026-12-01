import { isTauri } from '@tauri-apps/api/core';

// Native production builds never enable the browser message bridge.
export const boyBrowserPreviewBuild = import.meta.env.DEV || import.meta.env.MODE === 'web-review';
export const isBoyBrowserPreview = () => !isTauri() && boyBrowserPreviewBuild &&
  new URLSearchParams(location.search).has('boyToolsPreview');
