import type { CountdownMode, CountdownPhase } from './countdownTimer';
import type { WaterReminder } from './waterReminder';

export type WaterSettingsState = ReturnType<WaterReminder['snapshot']>;
export type WaterSettingsAction =
  | { type: 'enabled'; value: boolean }
  | { type: 'interval'; minutes: number }
  | { type: 'drank' | 'snooze' | 'test' };

export type ClockSettingsAction =
  | { type: 'toggle' | 'reset' | 'test' | 'stop-sound' }
  | { type: 'enabled'; value: boolean }
  | { type: 'mode'; value: CountdownMode }
  | { type: 'duration'; minutes: number }
  | { type: 'volume'; value: number }
  | { type: 'reload-sound'; expectedName: string };

export type BoyToolsAction = ClockSettingsAction
  | { type: 'get-state' }
  | { type: 'water'; action: WaterSettingsAction }
  | { type: 'sunflower-enabled'; value: boolean }
  | { type: 'count-position'; value: 'below' | 'bubble' };

export interface ClockSettingsState {
  mode: CountdownMode;
  visible: boolean;
  enabled: boolean;
  phase: CountdownPhase;
  label: string;
  minutes: number;
  volume: number;
  audioName: string;
  status: string;
}

export interface BoyToolsState extends ClockSettingsState {
  available: boolean;
  sunflowerEnabled: boolean;
  countPosition: 'below' | 'bubble';
  water: WaterSettingsState;
}
