import { positionClockReminder } from './clockReminderLayout';
import { usesHeadphoneOutput, type AudioOutputInfo } from './headphoneOutput';
import { MY_RELEASES_URL, ownReleasePage } from './appRelease';

export function runTestingFixChecks() {
  let checks=0;const failures:string[]=[];
  const assert=(ok:unknown,message:string)=>{checks++;if(!ok)failures.push(message);};
  for(const [width,height] of [[84,88],[200,150],[420,440],[540,456],[800,600]]) {
    const v={left:17,top:23,right:17+width,bottom:23+height};
    for(const side of ['none','left','right'] as const) for(const nx of [0,.5,1])for(const ny of [0,.5,1])
      for(const h of [60,90,500]) {
        const c={left:v.left+nx*(width-26),top:v.top+ny*(height-26),right:0,bottom:0};
        c.right=c.left+26;c.bottom=c.top+26;
        const p=positionClockReminder(v,c,180,h,side);
        assert(p.x>=v.left&&p.y>=v.top&&p.x+p.width<=v.right&&p.y+p.height<=v.bottom,
          `提醒框完整落在窗口内 ${width}/${height}/${side}/${nx}/${ny}/${h}`);
      }
  }
  const clock={left:5,top:376,right:51,bottom:422};
  const cup={left:59,top:380,right:111,bottom:428},buttons={left:119,top:376,right:171,bottom:426};
  const reminder=positionClockReminder({left:0,top:0,right:420,bottom:440},clock,180,56,'left',[cup,buttons]);
  assert([cup,buttons].every(b=>!(reminder.x<b.right&&reminder.x+reminder.width>b.left&&reminder.y<b.bottom&&reminder.y+reminder.height>b.top)),
    '同时提醒时，时钟提示不盖住喝水按钮');
  const aboveTimer=positionClockReminder({left:0,top:0,right:420,bottom:440},
    {left:300,top:320,right:346,bottom:366},180,56,'none',
    [{left:150,top:200,right:350,bottom:315}]);
  assert(aboveTimer.y+aboveTimer.height<=312&&aboveTimer.x===166,
    '无障碍物时，计时结束提醒显示在计时器正上方');
  const output=(patch:Partial<AudioOutputInfo>):AudioOutputInfo=>({available:true,deviceName:null,dataSource:null,transport:null,...patch});
  const cases:[Partial<AudioOutputInfo>,boolean|null][]=[
    [{deviceName:'AirPods Pro',transport:'blue'},true],
    [{deviceName:'Bose SoundLink',transport:'blue'},false],
    [{deviceName:'USB Audio',outputTerminals:['hdph']},true],
    [{deviceName:'USB Audio',outputTerminals:['spkr']},false],
    [{deviceName:'USB Audio',outputTerminals:['line']},null],
    [{deviceName:'Custom Device',outputTerminals:['hdph','spkr']},null],
    [{deviceName:'Built-in Output',dataSource:'Headphones'},true],
    [{deviceName:'Built-in Output',dataSource:'Internal Speakers'},false],
    [{deviceName:'BlackHole Headphones',outputTerminals:['hdph']},null],
    [{deviceName:'Display',transport:'hdmi'},false],
    [{available:false,deviceName:'AirPods'},null],
    [{deviceName:'我的耳机'},true],
    [{deviceName:'蓝牙扬声器'},false],
  ];
  for(const [patch,expected] of cases)assert(usesHeadphoneOutput(output(patch))===expected,`耳机输出判定 ${JSON.stringify(patch)}`);
  // A change back to speakers/unknown must clear the previously visible headset.
  assert(cases.slice(2,5).map(([p])=>usesHeadphoneOutput(output(p))===true).join() === 'true,false,false',
    '耳机→扬声器→未知设备不会残留耳机显示');
  for(const url of [null,'https://github.com/qianyiai/KuroCat/releases/latest','https://kurocat.org/releases/',
    'https://github.com/Iris4030/KuroNing-other/releases/latest','http://github.com/Iris4030/KuroNing/releases/latest'])
    assert(ownReleasePage(url)===MY_RELEASES_URL,'所有旧下载入口回到自己的仓库');
  const own='https://github.com/Iris4030/KuroNing/releases/tag/v5.1.5';
  assert(ownReleasePage(own)===own,'自己的具体发布版本链接可保留');
  return {checks,failures,passed:!failures.length,text:`测试问题回归：${checks} 项检查，${failures.length} 项失败${failures.length?'\n'+failures.slice(0,10).join('\n'):''}`};
}
