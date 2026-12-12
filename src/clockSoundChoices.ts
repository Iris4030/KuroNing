export interface ClockSoundChoice {key:string;name:string}
export const CLOCK_SOUND_DATABASE='kuroning-countdown-sound';
export function readClockSoundKey():string{try{return localStorage.getItem('kuroning-clock-sound-key')||'reminder';}catch{return 'reminder';}}
export function saveClockSoundKey(key:string):void{try{localStorage.setItem('kuroning-clock-sound-key',key);}catch{/* Current session still works. */}}
export function readClockSoundChoices():ClockSoundChoice[]{try{const value=JSON.parse(localStorage.getItem('kuroning-clock-sound-choices')||'[]');return Array.isArray(value)?value.filter(x=>x&&typeof x.key==='string'&&typeof x.name==='string'):[];}catch{return [];}}
export function saveClockSoundChoices(value:ClockSoundChoice[]):void{try{localStorage.setItem('kuroning-clock-sound-choices',JSON.stringify(value));}catch{/* Audio remains local. */}}
