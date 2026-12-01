import type { CountdownMode, CountdownPhase } from './countdownTimer';

export type ClockSettingsAction =
  | { type: 'toggle' | 'reset' | 'test' | 'stop-sound' }
  | { type: 'enabled'; value: boolean }
  | { type: 'mode'; value: CountdownMode }
  | { type: 'duration'; minutes: number }
  | { type: 'volume'; value: number }
  | { type: 'reload-sound'; expectedName: string };

export type BoyToolsAction = ClockSettingsAction
  | { type: 'get-state' }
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
  countPosition: 'below' | 'bubble';
}
