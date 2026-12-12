import { invoke, isTauri } from '@tauri-apps/api/core';
import { emit, emitTo, listen } from '@tauri-apps/api/event';
import type { BoyToolsAction, BoyToolsState } from './boyToolsState';
import { isBoyBrowserPreview } from './boyBrowserPreview';

/** One desktop owner; menu windows only send actions and display its snapshots. */
export function createBoyToolsBridge() {
  if (isTauri()) return {
    send: (action: BoyToolsAction) => emitTo('main', 'kuro-boy-tools-action', action),
    publish: (state: BoyToolsState) => emit('kuro-boy-tools-state', state),
    onAction: (handler: (action: BoyToolsAction) => void) => listen<BoyToolsAction>('kuro-boy-tools-action', ev => handler(ev.payload)),
    onState: (handler: (state: BoyToolsState) => void) => listen<BoyToolsState>('kuro-boy-tools-state', ev => handler(ev.payload)),
    holdFileDialog: (open: boolean) => invoke<void>('set_menu_file_dialog', { open }),
  };
  // The local and Vercel review pages exercise the same two-window message flow.
  if (isBoyBrowserPreview()) {
    const channel = new BroadcastChannel('kuroning-boy-tools-preview:'+(new URLSearchParams(location.search).get('previewSession')??'default'));
    const on = (kind: string, handler: (payload: any) => void) => {
      const callback = (event: MessageEvent) => { if (event.data?.kind === kind) handler(event.data.payload); };
      channel.addEventListener('message', callback);
      return Promise.resolve(() => channel.removeEventListener('message', callback));
    };
    window.addEventListener('pagehide', () => channel.close());
    return {
      send: (payload: BoyToolsAction) => { channel.postMessage({ kind: 'action', payload });return Promise.resolve(); },
      publish: (payload: BoyToolsState) => { channel.postMessage({ kind: 'state', payload });return Promise.resolve(); },
      onAction: (handler: (action: BoyToolsAction) => void) => on('action', handler),
      onState: (handler: (state: BoyToolsState) => void) => on('state', handler),
      holdFileDialog: (_open: boolean) => Promise.resolve(),
    };
  }
  return null;
}
