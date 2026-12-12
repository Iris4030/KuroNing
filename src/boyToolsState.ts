import type { CountdownMode, CountdownPhase } from './countdownTimer';
import type { WaterReminder } from './waterReminder';
import type { WaterSoundChoice } from './waterReminderSounds';

export type WaterSettingsState = ReturnType<WaterReminder['snapshot']> & { volume: number; audioName: string; soundMuted: boolean; audioChoices: WaterSoundChoice[] };
export type WaterSettingsAction =
  | { type: 'enabled'; value: boolean }
  | { type: 'interval'; minutes: number }
  | { type: 'toggle' | 'reset' | 'drank' | 'snooze' | 'test' | 'stop-sound' }
  | { type: 'volume'; value: number }
  | { type: 'sound-muted'; value: boolean }
  | { type: 'sound-choice'; key: string; name: string; choices: WaterSoundChoice[] }
  | { type: 'sound-library'; key: string; choices: WaterSoundChoice[] }
  | { type: 'reload-sound'; expectedName: string; storageKey?: string };

export type ClockSettingsAction =
  | { type: 'toggle' | 'reset' | 'test' | 'stop-sound' }
  | { type: 'enabled'; value: boolean }
  | { type: 'mode'; value: CountdownMode }
  | { type: 'duration'; minutes: number }
  | { type: 'volume'; value: number }
  | { type: 'reload-sound'; expectedName: string; storageKey?: string };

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
  activeSeconds?: number;
}

export interface BoyToolsState extends ClockSettingsState {
  available: boolean;
  sunflowerEnabled: boolean;
  countPosition: 'below' | 'bubble';
  water: WaterSettingsState;
}
