import type { GamepadInputState } from './gamepadTypes';

export interface DeviceSettings {
  keyboardLayout?: import('./keyboardLayout').KeyboardLayoutId;
  trackpadEnabled?: boolean;
  tabletMode?: 'auto' | 'mouse' | 'tablet';
  whiteKeyboard?: boolean;
  hoverFadeMode?: 'off' | 'ctrl' | 'hover' | 'locked';
}

export interface DeviceTarget {
  setTrackpad(enabled: boolean): void;
  setTabletActive(active: boolean): void;
  setGamepadActive(active: boolean): void;
  onGamepadState(state: GamepadInputState): void;
}

/** A tablet overrides the touchpad. Retired gamepad preferences cannot override typing. */
export function applyDeviceSettings(target: DeviceTarget, settings: DeviceSettings,
  detected = { tablet: false }): void {
  const tablet = settings.tabletMode === 'tablet' ||
    (settings.tabletMode === 'auto' && detected.tablet);
  target.setTrackpad(settings.trackpadEnabled === true && !tablet);
  target.setTabletActive(tablet);
  target.setGamepadActive(false);
}

export function syncDeviceControls(settings: DeviceSettings): void {
  document.querySelectorAll('[data-mac-finish]').forEach(el=>el.classList.remove('hidden'));
  const values: Record<string, string> = {
    tabletmode: settings.tabletMode ?? 'mouse',
    hoverfade: settings.hoverFadeMode === 'locked' ? 'locked' : settings.hoverFadeMode === 'hover' ? 'hover' : 'off',
    finish: settings.whiteKeyboard ? 'white' : 'black',
  };
  for (const [attr, value] of Object.entries(values)) {
    document.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach(button => {
      const active = button.getAttribute(`data-${attr}`) === value;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
  }
}

export function deviceSettingsPatch(target: HTMLElement): DeviceSettings | null {
  const d = target.dataset;
  if (d.tabletmode === 'auto' || d.tabletmode === 'mouse' || d.tabletmode === 'tablet')
    return { tabletMode: d.tabletmode };
  if (d.hoverfade === 'off' || d.hoverfade === 'hover' || d.hoverfade === 'locked')
    return { hoverFadeMode: d.hoverfade };
  if (d.finish === 'white' || d.finish === 'black') return { whiteKeyboard: d.finish === 'white' };
  return null;
}

export function hoverFadeActive(mode: DeviceSettings['hoverFadeMode'], inside: boolean,
  locked: boolean, recoveryOverride: boolean, interacting: boolean): boolean {
  if (recoveryOverride) return false;
  if (!inside || interacting) return false;
  return mode === 'hover' || (mode === 'locked' && locked);
}
