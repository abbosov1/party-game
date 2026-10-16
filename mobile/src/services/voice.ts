import { Audio } from 'expo-av';
import * as FileSystem from 'expo-file-system/legacy';
import { wsService } from './websocket';

export interface VoiceState {
  isRecording: boolean;
  recordingSeconds: number;
  isDeafened: boolean;
  activeSpeaker: { id: string; name: string } | null;
}

type VoiceListener = (state: VoiceState) => void;

interface VoiceQueueItem {
  id: string;
  senderId: string;
  senderName: string;
  audioBase64: string;
  durationMs: number;
  isGhost: boolean;
}

class VoiceChatService {
  private recording: Audio.Recording | null = null;
  private recordingStartTime: number = 0;
  private recordingTimer: NodeJS.Timeout | null = null;
  private isRecording: boolean = false;
  private recordingSeconds: number = 0;
  private isDeafened: boolean = false;
  private activeSpeaker: { id: string; name: string } | null = null;
  private listeners: Set<VoiceListener> = new Set();
  
  private playbackQueue: VoiceQueueItem[] = [];
  private isPlaying: boolean = false;
  private currentSound: Audio.Sound | null = null;
  private unsubscribeWs: (() => void) | null = null;

  constructor() {
    this.init();
  }

  private async init() {
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });
    } catch (e) {
      console.warn('[Voice] Audio mode init warning:', e);
    }

    // Subscribe to incoming WebSocket voice messages
    this.unsubscribeWs = wsService.subscribe((data) => {
      if (data && data.type === 'voice_broadcast') {
        this.handleIncomingVoice(data);
      }
    });
  }

  public subscribe(listener: VoiceListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): VoiceState {
    return {
      isRecording: this.isRecording,
      recordingSeconds: this.recordingSeconds,
      isDeafened: this.isDeafened,
      activeSpeaker: this.activeSpeaker,
    };
  }

  private notify() {
    const state = this.getState();
    this.listeners.forEach((l) => l(state));
  }

  public toggleDeafen() {
    this.isDeafened = !this.isDeafened;
    if (this.isDeafened && this.currentSound) {
      try {
        this.currentSound.stopAsync();
        this.currentSound.unloadAsync();
      } catch (e) {}
      this.isPlaying = false;
      this.activeSpeaker = null;
      this.playbackQueue = [];
    }
    this.notify();
  }

  public async startRecording(): Promise<boolean> {
    if (this.isRecording) {
      return true;
    }

    try {
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) {
        console.warn('[Voice] Microphone permission denied');
        return false;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
        shouldDuckAndroid: true,
        playThroughEarpieceAndroid: false,
      });

      const recording = new Audio.Recording();
      await recording.prepareToRecordAsync({
        android: {
          extension: '.m4a',
          outputFormat: Audio.AndroidOutputFormat.MPEG_4,
          audioEncoder: Audio.AndroidAudioEncoder.AAC,
          sampleRate: 22050,
          numberOfChannels: 1,
          bitRate: 32000,
        },
        ios: {
          extension: '.m4a',
          audioQuality: Audio.IOSAudioQuality.LOW,
          sampleRate: 22050,
          numberOfChannels: 1,
          bitRate: 32000,
          linearPCMBitDepth: 16,
          linearPCMIsBigEndian: false,
          linearPCMIsFloat: false,
        },
        web: {
          mimeType: 'audio/webm',
          bitsPerSecond: 32000,
        },
      });

      await recording.startAsync();
      this.recording = recording;
      this.isRecording = true;
      this.recordingSeconds = 0;
      this.recordingStartTime = Date.now();

      if (this.recordingTimer) {
        clearInterval(this.recordingTimer);
      }
      this.recordingTimer = setInterval(() => {
        this.recordingSeconds = Math.round((Date.now() - this.recordingStartTime) / 1000);
        this.notify();
      }, 500);

      this.notify();
      return true;
    } catch (err) {
      console.error('[Voice] Failed to start recording:', err);
      this.isRecording = false;
      this.recording = null;
      this.notify();
      return false;
    }
  }

  public async stopAndSendRecording(): Promise<void> {
    if (!this.recording || !this.isRecording) {
      return;
    }

    if (this.recordingTimer) {
      clearInterval(this.recordingTimer);
      this.recordingTimer = null;
    }

    const durationMs = Date.now() - this.recordingStartTime;
    const currentRec = this.recording;
    this.recording = null;
    this.isRecording = false;
    this.recordingSeconds = 0;
    this.notify();

    try {
      await currentRec.stopAndUnloadAsync();
      const uri = currentRec.getURI();

      // Ignore accidental quick taps shorter than 350ms
      if (!uri || durationMs < 350) {
        if (uri) {
          await FileSystem.deleteAsync(uri, { idempotent: true });
        }
        return;
      }

      const base64Audio = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      // Cleanup local temp recording file
      try {
        await FileSystem.deleteAsync(uri, { idempotent: true });
      } catch (e) {}

      if (base64Audio) {
        wsService.send({
          type: 'voice_message',
          audio_base64: base64Audio,
          duration_ms: durationMs,
        });
      }
    } catch (err) {
      console.error('[Voice] Error finalizing recording:', err);
    }
  }

  public async cancelRecording(): Promise<void> {
    if (!this.recording) return;

    if (this.recordingTimer) {
      clearInterval(this.recordingTimer);
      this.recordingTimer = null;
    }

    const currentRec = this.recording;
    this.recording = null;
    this.isRecording = false;
    this.recordingSeconds = 0;
    this.notify();

    try {
      await currentRec.stopAndUnloadAsync();
      const uri = currentRec.getURI();
      if (uri) {
        await FileSystem.deleteAsync(uri, { idempotent: true });
      }
    } catch (e) {}
  }

  private handleIncomingVoice(data: any) {
    if (this.isDeafened) {
      return;
    }

    const item: VoiceQueueItem = {
      id: `${Date.now()}_${Math.random().toString(36).substring(7)}`,
      senderId: data.sender_id,
      senderName: data.sender_name || 'Someone',
      audioBase64: data.audio_base64,
      durationMs: data.duration_ms || 2000,
      isGhost: !!data.is_ghost,
    };

    this.playbackQueue.push(item);
    if (!this.isPlaying) {
      this.processPlaybackQueue();
    }
  }

  private async processPlaybackQueue() {
    if (this.isDeafened || this.playbackQueue.length === 0) {
      this.isPlaying = false;
      this.activeSpeaker = null;
      this.notify();
      return;
    }

    this.isPlaying = true;
    const item = this.playbackQueue.shift()!;
    this.activeSpeaker = { id: item.senderId, name: item.senderName };
    this.notify();

    const tempUri = `${FileSystem.cacheDirectory}incoming_voice_${item.id}.m4a`;

    try {
      await FileSystem.writeAsStringAsync(tempUri, item.audioBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const { sound } = await Audio.Sound.createAsync(
        { uri: tempUri },
        { shouldPlay: true, volume: 1.0 }
      );
      this.currentSound = sound;

      sound.setOnPlaybackStatusUpdate(async (status) => {
        if (status.isLoaded && status.didJustFinish) {
          try {
            await sound.unloadAsync();
          } catch (e) {}
          this.currentSound = null;
          try {
            await FileSystem.deleteAsync(tempUri, { idempotent: true });
          } catch (e) {}

          // Play next in queue
          this.processPlaybackQueue();
        }
      });
    } catch (err) {
      console.error('[Voice] Playback error:', err);
      try {
        await FileSystem.deleteAsync(tempUri, { idempotent: true });
      } catch (e) {}
      this.currentSound = null;
      this.processPlaybackQueue();
    }
  }
}

export const voiceService = new VoiceChatService();
