import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { visibilityShortcutPlatform, isVisibilityShortcutRecording, formatVisibilityShortcut, visibilityShortcutFromEvent } from './visibilityShortcut';

interface ModeStatus {available:boolean;regular:boolean;registered:boolean;message:string;shortcut:string}
export function onPreviewApplicationModeKey(event:KeyboardEvent,toggle:()=>void):boolean {
  if(visibilityShortcutPlatform()!=='macos'||isVisibilityShortcutRecording()||event.code!=='KeyH'||!event.metaKey||!event.altKey||event.ctrlKey||event.shiftKey)return false;
  event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)toggle();return true;
}

/** Native state is session-only. Browser previews explicitly label simulation. */
export async function mountMacApplicationMode(root:HTMLElement|null,native:boolean):Promise<void> {
  if(!root)return;
  root.hidden=visibilityShortcutPlatform()!=='macos';if(root.hidden)return;
  root.innerHTML=`<div class="setting-row row"><span class="setting-label label">Dock 图标</span><div class="seg-control seg-2 segments" role="group" aria-label="Dock 图标"><button type="button" class="seg-btn active" data-app-mode="accessory">隐藏</button><button type="button" class="seg-btn" data-app-mode="regular">显示</button></div></div><div class="setting-row row"><span class="setting-label label">切换模式快捷键</span><div class="mac-mode-shortcut-actions"><button type="button" data-app-mode-shortcut>Command＋Option＋H</button><button type="button" data-app-mode-reset>恢复默认</button></div></div><p class="desktop-presence-note shortcut-feedback" data-app-mode-status role="status" aria-live="polite"></p>`;
  const note=root.querySelector<HTMLElement>('[data-app-mode-status]')!;
  const shortcutField=root.querySelector<HTMLButtonElement>('[data-app-mode-shortcut]')!;
  const reset=root.querySelector<HTMLButtonElement>('[data-app-mode-reset]')!;
  let recording=false, recordingId:number|null=null, candidate:string|null=null;
  const render=(state:ModeStatus)=>{
    root.dataset.mode=state.regular?'regular':'accessory';
    root.querySelectorAll<HTMLButtonElement>('[data-app-mode]').forEach(button=>{const active=(button.dataset.appMode==='regular')===state.regular;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});
    if(!recording)shortcutField.textContent=formatVisibilityShortcut(state.shortcut);
    root.dataset.modeError=String(Boolean(state.message));
    note.textContent=state.message||`${state.regular?'普通应用：显示 Dock，可在“强制退出”中查找。':'菜单栏模式：隐藏 Dock。'}${native?'':'（网页模拟，未更改系统）'}`;
  };
  let current:ModeStatus={available:true,regular:false,registered:!native,message:'',shortcut:'Alt+Super+KeyH'};
  const update=(state:ModeStatus)=>{current=state;render(state);};
  const release=async()=>{
    recording=false;root.dataset.recording='false';candidate=null;shortcutField.textContent=formatVisibilityShortcut(current.shortcut);reset.disabled=false;
    if(native&&recordingId!==null){const id=recordingId;recordingId=null;await invoke('cancel_visibility_shortcut_recording',{recordingId:id}).catch(()=>{});}
  };
  shortcutField.onclick=async()=>{
    if(recording)return;
    recording=true;root.dataset.recording='true';reset.disabled=true;shortcutField.textContent='请按想使用的按键…';note.textContent='松开后保存，Esc 取消';
    if(native){
      try{const status=await invoke<{recordingId:number}>('begin_visibility_shortcut_recording');recordingId=status.recordingId;}
      catch(error){await release();note.textContent=String(error);return;}
    }
    shortcutField.focus();
  };
  reset.onclick=async()=>{
    try{update(native?await invoke<ModeStatus>('set_mac_application_mode_shortcut',{shortcut:'Alt+Super+KeyH'}):{...current,shortcut:'Alt+Super+KeyH'});}
    catch(error){root.dataset.modeError='true';note.textContent=String(error);}
  };
  window.addEventListener('keydown',event=>{
    if(!recording)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(event.key==='Escape'&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&!event.shiftKey){void release();return;}
    const value=visibilityShortcutFromEvent(event);
    if(value){candidate=value;shortcutField.textContent=formatVisibilityShortcut(value);note.textContent='松开全部按键后保存';}
  },{capture:true});
  window.addEventListener('keyup',event=>{
    if(!recording)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(candidate&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&!event.shiftKey){
      const value=candidate;
      void (async()=>{
        try{update(native?await invoke<ModeStatus>('set_mac_application_mode_shortcut',{shortcut:value}):{...current,shortcut:value});note.textContent='已保存：'+formatVisibilityShortcut(value);}
        catch(error){root.dataset.modeError='true';note.textContent=String(error);}
        finally{await release();}
      })();
    }
  },{capture:true});
  window.addEventListener('blur',()=>{if(recording)void release();});
  render(current);
  root.querySelectorAll<HTMLButtonElement>('[data-app-mode]').forEach(button=>button.onclick=async()=>{
    const regular=button.dataset.appMode==='regular';
    if(!native){update({...current,regular});window.parent.postMessage({type:'boy-preview-application-mode',regular},location.origin);return;}
    try{update(await invoke<ModeStatus>('set_mac_application_mode',{regular}));}
    catch(error){root.dataset.modeError='true';note.textContent=String(error);}
  });
  if(native){
    await listen<ModeStatus>('kuro-application-mode',event=>update(event.payload));
    try{update(await invoke<ModeStatus>('get_mac_application_mode'));}catch(error){root.dataset.modeError='true';note.textContent=String(error);}
  }else{
    window.addEventListener('message',event=>{if(event.origin===location.origin&&event.source===window.parent&&event.data?.type==='boy-preview-application-mode-state')update({...current,regular:event.data.regular===true});});
    window.parent.postMessage({type:'boy-preview-application-mode-ready'},location.origin);
  }
}
