export interface AudioOutputInfo {
  available: boolean;
  deviceName: string | null;
  dataSource: string | null;
  transport: string | null;
  outputTerminals?: string[];
}

const headphones = /headphones?|headsets?|earphones?|earbuds?|airpods|powerbeats|beats (solo|studio|fit|flex)|quietcomfort|\b(?:wh|wf|mdr)[ -]?\d|\bqc[ -]?\d|arctis|hyperx cloud|razer kraken|耳机|耳機|ヘッドホン|イヤホン|헤드폰|이어폰/i;
const speakers = /speakers?|loudspeaker|soundbar|soundlink|beats pill|扬声器|喇叭|揚聲器|スピーカー|스피커/i;
const virtual = /virtual|aggregate|loopback|blackhole|soundflower|recording plug-in|filmage|teams audio|zoomaudio|虚拟|聚集|虛擬/i;

/** Unknown audio interfaces and Bluetooth speakers are never assumed to be headphones. */
export function usesHeadphoneOutput(output: AudioOutputInfo): boolean | null {
  if (!output.available) return null;
  if (virtual.test(output.deviceName ?? '')) return null;
  if (headphones.test(output.dataSource ?? '')) return true;
  if (speakers.test(output.dataSource ?? '')) return false;
  const terminals = output.outputTerminals ?? [];
  if (terminals.includes('hdph') && !terminals.some(t=>['spkr','lfes','rspk','hdmi','dprt'].includes(t))) return true;
  if (terminals.some(t=>['spkr','lfes','rspk','hdmi','dprt'].includes(t)) && !terminals.includes('hdph')) return false;
  if (speakers.test(output.deviceName ?? '')) return false;
  if (headphones.test(output.deviceName ?? '')) return true;
  if (['hdmi', 'dprt', 'airp'].includes(output.transport?.trim() ?? '')) return false;
  return null;
}
