import { CLOCK_SOUND_DATABASE, readClockSoundKey, saveClockSoundKey, readClockSoundChoices, saveClockSoundChoices } from './clockSoundChoices';
import { CountdownSound } from './countdownSound';
import { createBoyToolsBridge } from './boyToolsBridge';
import type { BoyToolsAction, BoyToolsState } from './boyToolsState';
import { isCountdownMode } from './countdownTimer';
import { makeWaterSoundKey, readSelectedWaterSoundKey, readWaterSoundChoices,
  saveSelectedWaterSoundKey, saveWaterSoundChoices, WATER_SOUND_DATABASE } from './waterReminderSounds';
import { syncClockSettingsView, syncWaterSettingsView, syncSunflowerSettingsView } from './boyToolsView';
import './boyToolsMenuControls.css';

export const BOY_TOOLS_CONTROLS_HTML = `
  <div class="card-head"><span class="card-title">组件</span></div>
  <div class="boy-tools-controls">
    <section id="clock-settings" class="boy-widget-card">
      <div class="setting-row boy-tools-row"><span class="setting-label">计时器</span><div id="clock-mode" class="seg-control seg-3" role="group" aria-label="计时器状态"><button type="button" class="seg-btn active" data-clock-mode="shown" aria-pressed="true">显示</button><button type="button" class="seg-btn" data-clock-mode="hidden" aria-pressed="false">隐藏</button><button type="button" class="seg-btn" data-clock-mode="off" aria-pressed="false">关闭</button></div></div>
      <div class="boy-tools-timer-row"><div class="boy-tools-time"><span id="boy-clock-remaining" aria-live="off">45:00</span><span id="boy-clock-phase">未开始</span><button id="clock-test" class="boy-tool-button quiet clock-test-inline" type="button">5 秒体验 ▶</button></div><div class="boy-tools-actions"><button id="boy-clock-toggle" class="boy-tool-button primary" type="button">开始</button><button id="boy-clock-reset" class="boy-tool-button" type="button">重置</button><button id="clock-settings-toggle" class="boy-tool-button" type="button" aria-controls="clock-config" aria-expanded="false">设置 <span aria-hidden="true">⌄</span></button></div></div>
      <div class="boy-tools-config" id="clock-config" hidden>
        <div class="setting-row boy-tools-row"><span class="setting-label">时长</span><div class="boy-tools-actions"><label class="boy-tools-duration"><input id="clock-minutes" type="number" min="1" max="240" value="45" aria-label="计时时长分钟"><span>分钟</span></label><button id="clock-set-duration" class="boy-tool-button" type="button">设定</button></div></div>
        <div class="setting-row boy-tools-row"><label class="setting-label" for="clock-volume">提示音量</label><div class="boy-tools-volume"><input id="clock-volume" type="range" min="0" max="100" value="35" aria-label="提示音量"><output id="clock-volume-value" for="clock-volume">35%</output></div></div>
        <div class="setting-row boy-tools-row"><span class="setting-label">本地提示音</span><button id="boy-choose-sound" class="boy-tool-button" type="button">选择音频</button><input id="clock-audio" type="file" accept="audio/*" aria-label="选择本地提示音" hidden></div>
        <div class="boy-tools-sound-row"><span id="clock-audio-name" title="默认轻铃声">默认轻铃声</span><div class="boy-tools-text-actions"><button id="clock-preview-sound" type="button">试听</button><button id="clock-stop-sound" type="button">停止</button><button id="clock-default-sound" type="button">恢复默认</button></div></div>
        <p class="boy-tools-hint">音频仅保存在本机，最大 10 MB</p>
      </div>
      <p id="clock-status" role="status" aria-live="polite"></p>
    </section>
    <section id="sunflower-settings" class="boy-widget-card">
      <div class="setting-row boy-tools-row"><span class="setting-label">宁小葵</span><div id="sunflower-enabled" class="seg-control seg-2" role="group" aria-label="宁小葵显示状态"><button type="button" class="seg-btn active" data-sunflower-enabled="true" aria-pressed="true">显示</button><button type="button" class="seg-btn" data-sunflower-enabled="false" aria-pressed="false">关闭</button></div></div>
    </section>
    <section id="water-settings" class="boy-widget-card">
      <div class="setting-row boy-tools-row"><span class="setting-label">喝水提醒</span><div class="seg-control seg-3" role="group" aria-label="喝水提醒显示方式"><button type="button" class="seg-btn active" data-water-mode="always" aria-pressed="true">常驻显示</button><button type="button" class="seg-btn" data-water-mode="reminder" aria-pressed="false">提醒时显示</button><button type="button" class="seg-btn" data-water-mode="off" aria-pressed="false">关闭</button></div></div>
      <div class="boy-tools-timer-row"><div class="boy-tools-time"><span id="water-time">30:00</span><span id="water-phase">未开始</span><button id="water-test" class="boy-tool-button quiet clock-test-inline" type="button">5 秒体验 ▶</button></div><div class="boy-tools-actions"><button id="water-toggle" class="boy-tool-button primary" type="button">开始</button><button id="water-drank" class="boy-tool-button primary" type="button" hidden>喝了</button><button id="water-snooze" class="boy-tool-button" type="button" hidden>稍后</button><button id="water-reset" class="boy-tool-button" type="button">重置</button><button id="water-settings-toggle" class="boy-tool-button" type="button" aria-controls="water-config" aria-expanded="false">设置 <span aria-hidden="true">⌄</span></button></div></div>
      <progress id="water-progress" class="boy-tools-progress" max="100" value="0" aria-label="喝水提醒进度" hidden></progress>
      <p id="water-settings-status" role="status" aria-live="off">未开始 · 空杯常驻</p>
      <div class="boy-tools-config" id="water-config" hidden>
        <div class="setting-row boy-tools-row"><span class="setting-label">提醒间隔</span><label class="boy-tools-duration"><input id="water-minutes" type="number" min="1" max="240" step="1" value="30" aria-label="喝水提醒间隔分钟"><span>分钟</span></label><label class="setting-label water-volume-label" for="water-volume">音量</label><div class="boy-tools-volume"><input id="water-volume" type="range" min="0" max="100" value="35" aria-label="喝水提示音量"><output id="water-volume-value" for="water-volume">35%</output></div></div>
        <div class="setting-row boy-tools-row"><span class="setting-label">提示音</span><button id="water-sound-toggle" class="boy-tool-button water-sound-toggle" type="button" aria-controls="water-sound-menu" aria-expanded="false"><span id="water-audio-name">默认提示音</span> <span aria-hidden="true">⌄</span></button></div>
        <div class="boy-tools-water-sounds" id="water-sound-menu" hidden><div class="boy-tools-sound-row"><button id="water-default-sound" class="water-sound-choice" data-water-sound-action="select" data-key="default" type="button">默认提示音</button><div class="boy-tools-text-actions"><button id="water-preview-sound" type="button">试听</button><button id="water-stop-sound" type="button">停止</button></div></div><div id="water-custom-sounds"></div><div class="boy-tools-text-actions boy-tools-water-sound-actions"><button id="water-choose-sound" type="button">＋ 添加本地音频</button><button id="water-no-sound" type="button">♩ 无提示音</button></div><input id="water-audio" type="file" accept="audio/*" aria-label="选择喝水提示音" hidden><p id="water-control-status" role="status" aria-live="polite"></p></div>
        <p class="boy-tools-hint">到点显示满杯和提醒；「喝了」后空杯并重新计时，「稍后」延后 5 分钟。</p>
      </div>
    </section>
  </div>`;

/** The original side menu controls the existing desktop clock and water reminder. */
export class BoyToolsMenuControls {
  private sound = new CountdownSound(CLOCK_SOUND_DATABASE,readClockSoundKey());
  private clockPreviews=new Map<string,CountdownSound>();
  private waterSound: CountdownSound;
  private waterDefaultPreview: CountdownSound;
  private waterPreviewSounds = new Map<string, CountdownSound>();
  private bridge = createBoyToolsBridge();
  private state: BoyToolsState | null = null;
  private fileDialog = false;
  private waterFileDialog = false;
  private unlisten: (() => void) | null = null;

  constructor(private root: HTMLElement) {
    root.innerHTML = BOY_TOOLS_CONTROLS_HTML;
    this.arrangeConfirmedLayout();
    this.waterSound = new CountdownSound(WATER_SOUND_DATABASE, readSelectedWaterSoundKey());
    this.waterDefaultPreview = new CountdownSound(WATER_SOUND_DATABASE, 'water-default-preview');
    const find = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
    const send = (action: BoyToolsAction) => { void this.bridge?.send(action).catch(() => this.showStatus('未能连接桌面闹钟，请重新打开菜单')); };
    const toggleConfig = (button: HTMLButtonElement, panel: HTMLElement) => {
      const expanded = button.getAttribute('aria-expanded') === 'true';
      button.setAttribute('aria-expanded', String(!expanded));panel.hidden = expanded;
      button.querySelector('span[aria-hidden="true"]')!.textContent = expanded ? '⌄' : '⌃';
    };
    find<HTMLButtonElement>('#clock-settings-toggle').onclick = event => toggleConfig(event.currentTarget as HTMLButtonElement, find('#clock-config'));
    find<HTMLButtonElement>('#water-settings-toggle').onclick = event => {
      const button = event.currentTarget as HTMLButtonElement;
      toggleConfig(button, find('#water-config'));
      if (button.getAttribute('aria-expanded') === 'false') {
        const soundMenu = find<HTMLElement>('#water-sound-menu');soundMenu.hidden = true;
        find('#water-sound-toggle').setAttribute('aria-expanded', 'false');
      }
    };
    find<HTMLButtonElement>('#water-sound-toggle').onclick = event => {
      const button = event.currentTarget as HTMLButtonElement, menu = find<HTMLElement>('#water-sound-menu');
      const open = button.getAttribute('aria-expanded') !== 'true';
      button.setAttribute('aria-expanded', String(open));menu.hidden = !open;
    };
    root.querySelectorAll<HTMLButtonElement>('[data-clock-mode]').forEach(button => button.onclick = () => {
      if (isCountdownMode(button.dataset.clockMode)) send({ type: 'mode', value: button.dataset.clockMode });
    });
    root.querySelectorAll<HTMLButtonElement>('[data-sunflower-enabled]').forEach(button => button.onclick = () =>
      send({type:'sunflower-enabled',value:button.dataset.sunflowerEnabled==='toggle' ? !this.state?.sunflowerEnabled : button.dataset.sunflowerEnabled==='true'}));
    find('#boy-clock-toggle').onclick = () => {
      if (this.state?.phase === 'idle') { const input=find<HTMLInputElement>('#clock-minutes');if(!input.reportValidity())return;send({type:'duration',minutes:Number(input.value)}); }
      send({ type: 'toggle' });find<HTMLElement>('#clock-config').hidden=true;find('#clock-settings-toggle').setAttribute('aria-expanded','false');
    };
    find('#boy-clock-reset').onclick = () => send({ type: 'reset' });
    find('#clock-set-duration').onclick = () => {
      const input = find<HTMLInputElement>('#clock-minutes');
      if (input.reportValidity()) send({ type: 'duration', minutes: Number(input.value) });
    };
    find<HTMLInputElement>('#clock-minutes').onchange=()=>{const input=find<HTMLInputElement>('#clock-minutes');if(input.reportValidity())send({type:'duration',minutes:Number(input.value)});};
    find('#clock-test').onclick = () => {send({type:'test'});find<HTMLElement>('#clock-config').hidden=true;find('#clock-settings-toggle').setAttribute('aria-expanded','false');};
    root.querySelectorAll<HTMLButtonElement>('[data-water-mode]').forEach(button => button.onclick = () => {
      const mode = button.dataset.waterMode;
      if (mode !== 'always' && mode !== 'reminder' && mode !== 'off') return;
      try { localStorage.setItem('kuroning-water-display-mode', mode); } catch { /* State stays available in memory. */ }
      send({ type: 'water', action: { type: 'enabled', value: mode !== 'off' } });
      if (mode === 'off') {
        find<HTMLElement>('#water-config').hidden = true;find<HTMLButtonElement>('#water-settings-toggle').setAttribute('aria-expanded','false');
        find<HTMLElement>('#water-sound-menu').hidden = true;find<HTMLButtonElement>('#water-sound-toggle').setAttribute('aria-expanded','false');
      }
      root.querySelectorAll<HTMLButtonElement>('[data-water-mode]').forEach(option => {
        const selected = option.dataset.waterMode === mode;
        option.classList.toggle('active', selected);option.setAttribute('aria-pressed', String(selected));
      });
    });
    find<HTMLInputElement>('#water-minutes').addEventListener('change', event => {
      const input = event.currentTarget as HTMLInputElement;
      if (input.reportValidity()) send({ type:'water', action:{ type:'interval', minutes:Number(input.value) } });
    });
    find('#water-test').onclick=()=>{
      send({ type:'water', action:{ type:'test' } });
      find<HTMLElement>('#water-config').hidden = true;find<HTMLButtonElement>('#water-settings-toggle').setAttribute('aria-expanded','false');
      find<HTMLElement>('#water-sound-menu').hidden = true;find<HTMLButtonElement>('#water-sound-toggle').setAttribute('aria-expanded','false');
    };
    find('#water-toggle').onclick=()=>{
      const wasReady = this.state?.water.phase === 'ready';send({ type:'water', action:{ type:'toggle' } });
      if (wasReady) {
        find<HTMLElement>('#water-config').hidden = true;find<HTMLButtonElement>('#water-settings-toggle').setAttribute('aria-expanded','false');
        find<HTMLElement>('#water-sound-menu').hidden = true;find<HTMLButtonElement>('#water-sound-toggle').setAttribute('aria-expanded','false');
      }
    };
    find('#water-reset').onclick=()=>{
      send({ type:'water', action:{ type:'reset' } });
      find<HTMLElement>('#water-config').hidden = true;find<HTMLButtonElement>('#water-settings-toggle').setAttribute('aria-expanded','false');
      find<HTMLElement>('#water-sound-menu').hidden = true;find<HTMLButtonElement>('#water-sound-toggle').setAttribute('aria-expanded','false');
    };
    find('#water-drank').onclick=()=>send({ type:'water', action:{ type:'drank' } });
    find('#water-snooze').onclick=()=>send({ type:'water', action:{ type:'snooze' } });
    find<HTMLInputElement>('#water-volume').oninput = event => {
      const value = Number((event.target as HTMLInputElement).value) / 100;
      this.waterSound.volume = value;if (value === 0) this.waterSound.stop();
      send({ type:'water', action:{ type:'volume', value } });
    };
    find('#water-preview-sound').onclick = () => {
      this.waterDefaultPreview.unlock();void this.waterDefaultPreview.play().catch(() => this.showWaterStatus('提示音未能播放'));
    };
    const stopWaterSound = () => {
      this.waterSound.stop();this.waterDefaultPreview.stop();
      for(const player of this.waterPreviewSounds.values())player.stop();
      send({type:'water',action:{type:'stop-sound'}});
    };
    find('#water-stop-sound').onclick = stopWaterSound;
    find<HTMLElement>('#water-sound-menu').addEventListener('click',async event=>{
      const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-water-sound-action]');
      if(!button)return;
      const key=button.dataset.key;if(!key)return;
      const choices=this.state?.water.audioChoices ?? readWaterSoundChoices();
      if(button.dataset.waterSoundAction==='select'){
        const name=key==='default'?'默认轻铃声':choices.find(choice=>choice.key===key)?.name;
        if(!name)return;
        saveSelectedWaterSoundKey(key);await this.waterSound.selectStorageKey(key);
        send({type:'water',action:{type:'sound-choice',key,name,choices}});
        find('#water-control-status').textContent='';return;
      }
      if(button.dataset.waterSoundAction==='preview'){
        if(key==='default'){
          this.waterDefaultPreview.unlock();void this.waterDefaultPreview.play().catch(()=>this.showWaterStatus('提示音未能播放'));return;
        }
        let player=this.waterPreviewSounds.get(key);
        if(!player){player=new CountdownSound(WATER_SOUND_DATABASE,key);this.waterPreviewSounds.set(key,player);await player.restore();}
        player.volume=this.state?.water.volume ?? 0.35;player.unlock();
        void player.play().catch(()=>this.showWaterStatus('本地提示音未能播放'));return;
      }
      if(button.dataset.waterSoundAction==='remove'){
        const remover=new CountdownSound(WATER_SOUND_DATABASE,key),removed=await remover.removeStored(key);remover.dispose();
        if(!removed){this.showWaterStatus('未能删除本地提示音，请重试');return;}
        const nextChoices=choices.filter(choice=>choice.key!==key),selected=readSelectedWaterSoundKey();
        for(const player of [this.waterPreviewSounds.get(key)])player?.dispose();this.waterPreviewSounds.delete(key);
        saveWaterSoundChoices(nextChoices);
        if(selected===key){
          saveSelectedWaterSoundKey('default');await this.waterSound.selectStorageKey('default');
          send({type:'water',action:{type:'sound-choice',key:'default',name:'默认轻铃声',choices:nextChoices}});
        }else send({type:'water',action:{type:'sound-library',key:selected,choices:nextChoices}});
      }
    });
    find('#water-no-sound').onclick = () => {
      stopWaterSound();send({type:'water',action:{type:'sound-muted',value:true}});
    };
    const waterFile = find<HTMLInputElement>('#water-audio');
    find('#water-choose-sound').onclick = async () => {
      try { await this.bridge?.holdFileDialog(true);this.waterFileDialog = true;waterFile.click(); }
      catch { this.showWaterStatus('未能打开文件选择，请重试'); }
    };
    waterFile.addEventListener('cancel', () => this.endWaterFileDialog());
    waterFile.onchange = async () => {
      try {
        const selected = waterFile.files?.[0];if (!selected) return;
        const key=makeWaterSoundKey(),writer=new CountdownSound(WATER_SOUND_DATABASE,key);
        const saved=await writer.choose(selected);writer.dispose();
        if (!saved) { this.showWaterStatus('音频未能保存，喝水提醒的提示音未更改');return; }
        const choices=[...(this.state?.water.audioChoices ?? readWaterSoundChoices()),{key,name:selected.name}];
        saveWaterSoundChoices(choices);saveSelectedWaterSoundKey(key);await this.waterSound.selectStorageKey(key);
        send({type:'water',action:{type:'sound-choice',key,name:selected.name,choices}});
        find('#water-control-status').textContent = '';
      } catch (error) { this.showWaterStatus(error instanceof Error ? error.message : '音频选择失败'); }
      finally { waterFile.value = '';this.endWaterFileDialog(); }
    };
    void this.waterSound.restore().catch(() => {});
    find<HTMLInputElement>('#clock-volume').oninput = event => {
      const value = Number((event.target as HTMLInputElement).value) / 100;
      this.sound.volume = value;if (value === 0) this.sound.stop();send({ type: 'volume', value });
    };
    const selectClockSound=async(key:string,name:string)=>{
      saveClockSoundKey(key);await this.sound.selectStorageKey(key);
      send({type:'reload-sound',storageKey:key,expectedName:name});this.renderClockSoundChoices();
    };
    const stopClockPreviews=()=>{this.sound.stop();for(const player of this.clockPreviews.values())player.stop();};
    find('#clock-preview-sound').onclick=async()=>{
      stopClockPreviews();let player=this.clockPreviews.get('default');
      if(!player){player=new CountdownSound(CLOCK_SOUND_DATABASE,'default');this.clockPreviews.set('default',player);}
      player.volume=this.state?.volume??.35;player.unlock();void player.play().catch(()=>this.showStatus('提示音未能播放'));
    };
    find('#clock-stop-sound').onclick=()=>{stopClockPreviews();send({type:'stop-sound'});};
    find('#clock-select-default').onclick=()=>void selectClockSound('default','默认轻铃声');
    find('#clock-default-sound').textContent='无提示音';
    find('#clock-default-sound').onclick=()=>{stopClockPreviews();void selectClockSound('silent','无提示音');};
    find('#clock-custom-sounds').addEventListener('click',async event=>{
      const button=(event.target as HTMLElement).closest<HTMLButtonElement>('[data-clock-sound-action]');if(!button)return;
      const key=button.dataset.key!,choices=readClockSoundChoices(),choice=choices.find(x=>x.key===key);if(!choice)return;
      if(button.dataset.clockSoundAction==='select')await selectClockSound(key,choice.name);
      if(button.dataset.clockSoundAction==='preview'){
        const existing=this.clockPreviews.get(key);if(existing){existing.dispose();this.clockPreviews.delete(key);return;}
        stopClockPreviews();const player=new CountdownSound(CLOCK_SOUND_DATABASE,key);this.clockPreviews.set(key,player);await player.restore();
        player.volume=this.state?.volume??.35;player.unlock();void player.play().catch(()=>this.showStatus('音频未能播放'));
      }
      if(button.dataset.clockSoundAction==='remove'){
        const remover=new CountdownSound(CLOCK_SOUND_DATABASE,key);const removed=await remover.removeStored(key);remover.dispose();if(!removed)return;
        this.clockPreviews.get(key)?.dispose();this.clockPreviews.delete(key);saveClockSoundChoices(choices.filter(x=>x.key!==key));
        if(readClockSoundKey()===key)await selectClockSound('default','默认轻铃声');else this.renderClockSoundChoices();
      }
    });
    const file=find<HTMLInputElement>('#clock-audio');
    find('#boy-choose-sound').textContent='＋ 添加本地音频';
    find('#boy-choose-sound').onclick=async()=>{await this.bridge?.holdFileDialog(true);this.fileDialog=true;file.click();};
    file.addEventListener('cancel',()=>this.endFileDialog());
    file.onchange=async()=>{
      try{
        const selected=file.files?.[0];if(!selected)return;
        const key=`clock-${crypto.randomUUID()}`,writer=new CountdownSound(CLOCK_SOUND_DATABASE,key);
        let saved=false;try{saved=await writer.choose(selected);}finally{writer.dispose();}
        if(!saved){this.showStatus('音频未能保存，请重试');return;}
        saveClockSoundChoices([...readClockSoundChoices(),{key,name:selected.name}]);await selectClockSound(key,selected.name);
      }catch(error){this.showStatus(error instanceof Error?error.message:'音频选择失败');}
      finally{file.value='';this.endFileDialog();}
    };
    void this.sound.restore().then(()=>{
      if(this.sound.name!=='默认轻铃声'&&!readClockSoundChoices().some(x=>x.key===readClockSoundKey())){
        saveClockSoundChoices([...readClockSoundChoices(),{key:readClockSoundKey(),name:this.sound.name}]);
      }
      this.renderClockSoundChoices();
    });
    void this.bridge?.onState(state => this.render(state)).then(unlisten => {
      this.unlisten = unlisten;send({ type: 'get-state' });
    }).catch(() => this.showStatus('未能连接桌面闹钟，请重新打开菜单'));
    window.addEventListener('focus', () => {
      send({ type: 'get-state' });
      if (this.fileDialog) setTimeout(() => { if (!file.files?.length) this.endFileDialog(); }, 300);
      if (this.waterFileDialog) setTimeout(() => { if (!waterFile.files?.length) this.endWaterFileDialog(); }, 300);
    });
    window.addEventListener('pagehide', () => { this.unlisten?.();this.sound.dispose();this.waterSound.dispose();this.waterDefaultPreview.dispose();
      for(const player of this.clockPreviews.values())player.dispose();this.clockPreviews.clear();
      for(const player of this.waterPreviewSounds.values())player.dispose();this.waterPreviewSounds.clear();this.endFileDialog();this.endWaterFileDialog(); });
  }

  private renderClockSoundChoices():void {
    const list=this.root.querySelector('#clock-custom-sounds')!;list.replaceChildren();
    for(const choice of readClockSoundChoices()){
      const row=document.createElement('div');row.className='timer-sound-item';
      for(const [action,label] of [['select',choice.name],['preview','▶'],['remove','×']]){
        const button=document.createElement('button');button.type='button';button.textContent=label;button.className=action==='select'?'sound-choice':action==='preview'?'sound-preview':'sound-remove';
        button.dataset.clockSoundAction=action;button.dataset.key=choice.key;
        if(action==='select')button.setAttribute('aria-pressed',String(readClockSoundKey()===choice.key));row.append(button);
      }
      list.append(row);
    }
    this.root.querySelector('#clock-select-default')?.setAttribute('aria-pressed',String(readClockSoundKey()==='default'));
  }

  private arrangeConfirmedLayout(): void {
    const find = (id: string) => this.root.querySelector<HTMLElement>(`#${id}`)!;
    for (const kind of ['clock','water']) {
      const time = find(kind === 'clock' ? 'boy-clock-remaining' : 'water-time').parentElement!;
      const meta = document.createElement('div');meta.className='native-timer-meta';
      meta.append(find(kind === 'clock' ? 'boy-clock-phase' : 'water-phase'),find(`${kind}-test`));time.append(meta);
      const config = find(`${kind}-config`), row = document.createElement('div');row.className='native-config-row';
      const minutes=find(`${kind}-minutes`), volume=find(`${kind}-volume`);
      const unit=document.createElement('span');unit.className='unit';unit.textContent='分钟';
      const icon=document.createElement('span');icon.className='timer-volume';icon.textContent='♬';icon.title='提示音量';
      const divider=()=>{const el=document.createElement('span');el.className='native-config-divider';return el;};
      const toggle=kind==='clock'?document.createElement('button'):find('water-sound-toggle');
      if(kind==='clock'){toggle.id='clock-sound-toggle';toggle.setAttribute('type','button');toggle.innerHTML='<span id="clock-selected-sound">默认铃声</span><span aria-hidden="true">⌄</span>';}
      toggle.className='boy-tool-button timer-sound-button';
      row.append(minutes,unit,divider(),icon,volume,divider(),toggle);config.prepend(row);
      if(kind==='clock'){
        const sounds=document.createElement('div');sounds.id='clock-sound-menu';sounds.className='timer-sound-menu';sounds.hidden=true;
        sounds.innerHTML='<div class="timer-sound-item"><button id="clock-select-default" class="sound-choice" type="button">默认铃声</button></div><div id="clock-custom-sounds"></div>';
        find('clock-preview-sound').className='sound-preview';find('clock-preview-sound').textContent='▶';find('clock-stop-sound').className='sound-preview';find('clock-stop-sound').textContent='■';
        find('boy-choose-sound').classList.add('sound-add');find('clock-default-sound').classList.add('sound-add');
        sounds.firstElementChild!.append(find('clock-preview-sound'),find('clock-stop-sound'));
        sounds.append(find('boy-choose-sound'),find('clock-default-sound'),find('clock-audio'));config.append(sounds);
        toggle.onclick=()=>{sounds.hidden=!sounds.hidden;toggle.setAttribute('aria-expanded',String(!sounds.hidden));};
      }
      config.querySelectorAll('.setting-row,.boy-tools-sound-row,.boy-tools-hint').forEach(el=>{if(!el.closest('#water-sound-menu'))el.remove();});
    }
    const flower=find('sunflower-enabled');flower.outerHTML='<button id="sunflower-enabled" class="toggle-row" data-sunflower-enabled="toggle" type="button" role="switch" aria-checked="true"><span class="toggle-label">宁小葵</span><span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span></button>';
    const flowerRow=find('sunflower-enabled').parentElement!;flowerRow.replaceWith(find('sunflower-enabled'));
    const progress=document.createElement('progress');progress.id='clock-progress';progress.className='native-progress';progress.max=100;progress.hidden=true;find('clock-settings').append(progress);
    find('water-progress').classList.add('native-progress');
    // Retain the legacy duration action for embedded clock owners; hide it in this directory.
    const duration=document.createElement('button');duration.id='clock-set-duration';duration.hidden=true;this.root.append(duration);
    for(const id of ['clock-audio-name','clock-volume-value','water-volume-value']){
      if(!this.root.querySelector(`#${id}`)){const el=document.createElement('span');el.id=id;el.hidden=true;this.root.append(el);}
    }
  }

  private endFileDialog(): void {
    if (!this.fileDialog) return;
    this.fileDialog = false;void this.bridge?.holdFileDialog(false).catch(() => {});
  }

  private endWaterFileDialog(): void {
    if (!this.waterFileDialog) return;
    this.waterFileDialog = false;void this.bridge?.holdFileDialog(false).catch(() => {});
  }

  private showStatus(text: string): void { this.root.querySelector('#clock-status')!.textContent = text; }
  private showWaterStatus(text: string): void { this.root.querySelector('#water-control-status')!.textContent = text; }

  private render(state: BoyToolsState): void {
    const previousName = this.state?.audioName;
    const previousWaterName = this.state?.water.audioName;
    this.state = state;this.sound.volume = state.volume;
    this.waterSound.volume = state.water.volume;
    this.waterDefaultPreview.volume = state.water.volume;
    if (state.mode === 'off') this.sound.stop();
    const find = <T extends HTMLElement>(selector: string) => this.root.querySelector<T>(selector)!;
    syncClockSettingsView(this.root, state);
    this.root.querySelector('#clock-selected-sound')!.textContent=state.audioName==='默认轻铃声'?'默认铃声':state.audioName;
    syncSunflowerSettingsView(this.root, state.sunflowerEnabled);
    syncWaterSettingsView(this.root, state.water);
    const minutes = find<HTMLInputElement>('#clock-minutes'), volume = find<HTMLInputElement>('#clock-volume');
    if (document.activeElement !== minutes) minutes.value = String(state.minutes);
    if (document.activeElement !== volume) volume.value = String(Math.round(state.volume * 100));
    find('#clock-audio-name').textContent = state.audioName;find('#clock-audio-name').title = state.audioName;this.showStatus(state.status);
    if (previousName !== undefined && previousName !== state.audioName) void this.sound.reload();
    const waterMinutes = find<HTMLInputElement>('#water-minutes'), waterVolume = find<HTMLInputElement>('#water-volume');
    if (document.activeElement !== waterMinutes) waterMinutes.value = String(state.water.minutes);
    if (document.activeElement !== waterVolume) waterVolume.value = String(Math.round(state.water.volume * 100));
    const waterName = state.water.soundMuted ? '无提示音' : state.water.audioName === '默认轻铃声' ? '默认提示音' : state.water.audioName;
    find('#water-audio-name').textContent = waterName;find('#water-audio-name').title = waterName;
    find('#water-volume').style.setProperty('--clock-volume', `${Math.round(state.water.volume * 100)}%`);
    find('#water-volume-value').textContent = `${Math.round(state.water.volume * 100)}%`;
    find('#water-no-sound').textContent = state.water.soundMuted ? '✓ 无提示音' : '♩ 无提示音';
    find<HTMLButtonElement>('#water-default-sound').setAttribute('aria-pressed', String(!state.water.soundMuted && state.water.audioName === '默认轻铃声'));
    if (previousWaterName !== undefined && previousWaterName !== state.water.audioName) void this.waterSound.reload();
  }
}
