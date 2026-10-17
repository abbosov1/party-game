import * as FileSystem from 'expo-file-system/legacy';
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
  isRecording: boolean;
  recordingSeconds: number;
  isAudioSupported: boolean;
}

type VoiceListener = (state: VoiceState) => void;

interface VoiceQueueItem {
  id: string;
  senderId: string;
  senderName: string;
  audioBase64: string;
  durationMs: number;
  channel: VoiceChannel;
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

  // MLBB & PUBG Mobile Controls
  private micMode: MicMode = 'ptt';
  private isMicMuted: boolean = true;
  private channel: VoiceChannel = 'all';
  private isSpeakerMuted: boolean = false;
  private speakerChannel: 'all' | 'team' = 'all';
  private localMutedPlayerIds: Set<string> = new Set();
  private playerVolumes: Map<string, number> = new Map();
  private activeSpeaker: { id: string; name: string; channel?: string } | null = null;
  private speakingPlayerIds: Set<string> = new Set();
  private speakingClearTimers: Map<string, NodeJS.Timeout> = new Map();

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
      if (!data) return;

      if (data.type === 'voice_broadcast') {
        this.handleIncomingVoice(data);
      } else if (data.type === 'player_speaking_update') {
        const pid = data.player_id;
        if (data.speaking) {
          this.speakingPlayerIds.add(pid);
          this.activeSpeaker = { id: pid, name: 'Player', channel: data.channel };

          // Clear any existing timeout for this speaker
          if (this.speakingClearTimers.has(pid)) {
            clearTimeout(this.speakingClearTimers.get(pid)!);
          }
          // Auto-clear speaking status after 3.5s if no stop event arrived
          const timer = setTimeout(() => {
            this.speakingPlayerIds.delete(pid);
            if (this.activeSpeaker?.id === pid) {
              this.activeSpeaker = null;
            }
            this.notify();
          }, 3500);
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
      isRecording: this.isRecording,
      recordingSeconds: this.recordingSeconds,
      isAudioSupported: this.isAudioSupported(),
    };
  }

  private notify() {
    const state = this.getState();
    this.listeners.forEach((l) => l(state));
  }

  // ==================== PLAYER MODERATION CONTROLS ====================

  /**
   * Locally mute or unmute a specific player.
   * When muted, this client drops all incoming voice packets from that player.
   */
  public toggleMutePlayer(playerId: string): boolean {
    if (this.localMutedPlayerIds.has(playerId)) {
      this.localMutedPlayerIds.delete(playerId);
      this.notify();
      return false; // now unmuted
    } else {
      this.localMutedPlayerIds.add(playerId);
      // If currently playing their audio, stop it immediately
      if (this.activeSpeaker?.id === playerId && this.currentPlayer) {
        try {
          if (typeof this.currentPlayer.stop === 'function') {
            this.currentPlayer.stop();
          } else if (typeof this.currentPlayer.stopAsync === 'function') {
            this.currentPlayer.stopAsync();
          }
        } catch (e) {}
        this.isPlaying = false;
        this.activeSpeaker = null;
        this.processPlaybackQueue();
      }
      this.notify();
      return true; // now muted
    }
  }

  public isPlayerMuted(playerId: string): boolean {
    return this.localMutedPlayerIds.has(playerId);
  }

  public setPlayerVolume(playerId: string, volume: number) {
    const clamped = Math.max(0, Math.min(1.0, volume));
    this.playerVolumes.set(playerId, clamped);
    this.notify();
  }

  public getPlayerVolume(playerId: string): number {
    return this.playerVolumes.get(playerId) ?? 1.0;
  }

  // ==================== CHANNEL & MODE CONTROLS ====================

  public setMicMode(mode: MicMode) {
    this.micMode = mode;
    if (mode === 'ptt') {
      this.isMicMuted = true;
      if (this.isRecording) {
        this.cancelRecording();
      }
    } else {
      this.isMicMuted = false;
    }
    this.notify();
  }

  public setChannel(channel: VoiceChannel) {
    this.channel = channel;
    this.notify();
  }

  public setSpeakerChannel(channel: 'all' | 'team') {
    this.speakerChannel = channel;
    this.notify();
  }

  public toggleMasterSpeaker(): boolean {
    this.isSpeakerMuted = !this.isSpeakerMuted;
    if (this.isSpeakerMuted && this.currentPlayer) {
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
    return this.isSpeakerMuted;
  }

  public toggleMicMute(): boolean {
    if (this.micMode === 'ptt') {
      Alert.alert(
        'Push-to-Talk (PTT) Active',
        'Hold the microphone button to speak, or switch to Open Mic in Voice Settings.'
      );
      return this.isMicMuted;
    }

    this.isMicMuted = !this.isMicMuted;
    if (this.isMicMuted) {
      if (this.isRecording) {
        this.stopAndSendRecording();
      }
    } else {
      this.startRecording();
    }
    this.notify();
    return this.isMicMuted;
  }

  // ==================== RECORDING / TRANSMITTING ====================

  public async startRecording(): Promise<boolean> {
    if (this.isRecording) {
      return true;
    }

    const engine = getAudioEngine();
    if (!engine) {
      Alert.alert(
        'Microphone Support',
        'Voice chat requires microphone permissions. Make sure audio permissions are enabled.'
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
      this.isMicMuted = false;
      this.recordingSeconds = 0;
      this.recordingStartTime = Date.now();

      // Broadcast real-time talking indicator to room
      wsService.send({
        type: 'voice_speaking',
        speaking: true,
        channel: this.channel,
      });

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
      this.isMicMuted = true;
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
    this.isMicMuted = this.micMode === 'ptt';
    this.recordingSeconds = 0;
    this.notify();

    // Broadcast speaking stopped
    wsService.send({
      type: 'voice_speaking',
      speaking: false,
      channel: this.channel,
    });

    try {
      let uri: string | null = null;
      if (typeof currentRec.stopAndUnloadAsync === 'function') {
        await currentRec.stopAndUnloadAsync();
        uri = currentRec.getURI();
      } else if (typeof currentRec.stop === 'function') {
        await currentRec.stop();
        uri = currentRec.uri;
      }

      // Ignore accidental quick taps shorter than 300ms
      if (!uri || durationMs < 300) {
        if (uri) {
          await FileSystem.deleteAsync(uri, { idempotent: true });
        }
        return;
      }

      const base64Audio = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      try {
        await FileSystem.deleteAsync(uri, { idempotent: true });
      } catch (e) {}

      if (base64Audio) {
        wsService.send({
          type: 'voice_message',
          audio_base64: base64Audio,
          duration_ms: durationMs,
          channel: this.channel,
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
    this.isMicMuted = this.micMode === 'ptt';
    this.recordingSeconds = 0;
    this.notify();

    wsService.send({
      type: 'voice_speaking',
      speaking: false,
      channel: this.channel,
    });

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

  // ==================== INCOMING PLAYBACK & MODERATION FILTERING ====================

  private handleIncomingVoice(data: any) {
    // 1. Master speaker mute check
    if (this.isSpeakerMuted) {
      return;
    }

    const senderId = data.sender_id;

    // 2. Individual player mute check (PUBG / MLBB local mute)
    if (this.localMutedPlayerIds.has(senderId)) {
      console.log(`[Voice] Dropping audio from locally muted player: ${senderId}`);
      return;
    }

    // 3. Listening channel check: if user only wants team voice
    const incomingChannel = data.channel || 'all';
    if (this.speakerChannel === 'team' && incomingChannel !== 'team') {
      return;
    }

    const item: VoiceQueueItem = {
      id: `${Date.now()}_${Math.random().toString(36).substring(7)}`,
      senderId: senderId,
      senderName: data.sender_name || 'Player',
      audioBase64: data.audio_base64,
      durationMs: data.duration_ms || 2000,
      channel: incomingChannel,
      isGhost: !!data.is_ghost,
    };

    this.playbackQueue.push(item);
    if (!this.isPlaying) {
      this.processPlaybackQueue();
    }
  }

  private async processPlaybackQueue() {
    if (this.isSpeakerMuted || this.playbackQueue.length === 0) {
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

    const item = this.playbackQueue.shift()!;

    // Re-verify if player was muted while item was in queue
    if (this.localMutedPlayerIds.has(item.senderId)) {
      this.processPlaybackQueue();
      return;
    }

    this.isPlaying = true;
    this.activeSpeaker = {
      id: item.senderId,
      name: item.senderName,
      channel: item.channel,
    };
    this.speakingPlayerIds.add(item.senderId);
    this.notify();

    const tempUri = `${FileSystem.cacheDirectory}incoming_voice_${item.id}.m4a`;

    try {
      await FileSystem.writeAsStringAsync(tempUri, item.audioBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      // Individual player volume adjustment
      const playerVol = this.playerVolumes.get(item.senderId) ?? 1.0;

      if (engine.type === 'expo-audio') {
        const { createAudioPlayer } = engine;
        const player = createAudioPlayer(tempUri);
        this.currentPlayer = player;
        if (typeof player.setVolume === 'function') {
          player.setVolume(playerVol);
        }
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
            this.speakingPlayerIds.delete(item.senderId);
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
          { shouldPlay: true, volume: playerVol }
        );
        this.currentPlayer = sound;

        sound.setOnPlaybackStatusUpdate(async (status: any) => {
          if (status.isLoaded && status.didJustFinish) {
            try {
              await sound.unloadAsync();
            } catch (e) {}
            this.currentPlayer = null;
            this.speakingPlayerIds.delete(item.senderId);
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
      this.speakingPlayerIds.delete(item.senderId);
      this.processPlaybackQueue();
    }
  }
}

export const voiceService = new VoiceChatService();
