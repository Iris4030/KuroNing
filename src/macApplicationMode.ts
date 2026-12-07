import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { visibilityShortcutPlatform, isVisibilityShortcutRecording } from './visibilityShortcut';

interface ModeStatus {available:boolean;regular:boolean;registered:boolean;message:string;shortcut:string}
export function onPreviewApplicationModeKey(event:KeyboardEvent,toggle:()=>void):boolean {
  if(visibilityShortcutPlatform()!=='macos'||isVisibilityShortcutRecording()||event.code!=='KeyH'||!event.metaKey||!event.altKey||event.ctrlKey||event.shiftKey)return false;
  event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)toggle();return true;
}

/** Native state is session-only. Browser previews explicitly label simulation. */
export async function mountMacApplicationMode(root:HTMLElement|null,native:boolean):Promise<void> {
  if(!root)return;
  root.hidden=visibilityShortcutPlatform()!=='macos';if(root.hidden)return;
  root.innerHTML=`<div class="card-divider"></div><div class="setting-row"><span class="setting-label">Mac 运行模式</span><div class="seg-control seg-2" role="group" aria-label="Mac 运行模式"><button type="button" class="seg-btn active" data-app-mode="accessory">隐藏 Dock</button><button type="button" class="seg-btn" data-app-mode="regular">普通应用</button></div></div><p class="desktop-presence-note" data-app-mode-status></p><p class="desktop-presence-note">Command＋Option＋H 切换；每次启动默认隐藏 Dock。这组全局快捷键会占用原“隐藏其他应用”操作。完全卡死时快捷键可能无法生效。</p>`;
  const note=root.querySelector<HTMLElement>('[data-app-mode-status]')!;
  const render=(state:ModeStatus)=>{
    root.dataset.mode=state.regular?'regular':'accessory';
    root.querySelectorAll<HTMLButtonElement>('[data-app-mode]').forEach(button=>{const active=(button.dataset.appMode==='regular')===state.regular;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});
    note.textContent=state.message||`${state.regular?'普通应用：显示 Dock，可在“强制退出”中查找。':'菜单栏模式：隐藏 Dock。'}${native?'':'（网页模拟，未更改系统）'}`;
  };
  render({available:true,regular:false,registered:!native,message:'',shortcut:'Alt+Super+KeyH'});
  root.querySelectorAll<HTMLButtonElement>('[data-app-mode]').forEach(button=>button.onclick=async()=>{
    const regular=button.dataset.appMode==='regular';
    if(!native){window.parent.postMessage({type:'boy-preview-application-mode',regular},location.origin);return;}
    try{render(await invoke<ModeStatus>('set_mac_application_mode',{regular}));}
    catch(error){note.textContent=String(error);}
  });
  if(native){
    await listen<ModeStatus>('kuro-application-mode',event=>render(event.payload));
    try{render(await invoke<ModeStatus>('get_mac_application_mode'));}catch(error){note.textContent=String(error);}
  }else{
    window.addEventListener('message',event=>{if(event.origin===location.origin&&event.source===window.parent&&event.data?.type==='boy-preview-application-mode-state')render({available:true,regular:event.data.regular===true,registered:true,message:'',shortcut:'Alt+Super+KeyH'});});
    window.parent.postMessage({type:'boy-preview-application-mode-ready'},location.origin);
  }
}
