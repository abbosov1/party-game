import { Alert } from 'react-native';
import { wsService } from './websocket';

export type VoiceChannel = 'all' | 'team' | 'ghost';
export type MicMode = 'ptt' | 'open_mic';

export interface VoiceState {
  micMode: MicMode;
  isMicMuted: boolean;
  channel: VoiceChannel;
  isSpeakerMuted: boolean;
  speakerChannel: 'all' | 'team';
  localMutedPlayerIds: string[];
  playerVolumes: Record<string, number>;
  activeSpeaker: { id: string; name: string; channel?: string } | null;
  speakingPlayerIds: string[];
  isTransmitting: boolean;
  streamingSeconds: number;
  isVoIPActive: boolean;
  isRecording?: boolean;
  recordingSeconds?: number;
}

type VoiceListener = (state: VoiceState) => void;
type VoipBridgeSender = (command: any) => void;

class RealtimeVoIPService {
  private micMode: MicMode = 'open_mic';
  private isMicMuted: boolean = true; // Default OFF/MUTED upon entering lobby/room
  private channel: VoiceChannel = 'all';
  private isSpeakerMuted: boolean = true; // Default OFF/MUTED upon entering lobby/room
  private speakerChannel: 'all' | 'team' = 'all';
  private localMutedPlayerIds: Set<string> = new Set();
  private playerVolumes: Map<string, number> = new Map();
  private activeSpeaker: { id: string; name: string; channel?: string } | null = null;
  private speakingPlayerIds: Set<string> = new Set();
  private speakingClearTimers: Map<string, NodeJS.Timeout> = new Map();

  private isTransmitting: boolean = false;
  private streamingSeconds: number = 0;
  private streamTimer: NodeJS.Timeout | null = null;

  private listeners: Set<VoiceListener> = new Set();
  private bridgeSender: VoipBridgeSender | null = null;
  private unsubscribeWs: (() => void) | null = null;

  constructor() {
    this.init();
  }

  private init() {
    // Listen to game WebSocket for speaking notifications from all players
    this.unsubscribeWs = wsService.subscribe((data) => {
      if (!data) return;

      if (data.type === 'live_audio_chunk') {
        const pid = data.sender_id;
        this.speakingPlayerIds.add(pid);
        this.activeSpeaker = {
          id: pid,
          name: data.sender_name || 'Player',
          channel: data.channel,
        };
        if (this.speakingClearTimers.has(pid)) {
          clearTimeout(this.speakingClearTimers.get(pid)!);
        }
        const timer = setTimeout(() => {
          this.speakingPlayerIds.delete(pid);
          if (this.activeSpeaker?.id === pid) {
            this.activeSpeaker = null;
          }
          this.notify();
        }, 1200);
        this.speakingClearTimers.set(pid, timer);
        this.notify();
      } else if (data.type === 'player_speaking_update') {
        const pid = data.player_id;
        if (data.speaking) {
          this.speakingPlayerIds.add(pid);
          this.activeSpeaker = {
            id: pid,
            name: data.player_name || 'Player',
            channel: data.channel,
          };

          if (this.speakingClearTimers.has(pid)) {
            clearTimeout(this.speakingClearTimers.get(pid)!);
          }
          const timer = setTimeout(() => {
            this.speakingPlayerIds.delete(pid);
            if (this.activeSpeaker?.id === pid) {
              this.activeSpeaker = null;
            }
            this.notify();
          }, 2500);
          this.speakingClearTimers.set(pid, timer);
        } else {
          this.speakingPlayerIds.delete(pid);
          if (this.activeSpeaker?.id === pid) {
            this.activeSpeaker = null;
          }
        }
        this.notify();
      }
    });
  }

  public registerBridge(sender: VoipBridgeSender) {
    this.bridgeSender = sender;
    this.syncToBridge();
  }

  public unregisterBridge() {
    this.bridgeSender = null;
  }

  public syncToBridge() {
    this.sendBridgeCommand({ type: 'set_mic_muted', muted: this.isMicMuted });
    this.sendBridgeCommand({ type: 'set_speaker_muted', muted: this.isSpeakerMuted });
    this.sendBridgeCommand({ type: 'set_channel', channel: this.channel });
    this.localMutedPlayerIds.forEach((pid) => {
      this.sendBridgeCommand({ type: 'mute_player', playerId: pid, muted: true });
    });
    this.playerVolumes.forEach((vol, pid) => {
      this.sendBridgeCommand({ type: 'set_player_volume', playerId: pid, volume: vol });
    });
  }

  /**
   * Resets audio states to default MUTED/OFF when entering lobby or leaving room.
   * Player must choose to unmute either mic or speaker at their own discretion.
   */
  public resetRoomState() {
    this.isMicMuted = true;
    this.isSpeakerMuted = true;
    this.isTransmitting = false;
    this.channel = 'all';
    this.speakerChannel = 'all';
    this.localMutedPlayerIds.clear();
    this.speakingPlayerIds.clear();
    this.activeSpeaker = null;
    if (this.streamTimer) {
      clearInterval(this.streamTimer);
      this.streamTimer = null;
    }
    this.streamingSeconds = 0;
    this.syncToBridge();
    this.notify();
  }

  private sendBridgeCommand(cmd: any) {
    if (this.bridgeSender) {
      this.bridgeSender(cmd);
    }
  }

  public subscribe(listener: VoiceListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): VoiceState {
    const volumesObj: Record<string, number> = {};
    this.playerVolumes.forEach((v, k) => {
      volumesObj[k] = v;
    });

    return {
      micMode: this.micMode,
      isMicMuted: this.isMicMuted,
      channel: this.channel,
      isSpeakerMuted: this.isSpeakerMuted,
      speakerChannel: this.speakerChannel,
      localMutedPlayerIds: Array.from(this.localMutedPlayerIds),
      playerVolumes: volumesObj,
      activeSpeaker: this.activeSpeaker,
      speakingPlayerIds: Array.from(this.speakingPlayerIds),
      isTransmitting: this.isTransmitting,
      streamingSeconds: this.streamingSeconds,
      isVoIPActive: true,
      isRecording: this.isTransmitting,
      recordingSeconds: this.streamingSeconds,
    };
  }

  private notify() {
    const state = this.getState();
    this.listeners.forEach((l) => l(state));
  }

  // ==================== PTT / OPEN MIC LIVE STREAMING ====================

  public startPTT() {
    this.isTransmitting = true;
    this.isMicMuted = false;
    this.streamingSeconds = 0;

    // Unmute live WebRTC audio track immediately!
    this.sendBridgeCommand({ type: 'set_mic_muted', muted: false });

    if (this.streamTimer) clearInterval(this.streamTimer);
    const startMs = Date.now();
    this.streamTimer = setInterval(() => {
      this.streamingSeconds = Math.round((Date.now() - startMs) / 1000);
      this.notify();
    }, 500);

    this.notify();
  }

  public stopPTT() {
    this.isTransmitting = false;
    this.isMicMuted = true;
    this.streamingSeconds = 0;

    if (this.streamTimer) {
      clearInterval(this.streamTimer);
      this.streamTimer = null;
    }

    // Mute live WebRTC audio track immediately!
    this.sendBridgeCommand({ type: 'set_mic_muted', muted: true });
    this.notify();
  }

  public toggleMicMute(): boolean {
    this.isMicMuted = !this.isMicMuted;
    this.isTransmitting = !this.isMicMuted;
    this.sendBridgeCommand({ type: 'set_mic_muted', muted: this.isMicMuted });
    this.notify();
    return this.isMicMuted;
  }

  public setMicMode(mode: MicMode) {
    this.micMode = mode;
    if (mode === 'ptt') {
      this.isMicMuted = true;
      this.isTransmitting = false;
      this.sendBridgeCommand({ type: 'set_mic_muted', muted: true });
    }
    this.notify();
  }

  public setChannel(channel: VoiceChannel) {
    this.channel = channel;
    this.sendBridgeCommand({ type: 'set_channel', channel });
    this.notify();
  }

  public setSpeakerChannel(channel: 'all' | 'team') {
    this.speakerChannel = channel;
    this.notify();
  }

  public toggleMasterSpeaker(): boolean {
    this.isSpeakerMuted = !this.isSpeakerMuted;
    this.sendBridgeCommand({ type: 'set_speaker_muted', muted: this.isSpeakerMuted });
    this.notify();
    return this.isSpeakerMuted;
  }

  // ==================== PLAYER MODERATION CONTROLS ====================

  public toggleMutePlayer(playerId: string): boolean {
    const willMute = !this.localMutedPlayerIds.has(playerId);
    if (willMute) {
      this.localMutedPlayerIds.add(playerId);
    } else {
      this.localMutedPlayerIds.delete(playerId);
    }

    // Mute/Unmute player's live audio track in WebRTC
    this.sendBridgeCommand({
      type: 'mute_player',
      playerId,
      muted: willMute,
    });

    this.notify();
    return willMute;
  }

  public isPlayerMuted(playerId: string): boolean {
    return this.localMutedPlayerIds.has(playerId);
  }

  public setPlayerVolume(playerId: string, volume: number) {
    const clamped = Math.max(0, Math.min(1.0, volume));
    this.playerVolumes.set(playerId, clamped);

    // Adjust gain of that player's live audio stream
    this.sendBridgeCommand({
      type: 'set_player_volume',
      playerId,
      volume: clamped,
    });

    this.notify();
  }

  public getPlayerVolume(playerId: string): number {
    return this.playerVolumes.get(playerId) ?? 1.0;
  }

  // Legacy method aliases
  public async startRecording(): Promise<boolean> {
    this.startPTT();
    return true;
  }

  public async stopAndSendRecording(): Promise<void> {
    this.stopPTT();
  }

  public async cancelRecording(): Promise<void> {
    this.stopPTT();
  }

  public handleLocalSpeakingChange(speaking: boolean) {
    if (speaking) {
      this.isTransmitting = true;
    } else if (this.micMode === 'ptt') {
      this.isTransmitting = false;
    }
    this.notify();
  }
}

export const voiceService = new RealtimeVoIPService();
