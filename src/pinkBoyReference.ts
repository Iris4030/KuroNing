/** Labels only: the body and physical devices underneath are one complete
 * engine frame. Coordinates are measured from that frame's registration. */
export interface PinkReferencePoints {
  shoulders: { left: { x: number; y: number }; right: { x: number; y: number } };
  keyboard: { x: number; y: number };
  mouse: { x: number; y: number };
  layout: string;
  view: string;
}

export function annotatePinkBoyReference(canvas: HTMLCanvasElement, points: PinkReferencePoints): void {
  const ctx = canvas.getContext('2d')!;
  const orange = '#d87524', blue = '#246ca6', green = '#237f69';
  const coordinates = (p: { x: number; y: number }) => `（${Math.round(p.x)}, ${Math.round(p.y)}）`;
  const text = (value: string, x: number, y: number, size = 25, color = '#263b4d', align: CanvasTextAlign = 'left') => {
    ctx.save();ctx.font = `${size}px system-ui, sans-serif`;ctx.fillStyle = color;ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';ctx.fillText(value, x, y);ctx.restore();
  };
  const box = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.save();ctx.fillStyle = '#fff';ctx.strokeStyle = color;ctx.lineWidth = 2;
    ctx.beginPath();ctx.roundRect(x, y, w, h, 10);ctx.fill();ctx.stroke();ctx.restore();
  };
  const line = (points: number[][], color: string) => {
    ctx.save();ctx.strokeStyle = color;ctx.lineWidth = 2.5;ctx.lineJoin = 'round';ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));ctx.stroke();ctx.restore();
  };
  const dot = (p: { x: number; y: number }, color: string, r = 8) => {
    ctx.save();ctx.beginPath();ctx.arc(p.x, p.y, r, 0, Math.PI * 2);ctx.lineWidth = 6;
    ctx.strokeStyle = '#fff';ctx.stroke();ctx.fillStyle = color;ctx.fill();ctx.restore();
  };
  text('人物定位图  |  1080 × 1456 px', 30, 47, 32);
  text(`${points.layout === '65' ? '65% 紧凑' : '108 全尺寸'} · ${points.view} · 完整引擎与实体键鼠`, 30, 87, 24, '#5c6a78');
  text('坐标原点：左上角（0, 0）  ·  左右按画面左右', 30, 122, 23, '#5c6a78');
  const { left, right } = points.shoulders;
  line([[left.x, left.y], [236, left.y], [220, 841]], orange);
  line([[right.x, right.y], [772, right.y], [792, 841]], orange);
  box(22, 777, 214, 74, orange);text('左肩连接中心', 38, 807, 25, orange);text(coordinates(left), 38, 836, 24);
  box(782, 777, 274, 74, orange);text('右肩连接中心', 798, 807, 25, orange);text(coordinates(right), 798, 836, 24);
  dot(left, orange);dot(right, orange);
  const m = points.mouse;
  line([[m.x, m.y - 19], [m.x, 1040], [145, 1021]], green);
  box(22, 947, 214, 82, green);text('鼠标中心', 38, 979, 25, green);text(coordinates(m), 38, 1011, 24);dot(m, green, 5);
  const k = points.keyboard;dot(k, blue, 5);
  line([[k.x + 12, k.y], [980, k.y], [980, 1393], [825, 1393]], blue);
  box(300, 1367, 525, 57, blue);text(`键盘定位中心${coordinates(k)}`, 562, 1391, 25, blue, 'center');
  text('与本地运行共用同一份定位和渲染流程', 562, 1414, 21, '#5c6a78', 'center');
  text('完整身体保留在键盘后方；肩点与键鼠标记不合进人物 PNG。', 540, 1448, 21, '#45586a', 'center');
}
