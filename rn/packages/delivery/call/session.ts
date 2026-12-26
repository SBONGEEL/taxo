// **الصوتُ بين الهاتفين** — ما يفعله `customer-app/src/lib/call-session.ts` لمكالمة الرحلة، بمكتبة الهاتف. يعرف الاتصالَ وحدَه ويقول ما وقع.
// والإشاراتُ تصله بترتيبها ومرّةً واحدة (`Calls.tsx` يقرؤها من صندوقها في الخادم).
import { PermissionsAndroid } from 'react-native';
import { type MediaStream, RTCIceCandidate, RTCPeerConnection, RTCSessionDescription, mediaDevices } from 'react-native-webrtc';

import type { IceServer, SignalKind } from './types';

/** مهلةُ الاتصال بعد الردّ */
const JOIN_MS = 20_000;
/** انقطاعٌ أقصرُ منها ضعفٌ لا فشل: الصوتُ يعود وحدَه بعد نفقٍ أو مصعد */
const WEAK_MS = 8_000;

export interface Told {
  on: () => void;
  weak: (weak: boolean) => void;
  broken: () => void;
}

export class NoMicrophone extends Error {}

/** الميكروفون — ومن رفضه يُقال له لماذا لا تعمل المكالمة */
export async function microphone(): Promise<MediaStream> {
  const answer = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO!);
  if (answer !== PermissionsAndroid.RESULTS.GRANTED) throw new NoMicrophone();
  return mediaDevices.getUserMedia({ audio: true, video: false });
}

/** يُطفئ الميكروفون: مؤشّرُه لا يبقى مضاءً بعد مكالمةٍ انتهت */
export function silence(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop();
  stream.release();
}

interface PeerEvents {
  addEventListener: (name: string, run: (event: { candidate?: RTCIceCandidate | null }) => void) => void;
}

export class Session {
  private readonly peer: RTCPeerConnection;
  /** وصلوا قبل وصف الطرف الآخر */
  private waiting: RTCIceCandidate[] = [];
  private described = false;
  private joined = false;
  private closed = false;
  private joinTimer: ReturnType<typeof setTimeout> | undefined;
  private weakTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    iceServers: IceServer[],
    private readonly local: MediaStream,
    private readonly send: (kind: SignalKind, payload: Record<string, unknown>) => Promise<unknown>,
    private readonly tell: Told,
  ) {
    this.peer = new RTCPeerConnection({ iceServers });
    for (const track of local.getAudioTracks()) this.peer.addTrack(track, local);
    const events = this.peer as unknown as PeerEvents;
    events.addEventListener('icecandidate', ({ candidate }) => {
      // ما لم يصل منها تحكم فيه مهلةُ الاتصال
      if (candidate && !this.closed) void this.send('ice', candidate.toJSON() as unknown as Record<string, unknown>).catch(() => undefined);
    });
    events.addEventListener('iceconnectionstatechange', () => this.look());
  }

  /** بلا عرضٍ لا مكالمة: سقوطُه يُقال لمن بدأ */
  async offer(): Promise<void> {
    const made = (await this.peer.createOffer()) as RTCSessionDescription;
    await this.peer.setLocalDescription(made);
    await this.send('offer', { type: made.type, sdp: made.sdp });
  }

  async hear(kind: SignalKind, payload: Record<string, unknown>): Promise<void> {
    if (this.closed) return;
    if (kind === 'ice') {
      const candidate = new RTCIceCandidate(payload as ConstructorParameters<typeof RTCIceCandidate>[0]);
      if (this.described) await this.peer.addIceCandidate(candidate).catch(() => undefined);
      else this.waiting.push(candidate);
      return;
    }
    if (this.described) return;
    await this.peer.setRemoteDescription(new RTCSessionDescription(payload as { type: string; sdp: string }));
    this.described = true;
    for (const candidate of this.waiting.splice(0)) await this.peer.addIceCandidate(candidate).catch(() => undefined);
    if (kind === 'answer') return;
    const answer = (await this.peer.createAnswer()) as RTCSessionDescription;
    await this.peer.setLocalDescription(answer);
    await this.send('answer', { type: answer.type, sdp: answer.sdp });
  }

  /** من لحظة الردّ */
  expect(): void {
    clearTimeout(this.joinTimer);
    this.joinTimer = setTimeout(() => {
      if (!this.joined) this.fail();
    }, JOIN_MS);
  }

  mute(muted: boolean): void {
    for (const track of this.local.getAudioTracks()) track.enabled = !muted;
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.joinTimer);
    clearTimeout(this.weakTimer);
    silence(this.local);
    this.peer.close();
  }

  private look(): void {
    if (this.closed) return;
    const state = this.peer.iceConnectionState;
    if (state === 'connected' || state === 'completed') {
      clearTimeout(this.weakTimer);
      this.weakTimer = undefined;
      this.tell.weak(false);
      if (!this.joined) {
        this.joined = true;
        clearTimeout(this.joinTimer);
        this.tell.on();
      }
    } else if (state === 'failed') this.fail();
    else if (state === 'disconnected' && this.joined) {
      this.tell.weak(true);
      this.weakTimer ??= setTimeout(() => this.fail(), WEAK_MS);
    }
  }

  private fail(): void {
    if (!this.closed) this.tell.broken();
  }
}
