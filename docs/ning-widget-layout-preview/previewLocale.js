// Local preview copy is bundled so language switching also works offline.
// The character's name is always Ning outside the original Chinese copy.
const rows = [
  ['陪伴宁', 'WithNing', 'WithNing', 'WithNing', '陪伴Ning'],
  ['滑翔伞宁', 'Paraglider Ning', 'パラグライダーNing', '패러글라이더 Ning', '滑翔傘Ning'],
  ['宁小葵', 'Ning Sunflower', 'Ningひまわり', 'Ning 해바라기', 'Ning小葵'],
  ['显示宁', 'Show Ning', 'Ningを表示', 'Ning 표시', '顯示Ning'],
  ['宁已隐藏', 'Ning is hidden', 'Ningは非表示です', 'Ning이 숨겨졌습니다', 'Ning已隱藏'],
  ['面向宁', 'Face Ning', 'Ning向き', 'Ning 방향', '面向Ning'],
  ['右键设置预览', 'Settings preview', '設定プレビュー', '설정 미리보기', '設定預覽'],
  ['本地互动预览', 'Interactive preview', '操作プレビュー', '인터랙티브 미리보기', '本地互動預覽'],
  ['试点只在此页面生效', 'Changes affect this preview only', '変更はこのプレビューにのみ反映されます', '변경 사항은 이 미리보기에만 적용됩니다', '變更只影響此預覽'],
  ['设置', 'Settings', '設定', '설정', '設定'],
  ['预览系统', 'Preview platform', 'プレビュー環境', '미리보기 플랫폼', '預覽平台'],
  ['预览未授权', 'Preview: not authorized', 'プレビュー：未許可', '미리보기: 권한 없음', '預覽：未授權'],
  ['预览已授权', 'Preview: authorized', 'プレビュー：許可済み', '미리보기: 권한 있음', '預覽：已授權'],
  ['外观', 'Appearance', '外観', '외관', '外觀'],
  ['互动', 'Interaction', '操作', '상호 작용', '互動'],
  ['组件', 'Widgets', 'ウィジェット', '위젯', '元件'],
  ['通用', 'General', '一般', '일반', '一般'],
  ['角色', 'Character', 'キャラクター', '캐릭터', '角色'],
  ['尺寸缩放', 'Size', 'サイズ', '크기', '尺寸縮放'],
  ['不透明度', 'Opacity', '不透明度', '불투명도', '不透明度'],
  ['键盘样式', 'Keyboard layout', 'キーボード配列', '키보드 배열', '鍵盤樣式'],
  ['键盘颜色', 'Keyboard color', 'キーボードの色', '키보드 색상', '鍵盤顏色'],
  ['键盘朝向', 'Keyboard direction', 'キーボードの向き', '키보드 방향', '鍵盤朝向'],
  ['指向设备', 'Pointing device', 'ポインティングデバイス', '포인팅 장치', '指向裝置'],
  ['窗口设置', 'Window', 'ウィンドウ', '창', '視窗設定'],
  ['65% 紧凑', '65% Compact', '65% コンパクト', '65% 컴팩트', '65% 精簡'],
  ['108 全尺寸', '108 Full', '108 フルサイズ', '108 풀사이즈', '108 全尺寸'],
  ['108 键', '108 keys', '108キー', '108키', '108 鍵'],
  ['98 键', '98 keys', '98キー', '98키', '98 鍵'],
  ['白色', 'White', 'ホワイト', '화이트', '白色'],
  ['黑色', 'Black', 'ブラック', '블랙', '黑色'],
  ['面向我', 'Face me', '自分向き', '나를 향함', '面向我'],
  ['鼠标', 'Mouse', 'マウス', '마우스', '滑鼠'],
  ['触控板', 'Trackpad', 'トラックパッド', '트랙패드', '觸控板'],
  ['画板', 'Drawing tablet', 'ペンタブレット', '펜 태블릿', '繪圖板'],
  ['耳机', 'Headphones', 'ヘッドホン', '헤드폰', '耳機'],
  ['关闭', 'Off', 'オフ', '끄기', '關閉'],
  ['自动', 'Auto', '自動', '자동', '自動'],
  ['显示', 'Show', '表示', '표시', '顯示'],
  ['常戴', 'Always on', '常時着用', '항상 착용', '常戴'],
  ['隐藏', 'Hide', '非表示', '숨기기', '隱藏'],
  ['恢复默认', 'Restore default', '初期設定に戻す', '기본값 복원', '恢復預設'],
  ['鼠标穿透锁定', 'Click-through lock', 'クリック透過ロック', '클릭 통과 잠금', '滑鼠穿透鎖定'],
  ['按住 Shift 可暂时选中并操作', 'Hold Shift to select and interact temporarily', 'Shiftを押すと一時的に選択・操作できます', 'Shift를 누르면 잠시 선택하고 조작할 수 있습니다', '按住 Shift 可暫時選取並操作'],
  ['隐藏后，已开启的打字音效和计时器继续运行', 'When hidden, typing sound and the timer keep running', '非表示中も入力音とタイマーは動作します', '숨긴 동안에도 타이핑 소리와 타이머는 계속 작동합니다', '隱藏後，已啟用的打字音效與計時器繼續運作'],
  ['宁已隐藏；已开启的打字音效和计时器继续运行', 'Ning is hidden; typing sound and the timer keep running', 'Ningは非表示です。入力音とタイマーは動作します', 'Ning이 숨겨졌습니다. 타이핑 소리와 타이머는 계속 작동합니다', 'Ning已隱藏；已啟用的打字音效與計時器繼續運作'],
  ['打字键鼠音效', 'Typing and mouse sounds', '入力・マウス音', '타이핑 및 마우스 소리', '打字鍵鼠音效'],
  ['悬浮按键气泡', 'Floating key bubbles', 'キー吹き出し', '떠다니는 키 말풍선', '懸浮按鍵氣泡'],
  ['人物互动音效', 'Character sounds', 'キャラクターの効果音', '캐릭터 상호 작용 소리', '角色互動音效'],
  ['今日敲击次数', 'Today’s keystrokes', '今日の打鍵数', '오늘의 타자 수', '今日敲擊次數'],
  ['输密码时闭眼防窥', 'Close eyes while typing passwords', 'パスワード入力中は目を閉じる', '비밀번호 입력 중 눈 감기', '輸入密碼時閉眼防窺'],
  ['呆米', 'Daimi', 'ダイミー', '다이미', '呆米'],
  ['计时器', 'Timer', 'タイマー', '타이머', '計時器'],
  ['5 秒体验 ▶', '5-second demo ▶', '5秒お試し ▶', '5초 체험 ▶', '5 秒體驗 ▶'],
  ['未开始', 'Not started', '未開始', '시작 전', '尚未開始'],
  ['开始', 'Start', '開始', '시작', '開始'],
  ['暂停', 'Pause', '一時停止', '일시 정지', '暫停'],
  ['继续', 'Resume', '再開', '계속', '繼續'],
  ['重置', 'Reset', 'リセット', '초기화', '重設'],
  ['收起提醒', 'Dismiss reminder', '通知を閉じる', '알림 닫기', '收起提醒'],
  ['体验中', 'Demo running', 'お試し中', '체험 중', '體驗中'],
  ['计时进度', 'Timer progress', 'タイマーの進行状況', '타이머 진행률', '計時進度'],
  ['计时时长（分钟）', 'Timer duration (minutes)', 'タイマー時間（分）', '타이머 시간(분)', '計時時長（分鐘）'],
  ['分钟', 'min', '分', '분', '分鐘'],
  ['音量', 'Volume', '音量', '음량', '音量'],
  ['默认铃声', 'Default chime', '標準チャイム', '기본 벨소리', '預設鈴聲'],
  ['默认提示音', 'Default sound', '標準通知音', '기본 알림음', '預設提示音'],
  ['添加本地音频', 'Add local audio', 'ローカル音声を追加', '로컬 오디오 추가', '新增本機音訊'],
  ['无提示音', 'No sound', '通知音なし', '알림음 없음', '無提示音'],
  ['喝水提醒', 'Water reminder', '水分補給の通知', '물 마시기 알림', '喝水提醒'],
  ['常驻显示', 'Always show', '常に表示', '항상 표시', '常駐顯示'],
  ['提醒时显示', 'Show on reminder', '通知時のみ表示', '알림 때 표시', '提醒時顯示'],
  ['喝了', 'Drank', '飲んだ', '마셨음', '喝了'],
  ['稍后', 'Later', '後で', '나중에', '稍後'],
  ['应用设置', 'App settings', 'アプリ設定', '앱 설정', '應用程式設定'],
  ['始终置顶', 'Always on top', '最前面に表示', '항상 위', '永遠置頂'],
  ['开机启动', 'Launch at startup', '起動時に開く', '시작 시 실행', '開機啟動'],
  ['帧率上限', 'Frame rate', 'フレームレート', '프레임 속도', '影格率上限'],
  ['60 流畅', '60 Smooth', '60 滑らか', '60 부드럽게', '60 流暢'],
  ['30 省电', '30 Saver', '30 省電力', '30 절전', '30 省電'],
  ['界面语言', 'Language', '表示言語', '언어', '介面語言'],
  ['跟随系统', 'Follow system', 'システムに合わせる', '시스템 설정 따르기', '跟隨系統'],
  ['简体中文', '简体中文', '简体中文', '简体中文', '簡體中文'],
  ['辅助功能权限', 'Accessibility permission', 'アクセシビリティの許可', '손쉬운 사용 권한', '輔助使用權限'],
  ['用于辅助功能键鼠监听和互动。', 'Used for accessibility-based keyboard and mouse interaction.', 'アクセシビリティを利用したキーボード・マウス操作に使います。', '손쉬운 사용 기반 키보드·마우스 상호작용에 사용합니다.', '用於輔助使用鍵鼠監聽與互動。'],
  ['未授权；部分键鼠互动可能无法正常工作。', 'Not authorized; some keyboard and mouse interactions may not work.', '未許可のため、一部のキーボード・マウス操作が動作しない場合があります。', '권한이 없어 일부 키보드·마우스 상호작용이 작동하지 않을 수 있습니다.', '未授權；部分鍵鼠互動可能無法正常運作。'],
  ['输入监控权限', 'Input Monitoring permission', '入力監視の許可', '입력 모니터링 권한', '輸入監控權限'],
  ['用于接收全局按键，可能需要单独授权。', 'Used to receive global key presses; separate permission may be needed.', 'グローバルキー入力の取得に使います。別途許可が必要な場合があります。', '전역 키 입력 수신에 사용하며 별도 권한이 필요할 수 있습니다.', '用於接收全域按鍵，可能需要另外授權。'],
  ['未授权；全局按键可能无法正常响应。', 'Not authorized; global key presses may not work.', '未許可のため、グローバルキー入力が動作しない場合があります。', '권한이 없어 전역 키 입력이 작동하지 않을 수 있습니다.', '未授權；全域按鍵可能無法正常回應。'],
  ['允许接收键盘与鼠标操作，才能响应打字互动。', 'Allow keyboard and mouse input so Ning can react.', 'Ningが反応するにはキーボードとマウスの許可が必要です。', 'Ning이 반응하려면 키보드와 마우스 권한이 필요합니다.', '允許接收鍵盤與滑鼠操作，Ning才能回應打字互動。'],
  ['已授权', 'Authorized', '許可済み', '권한 있음', '已授權'],
  ['去开启', 'Open settings', '設定を開く', '설정 열기', '前往開啟'],
  ['网页无法检查', 'App only', 'アプリで確認', '앱에서 확인', '網頁無法檢查'],
  ['重新检查', 'Check again', '再確認', '다시 확인', '重新檢查'],
  ['Mac 运行模式', 'Mac app mode', 'Macの動作モード', 'Mac 실행 모드', 'Mac 執行模式'],
  ['Dock 图标', 'Dock icon', 'Dockアイコン', 'Dock 아이콘', 'Dock 圖示'],
  ['隐藏 Dock', 'Hide Dock', 'Dockを隠す', 'Dock 숨기기', '隱藏 Dock'],
  ['普通应用', 'Regular app', '通常のアプリ', '일반 앱', '一般應用程式'],
  ['切换模式快捷键', 'Mode shortcut', 'モード切替ショートカット', '모드 전환 단축키', '切換模式快捷鍵'],
  ['重置位置', 'Reset position', '位置をリセット', '위치 초기화', '重設位置'],
  ['输入监控诊断（修复按键无响应）', 'Input diagnostics (fix unresponsive keys)', '入力診断（キーが反応しない場合）', '입력 진단(키 입력 문제 해결)', '輸入監控診斷（修復按鍵無反應）'],
  ['诊断', 'Diagnostics', '診断', '진단', '診斷'],
  ['保存报告', 'Save report', 'レポートを保存', '보고서 저장', '儲存報告'],
  ['清空日志', 'Clear logs', 'ログを消去', '로그 지우기', '清空日誌'],
  ['检查更新', 'Check for updates', '更新を確認', '업데이트 확인', '檢查更新'],
  ['下载新版本', 'Download new version', '新版をダウンロード', '새 버전 다운로드', '下載新版本'],
  ['退出', 'Quit', '終了', '종료', '結束'],
  ['时间到啦！', 'Time is up!', '時間です！', '시간이 다 됐어요!', '時間到囉！'],
  ['时间到啦，休息一下吧！', 'Time is up. Take a break!', '時間です。ひと休みしましょう！', '시간이 다 됐어요. 잠깐 쉬세요!', '時間到囉，休息一下吧！'],
  ['点击闹钟收起提醒', 'Click the timer to dismiss', 'タイマーをクリックして閉じる', '타이머를 클릭하여 닫기', '點擊計時器收起提醒'],
  ['键盘', 'Keyboard', 'キーボード', '키보드', '鍵盤'],
  ['位置', 'Position', '位置', '위치', '位置'],
  ['正常', 'Normal', '通常', '일반', '正常'],
  ['左探头', 'Peek left', '左からのぞく', '왼쪽 엿보기', '左探頭'],
  ['右探头', 'Peek right', '右からのぞく', '오른쪽 엿보기', '右探頭'],
  ['大小', 'Size', 'サイズ', '크기', '大小'],
  ['小狗', 'Dog', '犬', '강아지', '小狗'],
  ['水杯', 'Water cup', 'コップ', '물컵', '水杯'],
  ['满杯提醒', 'Full-cup reminder', '満杯の通知', '가득 찬 컵 알림', '滿杯提醒'],
  ['空杯常驻', 'Keep empty cup', '空のコップを常時表示', '빈 컵 항상 표시', '空杯常駐'],
  ['向日葵图', 'Sunflower art', 'ひまわりの絵', '해바라기 그림', '向日葵圖'],
  ['白天', 'Day', '昼', '낮', '白天'],
  ['夜间', 'Night', '夜', '밤', '夜間'],
  ['打字与鼠标', 'Typing and mouse', '入力とマウス', '타이핑과 마우스', '打字與滑鼠'],
  ['点这里后直接打字', 'Click here, then type', 'ここをクリックして入力', '여기를 클릭하고 타이핑', '點這裡後直接打字'],
  ['连续打字演示', 'Typing demo', '入力デモ', '타이핑 시연', '連續打字演示'],
  ['鼠标动作演示', 'Mouse demo', 'マウス操作デモ', '마우스 동작 시연', '滑鼠動作演示'],
  ['重置拖动位置', 'Reset dragged position', 'ドラッグ位置を戻す', '드래그 위치 초기화', '重設拖動位置'],
  ['表情', 'Expressions', '表情', '표정', '表情'],
  ['待机', 'Idle', '待機', '대기', '待機'],
  ['闭眼', 'Eyes closed', '目を閉じる', '눈 감기', '閉眼'],
  ['腮红', 'Blush', '照れ', '볼 붉히기', '臉紅'],
  ['开心', 'Happy', '笑顔', '기쁨', '開心'],
  ['生气', 'Angry', '怒る', '화남', '生氣'],
  ['点鼻子 · 对眼', 'Tap nose · cross eyes', '鼻をタップ · 寄り目', '코 톡 · 눈 모으기', '點鼻子 · 對眼'],
  ['摸下巴', 'Touch chin', 'あごをなでる', '턱 만지기', '摸下巴'],
  ['睡觉', 'Sleep', '寝る', '잠자기', '睡覺'],
  ['唤醒', 'Wake', '起こす', '깨우기', '喚醒'],
  ['收起设置', 'Hide settings', '設定を閉じる', '설정 닫기', '收起設定'],
  ['打开设置', 'Open settings', '設定を開く', '설정 열기', '開啟設定'],
  ['桌宠预览', 'Character preview', 'キャラクタープレビュー', '캐릭터 미리보기', '角色預覽'],
  ['视觉预览控制', 'Visual controls', '表示の調整', '시각 미리보기 설정', '視覺預覽控制'],
  ['组件外观预览', 'Widget appearance', 'ウィジェットの外観', '위젯 외관', '元件外觀預覽'],
  ['模拟密码输入', 'Simulate password entry', 'パスワード入力を再現', '비밀번호 입력 시뮬레이션', '模擬密碼輸入'],
  ['Ning 互动预览', 'Ning interaction preview', 'Ning操作プレビュー', 'Ning 인터랙티브 미리보기', 'Ning互動預覽'],
  ['Ning 及四个组件的互动预览', 'Ning and four interactive widgets', 'Ningと4つのウィジェット', 'Ning과 네 가지 위젯', 'Ning與四個元件的互動預覽'],
  ['Ning、小狗、鼠标及键盘', 'Ning, dog, mouse and keyboard', 'Ning、犬、マウスとキーボード', 'Ning, 강아지, 마우스 및 키보드', 'Ning、小狗、滑鼠與鍵盤'],
  ['点击打字区后按键，或用演示按钮。', 'Click the typing area and press a key, or use a demo button.', '入力欄をクリックしてキーを押すか、デモを使ってください。', '타이핑 영역을 클릭하여 키를 누르거나 시연 버튼을 사용하세요.', '點擊打字區後按鍵，或使用演示按鈕。'],
  ['点击打字区后试打字。鼠标在头部来回轻划可抚摸，轻点鼻子可触发对眼，按住头部或身体可拖动。', 'Click the typing area to try typing. Stroke the head to pet Ning, tap the nose to cross the eyes, or drag the head or body.', '入力欄で打鍵を試せます。頭をなでたり、鼻をタップしたり、頭や体をドラッグできます。', '타이핑 영역에서 입력을 시험하세요. 머리를 쓰다듬고 코를 톡 누르거나 머리와 몸을 드래그할 수 있습니다.', '點擊打字區後試打字。輕撫頭部、點鼻子或拖動頭部與身體。'],
  ['正在加载预览…', 'Loading preview…', 'プレビューを読み込み中…', '미리보기 불러오는 중…', '正在載入預覽…'],
  ['150% 时画面真实放大，拖动空白处可移动查看。', 'At 150%, the scene really enlarges. Drag empty space to pan.', '150%では画面が拡大します。空白をドラッグして移動できます。', '150%에서는 화면이 실제로 확대됩니다. 빈 공간을 드래그하여 이동하세요.', '150% 時畫面會實際放大，拖動空白處可移動查看。'],
  ['150% 可拖动画布空白查看。系统权限、真实 Dock 及窗口置顶需在安装版验证。', 'At 150%, drag empty canvas space to pan. System permissions, the Dock and always-on-top require an installed build.', '150%では空白をドラッグできます。権限、Dock、最前面表示はインストール版で確認してください。', '150%에서 빈 화면을 드래그할 수 있습니다. 권한, Dock, 항상 위 기능은 설치본에서 확인하세요.', '150% 可拖動畫布空白查看。系統權限、Dock 與視窗置頂需在安裝版驗證。'],
  ['开始或暂停计时器', 'Start or pause timer', 'タイマーを開始・一時停止', '타이머 시작 또는 일시 정지', '開始或暫停計時器'],
  ['喝水提醒按钮', 'Water reminder actions', '水分補給の操作', '물 마시기 알림 버튼', '喝水提醒按鈕'],
  ['右键设置', 'Settings panel', '設定パネル', '설정 패널', '設定面板'],
  ['陪伴宁右键设置', 'Companion Ning settings', 'Ningの設定', 'Ning 설정', '陪伴Ning設定'],
  ['陪伴宁设置', 'Companion Ning settings', 'Ningの設定', 'Ning 설정', '陪伴Ning設定'],
  ['设置分区', 'Settings sections', '設定項目', '설정 섹션', '設定分類'],
  ['✓ 已授权', '✓ Authorized', '✓ 許可済み', '✓ 권한 있음', '✓ 已授權'],
  ['↻　重置位置', '↻  Reset position', '↻  位置を戻す', '↻  위치 초기화', '↻  重設位置'],
  ['♢　输入监控诊断（修复按键无响应）', '♢  Input diagnostics (fix unresponsive keys)', '♢  入力診断（キーが反応しない場合）', '♢  입력 진단(키 입력 문제 해결)', '♢  輸入監控診斷（修復按鍵無反應）'],
  ['设置桌宠显示／隐藏快捷键', 'Set Ning show/hide shortcut', 'Ning表示切替のショートカット', 'Ning 표시/숨기기 단축키 설정', '設定Ning顯示／隱藏快捷鍵'],
  ['设置切换模式快捷键', 'Set mode shortcut', 'モード切替ショートカットを設定', '모드 전환 단축키 설정', '設定切換模式快捷鍵'],
  ['恢复默认模式快捷键', 'Restore default mode shortcut', '標準のショートカットに戻す', '기본 모드 단축키 복원', '恢復預設模式快捷鍵'],
  ['恢复默认快捷键', 'Restore default shortcut', '標準のショートカットに戻す', '기본 단축키 복원', '恢復預設快捷鍵'],
  ['重置位置到右下角', 'Reset position to bottom right', '右下に位置を戻す', '오른쪽 아래로 위치 초기화', '重設位置到右下角'],
  ['时间到', 'Time is up', '時間です', '시간 종료', '時間到'],
  ['5 秒体验中', '5-second demo running', '5秒お試し中', '5초 체험 중', '5 秒體驗中'],
  ['下次提醒', 'Next reminder', '次の通知', '다음 알림', '下次提醒'],
  ['稍后提醒', 'Remind later', '後で通知', '나중에 알림', '稍後提醒'],
  ['到点显示', 'Show when due', '時間になったら表示', '알림 시간에 표시', '到點顯示'],
  ['已关闭', 'Off', 'オフ', '꺼짐', '已關閉'],
  ['已喝 · 空杯', 'Drank · empty cup', '飲みました · 空のコップ', '마셨음 · 빈 컵', '已喝 · 空杯'],
  ['时间到 · 满杯提醒', 'Time is up · full cup', '時間です · 満杯の通知', '시간 종료 · 가득 찬 컵', '時間到 · 滿杯提醒'],
  ['探头时隐藏', 'Hidden while peeking', 'のぞき中は非表示', '엿보기 중 숨김', '探頭時隱藏'],
  ['尺寸缩放恢复 100%', 'Reset size to 100%', 'サイズを100%に戻す', '크기를 100%로 초기화', '尺寸縮放恢復 100%'],
  ['不透明度恢复 100%', 'Reset opacity to 100%', '不透明度を100%に戻す', '불투명도를 100%로 초기화', '不透明度恢復 100%'],
  ['查看奶油黄图标草稿', 'View cream-yellow icon draft', 'クリーム色のアイコン案を表示', '크림색 아이콘 초안 보기', '查看奶油黃圖示草稿'],
  ['已轻点下巴；来回轻划可以抚摸。', 'Chin tapped; stroke back and forth to pet Ning.', 'あごをタップしました。軽くなでることもできます。', '턱을 톡 눌렀습니다. 앞뒤로 쓰다듬어 주세요.', '已輕點下巴；來回輕撫可以互動。'],
  ['轻点鼻子：对眼。', 'Nose tapped: crossed eyes.', '鼻をタップ：寄り目。', '코 톡: 눈 모으기.', '輕點鼻子：對眼。'],
  ['已轻点人物。', 'Character tapped.', 'キャラクターをタップしました。', '캐릭터를 톡 눌렀습니다.', '已輕點角色。'],
  ['已触发摸头开心：可继续在头部来回轻划。', 'Head petting triggered a happy reaction. Keep stroking.', '頭をなでて喜びました。続けてなでられます。', '머리를 쓰다듬어 기뻐합니다. 계속 쓰다듬어 보세요.', '摸頭後開心了：可以繼續輕撫頭部。'],
  ['正在试打字；可观察键帽下压、双手动作和表情。', 'Typing demo: watch the keys, hands and expressions.', '入力中：キー、両手、表情を確認できます。', '입력 중: 키와 손, 표정을 확인하세요.', '正在試打字；可觀察按鍵、雙手與表情。'],
  ['正在演示左右手打字、按键变色、手臂抬起与回位。', 'Showing left and right hand typing, key color, arm lift and return.', '左右の手、キーの色、腕の動きを表示中です。', '양손 타이핑, 키 색상, 팔 올리기와 복귀를 시연 중입니다.', '正在演示左右手打字、按鍵變色、手臂抬起與回位。'],
  ['正在演示鼠标跟随、伸手和点击。', 'Showing mouse tracking, reaching and clicking.', 'マウス追従、腕の伸び、クリックを表示中です。', '마우스 따라가기, 팔 뻗기와 클릭을 시연 중입니다.', '正在演示滑鼠跟隨、伸手與點擊。'],
  ['人物已回到预览中心。按住身体或头部拖动可测试晃动。', 'Ning is centered. Drag the head or body to test the sway.', 'Ningを中央に戻しました。頭や体をドラッグして揺れを確認できます。', 'Ning을 가운데로 옮겼습니다. 머리나 몸을 드래그하여 흔들림을 확인하세요.', 'Ning已回到預覽中心。拖動頭部或身體可測試晃動。'],
  ['正在拖动人物：观察身体摇晃，松手后会回弹。', 'Dragging Ning: watch the sway and release bounce.', 'Ningをドラッグ中：揺れと戻りを確認してください。', 'Ning 드래그 중: 흔들림과 놓은 뒤 복귀를 확인하세요.', '正在拖動Ning：觀察身體晃動與放開後的回彈。'],
  ['已松手：观察落地回弹。点击「重置拖动位置」可再试。', 'Released: watch the bounce. Reset the dragged position to try again.', '離しました。跳ね返りを確認し、位置を戻して再試行できます。', '놓았습니다. 튕겨 돌아오는 모습을 확인하고 위치를 초기화하여 다시 시도하세요.', '已放開：觀察回彈。重設拖動位置可再試。'],
  ['模拟未授权状态', 'Simulate missing permission', '未許可を再現', '권한 없음 시뮬레이션', '模擬未授權狀態'],
  ['恢复已授权状态', 'Restore authorized state', '許可済みに戻す', '권한 있음으로 복원', '恢復已授權狀態'],
  ['尚未授权，宁暂时无法响应键盘与鼠标操作。', 'Not authorized. Ning cannot respond to keyboard or mouse input yet.', '未許可です。Ningはまだキーボードとマウスに反応できません。', '권한이 없습니다. Ning이 아직 키보드와 마우스에 반응할 수 없습니다.', '尚未授權，Ning暫時無法回應鍵盤與滑鼠操作。'],
  ['辅助功能权限 · 模拟窗口', 'Accessibility · simulated window', 'アクセシビリティ · 模擬ウィンドウ', '손쉬운 사용 · 모의 창', '輔助使用權限 · 模擬視窗'],
  ['输入监控权限 · 模拟窗口', 'Input Monitoring · simulated window', '入力監視 · 模擬ウィンドウ', '입력 모니터링 · 모의 창', '輸入監控權限 · 模擬視窗'],
  ['系统设置 → 隐私与安全性 → 辅助功能', 'System Settings → Privacy & Security → Accessibility', 'システム設定 → プライバシーとセキュリティ → アクセシビリティ', '시스템 설정 → 개인정보 보호 및 보안 → 손쉬운 사용', '系統設定 → 隱私權與安全性 → 輔助使用'],
  ['系统设置 → 隐私与安全性 → 输入监控', 'System Settings → Privacy & Security → Input Monitoring', 'システム設定 → プライバシーとセキュリティ → 入力監視', '시스템 설정 → 개인정보 보호 및 보안 → 입력 모니터링', '系統設定 → 隱私權與安全性 → 輸入監控'],
  ['未授权', 'Not authorized', '未許可', '권한 없음', '未授權'],
  ['这是网页演示，不会修改电脑的系统权限。', 'This is a web demo. It does not change system permissions.', 'これはウェブ上のデモで、システムの許可は変更しません。', '웹 시연이며 컴퓨터의 시스템 권한을 변경하지 않습니다.', '這是網頁演示，不會修改電腦的系統權限。'],
  ['模拟开启权限', 'Simulate authorization', '許可を再現', '권한 허용 시뮬레이션', '模擬開啟權限'],
  ['关闭模拟窗口', 'Close simulated window', '模擬ウィンドウを閉じる', '모의 창 닫기', '關閉模擬視窗'],
  ['直接输入显示宁快捷键', 'Type Ning visibility shortcut', 'Ning表示のショートカットを入力', 'Ning 표시 단축키 직접 입력', '直接輸入Ning顯示快捷鍵'],
  ['直接输入 Dock 图标快捷键', 'Type Dock icon shortcut', 'Dockアイコンのショートカットを入力', 'Dock 아이콘 단축키 직접 입력', '直接輸入 Dock 圖示快捷鍵'],
  ['保存', 'Save', '保存', '저장', '儲存'],
  ['取消', 'Cancel', 'キャンセル', '취소', '取消'],
  ['请按键', 'Press a key', 'キーを押してください', '키를 누르세요', '請按鍵'],
  ['按任意主键或组合键；若被浏览器拦截，可在下方填写。', 'Press any main key or combination. If the browser blocks it, type it below.', '任意のキーまたは組み合わせを押してください。ブラウザに遮られる場合は下に入力してください。', '아무 키 또는 조합을 누르세요. 브라우저에서 차단하면 아래에 입력하세요.', '按任意主鍵或組合鍵；若被瀏覽器攔截，可在下方填寫。'],
  ['已识别修饰键，请继续按主键。', 'Modifier detected. Press the main key next.', '修飾キーを認識しました。続けて主キーを押してください。', '보조 키를 인식했습니다. 이어서 주 키를 누르세요.', '已識別修飾鍵，請繼續按主鍵。'],
  ['浏览器没有提供这个按键；请在下方直接填写。', 'The browser did not report that key. Type it below instead.', 'ブラウザからキーを取得できません。下に直接入力してください。', '브라우저가 해당 키를 전달하지 않았습니다. 아래에 직접 입력하세요.', '瀏覽器沒有提供此按鍵；請在下方直接填寫。'],
  ['请输入一个主键，或如 Shift＋J、Option＋J 的组合。', 'Enter a main key or a combination such as Shift+J or Option+J.', 'キー単体、またはShift+JやOption+Jなどの組み合わせを入力してください。', '키 하나 또는 Shift+J, Option+J 같은 조합을 입력하세요.', '請輸入一個主鍵，或如 Shift＋J、Option＋J 的組合。'],
  ['按组合键；如被浏览器拦截，可在下方直接填写。Esc 取消', 'Press a combination, or type it below if the browser blocks it. Esc cancels.', 'キーの組み合わせを押すか、下に入力してください。Escで取消。', '단축키 조합을 누르거나 아래에 직접 입력하세요. Esc로 취소.', '按組合鍵；若被瀏覽器攔截，可在下方直接填寫。Esc 取消'],
  ['请输入如 Shift＋J、Option＋J 或 Control＋J 的组合；单独字母会影响正常打字', 'Enter a combination such as Shift+J, Option+J or Control+J. A letter alone would interfere with typing.', 'Shift+J、Option+J、Control+Jなどを入力してください。文字キーだけでは通常の入力に影響します。', 'Shift+J, Option+J 또는 Control+J 같은 조합을 입력하세요. 글자 하나만 지정하면 타이핑에 방해됩니다.', '請輸入如 Shift＋J、Option＋J 或 Control＋J 的組合；單獨字母會影響正常打字'],
  ['请配合 Command、Control、Option 或 Shift；也可使用功能键', 'Use Command, Control, Option or Shift; function keys also work.', 'Command、Control、Option、Shift、またはファンクションキーを使用してください。', 'Command, Control, Option, Shift 또는 기능 키를 사용하세요.', '請配合 Command、Control、Option 或 Shift；也可使用功能鍵'],
  ['快捷键已被占用，请换一个组合', 'Shortcut already in use. Choose another.', 'このショートカットは使用中です。別の組み合わせを選んでください。', '이미 사용 중인 단축키입니다. 다른 조합을 선택하세요.', '快捷鍵已被佔用，請換一個組合'],
];

const columns = { 'zh-CN': 0, 'en-US': 1, 'ja-JP': 2, 'ko-KR': 3, 'zh-TW': 4 };
const catalog = new Map(rows.map(row => [row[0], row]));
const originals = new WeakMap();
let active = 'zh-CN';

export function resolvePreviewLocale(setting = 'auto') {
  const raw = setting === 'auto' ? (navigator.languages?.[0] || navigator.language || 'zh-CN') : setting;
  const tag = raw.toLowerCase().replace('_', '-');
  if (tag.startsWith('zh')) return /hant|tw|hk|mo/.test(tag) ? 'zh-TW' : 'zh-CN';
  if (tag.startsWith('ja')) return 'ja-JP';
  if (tag.startsWith('ko')) return 'ko-KR';
  return 'en-US';
}

export function previewText(chinese, setting = active) {
  const locale = resolvePreviewLocale(setting);
  if (locale === 'zh-CN') return chinese;
  const row = catalog.get(chinese);
  if (row) return row[columns[locale]];
  const replacements = [
    [/^计时中 · 共 (\d+) 分钟$/, ['Running · $1 min', '計時中 · $1分', '진행 중 · $1분', '計時中 · 共 $1 分鐘']],
    [/^已暂停 · 共 (\d+) 分钟$/, ['Paused · $1 min', '一時停止 · $1分', '일시 정지 · $1분', '已暫停 · 共 $1 分鐘']],
    [/^今日已敲 ([\d,]+) 次$/, ['Typed $1 times today', '今日の打鍵 $1 回', '오늘 타자 $1회', '今日已敲 $1 次']],
    [/^时间到 · 请休息一下$/, ['Time is up · take a break', '時間です · ひと休み', '시간 종료 · 잠깐 쉬세요', '時間到 · 休息一下']],
    [/^已触发「(.+)」。$/, ['Triggered “$1”.', '「$1」を表示しました。', '“$1” 실행됨.', '已觸發「$1」。']],
    [/^已保存 (.+)；输入对应大写字母时也会触发$/, ['Saved $1; typing that uppercase letter will also trigger it.', '$1を保存しました。対応する大文字の入力時にも発動します。', '$1 저장됨. 해당 대문자를 입력할 때도 실행됩니다.', '已儲存 $1；輸入對應大寫字母時也會觸發']],
    [/^已保存 (.+)$/, ['Saved $1', '$1を保存しました', '$1 저장됨', '已儲存 $1']],
    [/^(未开始|下次提醒|已暂停|稍后提醒|5 秒体验中) · (空杯常驻|到点显示)$/, ['$1 · $2', '$1 · $2', '$1 · $2', '$1 · $2']],
    [/^键盘可见宽 ([\d.]+) px · 计时器 ([\d.]+) px（数字 ([\d.]+) px） · 水杯 ([\d.]+) × ([\d.]+) px · 宁小葵 (.+) · 小狗保留原图大小$/, [
      'Keyboard $1 px · Timer $2 px (digits $3 px) · Cup $4 × $5 px · Ning Sunflower $6 · Daimi at original size',
      'キーボード $1 px · タイマー $2 px（数字 $3 px）· コップ $4 × $5 px · Ningひまわり $6 · ダイミーは原寸大',
      '키보드 $1 px · 타이머 $2 px(숫자 $3 px) · 컵 $4 × $5 px · Ning 해바라기 $6 · 다이미 원본 크기',
      '鍵盤 $1 px · 計時器 $2 px（數字 $3 px）· 水杯 $4 × $5 px · Ning小葵 $6 · 呆米維持原圖大小',
    ]],
  ];
  for (const [pattern, values] of replacements) if (pattern.test(chinese)) {
    if (pattern.source.startsWith('^(未开始')) {
      const [, status, mode] = chinese.match(pattern);
      return `${previewText(status, locale)} · ${previewText(mode, locale)}`;
    }
    return chinese.replace(pattern, values[columns[locale] - 1]);
  }
  return chinese.replaceAll('宁', 'Ning');
}

export function setPreviewLocale(setting, root = document) {
  active = resolvePreviewLocale(setting);
  root.documentElement.lang = active;
  root.title = root.body?.querySelector('#live-settings')
    ? `${previewText('陪伴宁')} · ${previewText('本地互动预览')}`
    : `${previewText('陪伴宁')} · ${previewText('右键设置预览')}`;
  translatePreview(root);
}

export function translatePreview(root = document) {
  const walker = root.createTreeWalker(root.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    if (node.parentElement?.closest('script,style')) continue;
    const previous = originals.get(node);
    const current = node.nodeValue;
    const source = previous && current === previous.translation ? previous.source : current;
    const match = source.match(/^(\s*)(.*?)(\s*)$/s);
    if (!match || !match[2]) continue;
    const result = match[1] + previewText(match[2]) + match[3];
    originals.set(node, { source, translation: result });
    if (current !== result) node.nodeValue = result;
  }
  root.querySelectorAll('[title],[aria-label],[placeholder]').forEach(element => {
    for (const name of ['title', 'aria-label', 'placeholder']) {
      const current = element.getAttribute(name);
      if (!current) continue;
      const key = `previewOriginal${name === 'title' ? 'Title' : name === 'placeholder' ? 'Placeholder' : 'Label'}`;
      const prior = element.dataset[key];
      const last = element.dataset[key + 'Translation'];
      const source = prior && current === last ? prior : current;
      element.dataset[key] = source;
      const result = previewText(source);
      element.dataset[key + 'Translation'] = result;
      if (current !== result) element.setAttribute(name, result);
    }
  });
}
