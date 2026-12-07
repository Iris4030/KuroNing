import voiceUrl from './assets/ning/nose-click.m4a';
import { TYPING_SOUND_WAV_B64, type TypingSoundSlot } from './typingSoundData';
import { PURR_SOUND_MP3_B64 } from './purrSoundData';
import { catAudio } from './audio';
import { CountdownSound } from './countdownSound';
const chime = new CountdownSound();
const status = document.querySelector<HTMLElement>('#status')!;
const audios = [...document.querySelectorAll<HTMLAudioElement>('audio')];
const voice = document.querySelector<HTMLAudioElement>('#voice')!;
voice.src=voiceUrl;voice.volume=.5;
const purr = document.querySelector<HTMLAudioElement>('#purr')!;
purr.src='data:audio/mpeg;base64,'+PURR_SOUND_MP3_B64;purr.volume=.4;
const typing = document.querySelector<HTMLAudioElement>('#typing')!;typing.volume=.55;
const slots = document.querySelector<HTMLSelectElement>('#typing-slot')!;
const names: Record<TypingSoundSlot,string> = {
 k0:'普通按下 1',k1:'普通按下 2',k2:'普通按下 3',k3:'普通按下 4',k4:'普通按下 5',k5:'普通按下 6',k6:'普通按下 7',k7:'普通按下 8',
 up0:'普通抬起 1',up1:'普通抬起 2',up2:'普通抬起 3',up3:'普通抬起 4',space0:'空格按下 1',space1:'空格按下 2',space_up:'空格抬起',
 enter:'回车按下',enter_up:'回车抬起',backspace:'退格按下',mouse_down0:'鼠标左键按下',mouse_down1:'鼠标右键／中键按下',mouse_up0:'鼠标抬起',
};
for(const [slot,label] of Object.entries(names)) slots.add(new Option(label,slot));
slots.onchange=()=>{typing.pause();typing.src='data:audio/wav;base64,'+TYPING_SOUND_WAV_B64[slots.value as TypingSoundSlot];};slots.onchange(new Event('change'));
const stop=()=>{audios.forEach(audio=>audio.pause());catAudio.setEnabled(false);catAudio.setTypingSoundEnabled(false);chime.stop();status.textContent='已停止试听。';};
document.querySelector<HTMLButtonElement>('#stop')!.onclick=stop;
audios.forEach(audio=>{
 audio.addEventListener('play',()=>{audios.forEach(other=>{if(other!==audio)other.pause();});catAudio.setEnabled(false);chime.stop();status.textContent='正在试听。';});
 audio.addEventListener('error',()=>{status.textContent='音频加载失败，请刷新后重试。';});
});
const generated: [string,()=>void][]=[
 ['戳鼻子／喷嚏（小猫）',()=>catAudio.playBoopSneeze()],
 ['轻碰尾巴（小猫）',()=>catAudio.playTailFlick(false)],
 ['连续碰尾巴（小猫）',()=>catAudio.playTailFlick(true)],
 ['落地轻响（共用）',()=>catAudio.playSoftLand()],
];
for(const [label,play] of generated){const button=document.createElement('button');button.textContent=label;button.onclick=()=>{stop();catAudio.setEnabled(true);play();status.textContent='正在试听：'+label;};document.querySelector('#generated')!.append(button);}
document.querySelector<HTMLButtonElement>('#chime')!.onclick=()=>{stop();void chime.play().then(()=>{status.textContent='正在试听：默认轻铃声。';}).catch(()=>{status.textContent='无法播放，请再点击一次。';});};
window.addEventListener('pagehide',()=>{stop();chime.dispose();});
