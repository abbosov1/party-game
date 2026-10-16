import * as FileSystem from 'expo-file-system/legacy';
import { Alert } from 'react-native';
import { wsService } from './websocket';

export interface VoiceState {
  isRecording: boolean;
  recordingSeconds: number;
  isDeafened: boolean;
  activeSpeaker: { id: string; name: string } | null;
  isAudioSupported: boolean;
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

// Safe, defensive lazy loader for audio engine to avoid bundle-time runtime crash
let cachedAudioEngine: any = null;
let hasCheckedEngine = false;

function getAudioEngine(): any {
  if (hasCheckedEngine) {
    return cachedAudioEngine;
  }
  hasCheckedEngine = true;

  // 1. Try modern expo-audio
  try {
    const expoAudio = require('expo-audio');
    if (expoAudio && (expoAudio.AudioModule || expoAudio.createAudioPlayer)) {
      cachedAudioEngine = {
        type: 'expo-audio',
        ...expoAudio,
      };
      return cachedAudioEngine;
    }
  } catch (err) {
    // Native module not linked in this client
  }

  // 2. Try legacy expo-av
  try {
    const expoAv = require('expo-av');
    if (expoAv && expoAv.Audio) {
      cachedAudioEngine = {
        type: 'expo-av',
        ...expoAv,
      };
      return cachedAudioEngine;
    }
  } catch (err) {
    // Native module not linked in this client
  }

  cachedAudioEngine = null;
  return null;
}

class VoiceChatService {
  private activeRecorder: any = null;
  private currentPlayer: any = null;
  private recordingStartTime: number = 0;
  private recordingTimer: NodeJS.Timeout | null = null;
  private isRecording: boolean = false;
  private recordingSeconds: number = 0;
  private isDeafened: boolean = false;
  private activeSpeaker: { id: string; name: string } | null = null;
  private listeners: Set<VoiceListener> = new Set();
  
  private playbackQueue: VoiceQueueItem[] = [];
  private isPlaying: boolean = false;
  private unsubscribeWs: (() => void) | null = null;

  constructor() {
    this.init();
  }

  private async init() {
    const engine = getAudioEngine();
    if (engine) {
      try {
        if (engine.type === 'expo-audio' && engine.setAudioModeAsync) {
          await engine.setAudioModeAsync({
            allowsRecording: true,
            playsInSilentMode: true,
          });
        } else if (engine.type === 'expo-av' && engine.Audio?.setAudioModeAsync) {
          await engine.Audio.setAudioModeAsync({
            allowsRecordingIOS: true,
            playsInSilentModeIOS: true,
            playThroughEarpieceAndroid: false,
          });
        }
      } catch (e) {
        console.warn('[Voice] Safe audio init warning:', e);
      }
    }

    // Subscribe to incoming WebSocket voice messages
    this.unsubscribeWs = wsService.subscribe((data) => {
      if (data && data.type === 'voice_broadcast') {
        this.handleIncomingVoice(data);
      } else if (data && data.type === 'player_speaking_update') {
        if (data.speaking) {
          this.activeSpeaker = { id: data.player_id, name: 'Student' };
        } else if (this.activeSpeaker?.id === data.player_id) {
          this.activeSpeaker = null;
        }
        this.notify();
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

  public isAudioSupported(): boolean {
    return getAudioEngine() !== null;
  }

  public getState(): VoiceState {
    return {
      isRecording: this.isRecording,
      recordingSeconds: this.recordingSeconds,
      isDeafened: this.isDeafened,
      activeSpeaker: this.activeSpeaker,
      isAudioSupported: this.isAudioSupported(),
    };
  }

  private notify() {
    const state = this.getState();
    this.listeners.forEach((l) => l(state));
  }

  public toggleDeafen() {
    this.isDeafened = !this.isDeafened;
    if (this.isDeafened && this.currentPlayer) {
      try {
        if (typeof this.currentPlayer.stop === 'function') {
          this.currentPlayer.stop();
        } else if (typeof this.currentPlayer.stopAsync === 'function') {
          this.currentPlayer.stopAsync();
        }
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

    const engine = getAudioEngine();
    if (!engine) {
      Alert.alert(
        'Voice Chat Client Note',
        'Your Expo Go build does not include native microphone modules. All campus party games, live tribunal debates, and secret last words work 100% in chat!'
      );
      return false;
    }

    try {
      if (engine.type === 'expo-audio') {
        const { AudioModule, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } = engine;
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Microphone Permission', 'Please grant microphone access to talk in voice chat.');
          return false;
        }

        try {
          await setAudioModeAsync({
            allowsRecording: true,
            playsInSilentMode: true,
          });
        } catch (e) {}

        const recorder = new AudioModule.AudioRecorder(RecordingPresets.LOW_QUALITY);
        await recorder.prepareToRecordAsync();
        recorder.record();
        this.activeRecorder = recorder;
      } else if (engine.type === 'expo-av') {
        const { Audio } = engine;
        const perm = await Audio.requestPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('Microphone Permission', 'Please grant microphone access to talk in voice chat.');
          return false;
        }

        await Audio.setAudioModeAsync({
          allowsRecordingIOS: true,
          playsInSilentModeIOS: true,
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
        });
        await recording.startAsync();
        this.activeRecorder = recording;
      }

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
      this.activeRecorder = null;
      this.notify();
      return false;
    }
  }

  public async stopAndSendRecording(): Promise<void> {
    if (!this.activeRecorder || !this.isRecording) {
      return;
    }

    if (this.recordingTimer) {
      clearInterval(this.recordingTimer);
      this.recordingTimer = null;
    }

    const durationMs = Date.now() - this.recordingStartTime;
    const currentRec = this.activeRecorder;
    this.activeRecorder = null;
    this.isRecording = false;
    this.recordingSeconds = 0;
    this.notify();

    try {
      let uri: string | null = null;
      if (typeof currentRec.stopAndUnloadAsync === 'function') {
        await currentRec.stopAndUnloadAsync();
        uri = currentRec.getURI();
      } else if (typeof currentRec.stop === 'function') {
        await currentRec.stop();
        uri = currentRec.uri;
      }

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
    if (!this.activeRecorder) return;

    if (this.recordingTimer) {
      clearInterval(this.recordingTimer);
      this.recordingTimer = null;
    }

    const currentRec = this.activeRecorder;
    this.activeRecorder = null;
    this.isRecording = false;
    this.recordingSeconds = 0;
    this.notify();

    try {
      let uri: string | null = null;
      if (typeof currentRec.stopAndUnloadAsync === 'function') {
        await currentRec.stopAndUnloadAsync();
        uri = currentRec.getURI();
      } else if (typeof currentRec.stop === 'function') {
        await currentRec.stop();
        uri = currentRec.uri;
      }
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

    const engine = getAudioEngine();
    if (!engine) {
      this.playbackQueue = [];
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

      if (engine.type === 'expo-audio') {
        const { createAudioPlayer } = engine;
        const player = createAudioPlayer(tempUri);
        this.currentPlayer = player;
        player.play();

        player.addListener('playbackStatusUpdate', async (status: any) => {
          if (
            status.playbackState === 'finished' ||
            (status.isLoaded && !status.playing && status.currentTime >= (status.duration - 0.2))
          ) {
            try {
              player.release();
            } catch (e) {}
            this.currentPlayer = null;
            try {
              await FileSystem.deleteAsync(tempUri, { idempotent: true });
            } catch (e) {}
            this.processPlaybackQueue();
          }
        });
      } else if (engine.type === 'expo-av') {
        const { Audio } = engine;
        const { sound } = await Audio.Sound.createAsync(
          { uri: tempUri },
          { shouldPlay: true, volume: 1.0 }
        );
        this.currentPlayer = sound;

        sound.setOnPlaybackStatusUpdate(async (status: any) => {
          if (status.isLoaded && status.didJustFinish) {
            try {
              await sound.unloadAsync();
            } catch (e) {}
            this.currentPlayer = null;
            try {
              await FileSystem.deleteAsync(tempUri, { idempotent: true });
            } catch (e) {}
            this.processPlaybackQueue();
          }
        });
      }
    } catch (err) {
      console.error('[Voice] Playback error:', err);
      try {
        await FileSystem.deleteAsync(tempUri, { idempotent: true });
      } catch (e) {}
      this.currentPlayer = null;
      this.processPlaybackQueue();
    }
  }
}

export const voiceService = new VoiceChatService();
