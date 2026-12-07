/** Shared preview behavior for the desktop panel's visibility and listening controls. */
export interface DesktopPresence { visible:boolean;paused:boolean }
export type PresenceAction='show'|'hide'|'pause'|'resume'|'toggle-visible';
export function nextDesktopPresence(state:DesktopPresence,action:PresenceAction):DesktopPresence {
  if(action==='toggle-visible')return {...state,visible:!state.visible};
  if(action==='pause')return {visible:false,paused:true};
  if(action==='hide')return {...state,visible:false};
  return {visible:true,paused:false};
}
