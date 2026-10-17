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
  isTransmitting: boolean;
  streamingSeconds: number;
  isRecording: boolean;
  recordingSeconds: number;
  isVoIPActive: boolean;
  engineType: 'webrtc' | 'voip_stream' | 'none';
}

type VoiceListener = (state: VoiceState) => void;

interface StreamingChunkItem {
  id: string;
  senderId: string;
  senderName: string;
  chunk: string;
  channel: VoiceChannel;
  seq: number;
  isLast: boolean;
}

// 1. Defensive WebRTC loader
let cachedWebRTC: any = null;
let hasCheckedWebRTC = false;

function getWebRTC(): any {
  if (hasCheckedWebRTC) return cachedWebRTC;
  hasCheckedWebRTC = true;
  try {
    const webrtc = require('react-native-webrtc');
    if (webrtc && (webrtc.RTCPeerConnection || webrtc.mediaDevices)) {
      cachedWebRTC = webrtc;
      return cachedWebRTC;
    }
  } catch (e) {}
  cachedWebRTC = null;
  return null;
}

// 2. Defensive Audio Engine loader (expo-audio or expo-av)
let cachedAudioEngine: any = null;
let hasCheckedAudioEngine = false;

function getAudioEngine(): any {
  if (hasCheckedAudioEngine) return cachedAudioEngine;
  hasCheckedAudioEngine = true;

  try {
    const expoAudio = require('expo-audio');
    if (expoAudio && (expoAudio.AudioModule || expoAudio.createAudioPlayer)) {
      cachedAudioEngine = { type: 'expo-audio', ...expoAudio };
      return cachedAudioEngine;
    }
  } catch (err) {}

  try {
    const expoAv = require('expo-av');
    if (expoAv && expoAv.Audio) {
      cachedAudioEngine = { type: 'expo-av', ...expoAv };
      return cachedAudioEngine;
    }
  } catch (err) {}

  cachedAudioEngine = null;
  return null;
}

class RealtimeVoIPVoiceService {
  // UI & Moderation States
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

  // Real-Time Transmission State
  private isTransmitting: boolean = false;
  private streamingSeconds: number = 0;
  private streamTimer: NodeJS.Timeout | null = null;
  private streamSliceInterval: NodeJS.Timeout | null = null;
  private streamSequence: number = 0;
  private activeRecorder: any = null;

  // WebRTC Live Media State
  private rtcPeers: Map<string, any> = new Map();
  private localMediaStream: any = null;
  private remoteMediaStreams: Map<string, any> = new Map();

  // Real-Time Streaming Audio Playback Queue
  private streamQueue: StreamingChunkItem[] = [];
  private isProcessingQueue: boolean = false;
  private currentStreamPlayer: any = null;
  private unsubscribeWs: (() => void) | null = null;

  constructor() {
    this.init();
  }

  private async init() {
    // 1. Initialize audio session for real-time low-latency VoIP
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
        console.warn('[VoIP] Audio mode init warning:', e);
      }
    }

    // 2. Try initializing WebRTC hardware tracks if available
    const webrtc = getWebRTC();
    if (webrtc && webrtc.mediaDevices) {
      try {
        const stream = await webrtc.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        this.localMediaStream = stream;
        // Default mic muted on start
        this.setMediaTracksEnabled(false);
      } catch (e) {
        console.warn('[VoIP] WebRTC mediaDevices warning:', e);
      }
    }

    // 3. Subscribe to real-time WebSocket signaling and audio streaming
    this.unsubscribeWs = wsService.subscribe((data) => {
      if (!data) return;

      if (data.type === 'live_audio_chunk') {
        this.handleIncomingLiveChunk(data);
      } else if (data.type === 'webrtc_signal') {
        this.handleIncomingWebRTCSignal(data);
      } else if (data.type === 'player_speaking_update') {
        const pid = data.player_id;
        if (data.speaking) {
          this.speakingPlayerIds.add(pid);
          this.activeSpeaker = { id: pid, name: data.player_name || 'Player', channel: data.channel };

          if (this.speakingClearTimers.has(pid)) {
            clearTimeout(this.speakingClearTimers.get(pid)!);
          }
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

  public getState(): VoiceState {
    const volumesObj: Record<string, number> = {};
    this.playerVolumes.forEach((v, k) => {
      volumesObj[k] = v;
    });

    const webrtc = getWebRTC();
    const engine = getAudioEngine();
    const engineType = webrtc ? 'webrtc' : engine ? 'voip_stream' : 'none';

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
      isRecording: this.isTransmitting,
      recordingSeconds: this.streamingSeconds,
      isVoIPActive: engineType !== 'none',
      engineType,
    };
  }

  private notify() {
    const state = this.getState();
    this.listeners.forEach((l) => l(state));
  }

  // ==================== LIVE AUDIO TRACK CONTROL ====================

  private setMediaTracksEnabled(enabled: boolean) {
    if (this.localMediaStream) {
      try {
        const tracks = this.localMediaStream.getAudioTracks();
        tracks.forEach((t: any) => {
          t.enabled = enabled;
        });
      } catch (e) {}
    }
  }

  // ==================== PUSH-TO-TALK & OPEN MIC REAL-TIME STREAMING ====================

  /**
   * Start transmitting voice in real-time.
   * Triggered when PTT is pressed down or when Open Mic is toggled ON.
   */
  public async startRealtimeStream(): Promise<boolean> {
    if (this.isTransmitting) return true;

    // 1. Enable WebRTC live track if active
    if (this.localMediaStream) {
      this.setMediaTracksEnabled(true);
    }

    this.isTransmitting = true;
    this.isMicMuted = false;
    this.streamingSeconds = 0;
    this.streamSequence = 0;

    // Broadcast live speaking status immediately to channel
    wsService.send({
      type: 'voice_speaking',
      speaking: true,
      channel: this.channel,
    });

    // Start timer for UI counter
    if (this.streamTimer) clearInterval(this.streamTimer);
    const startMs = Date.now();
    this.streamTimer = setInterval(() => {
      this.streamingSeconds = Math.round((Date.now() - startMs) / 1000);
      this.notify();
    }, 500);

    // 2. Start capturing live audio slices (real-time VoIP streaming)
    this.startLiveSliceCapture();

    this.notify();
    return true;
  }

  /**
   * Stop transmitting voice in real-time.
   * Triggered when PTT is released or Open Mic is toggled OFF.
   */
  public async stopRealtimeStream(): Promise<void> {
    if (!this.isTransmitting) return;

    // 1. Disable WebRTC live track
    if (this.localMediaStream) {
      this.setMediaTracksEnabled(false);
    }

    this.isTransmitting = false;
    this.isMicMuted = this.micMode === 'ptt';
    this.streamingSeconds = 0;

    if (this.streamTimer) {
      clearInterval(this.streamTimer);
      this.streamTimer = null;
    }

    // Stop capturing live slices
    this.stopLiveSliceCapture();

    // Broadcast speech ended immediately
    wsService.send({
      type: 'live_audio_chunk',
      chunk: '',
      channel: this.channel,
      seq: ++this.streamSequence,
      is_last: true,
    });

    wsService.send({
      type: 'voice_speaking',
      speaking: false,
      channel: this.channel,
    });

    this.notify();
  }

  // Live slice capture loop (180ms real-time chunk streaming)
  private async startLiveSliceCapture() {
    const engine = getAudioEngine();
    if (!engine) return;

    try {
      if (engine.type === 'expo-audio') {
        const { AudioModule, RecordingPresets, requestRecordingPermissionsAsync } = engine;
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) return;

        const recorder = new AudioModule.AudioRecorder(RecordingPresets.LOW_QUALITY);
        await recorder.prepareToRecordAsync();
        recorder.record();
        this.activeRecorder = recorder;
      } else if (engine.type === 'expo-av') {
        const { Audio } = engine;
        const perm = await Audio.requestPermissionsAsync();
        if (!perm.granted) return;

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

      // Stream live audio slices continuously every 200ms while user speaks
      this.streamSliceInterval = setInterval(async () => {
        if (!this.isTransmitting || !this.activeRecorder) return;
        this.flushLiveRecorderSlice();
      }, 220);
    } catch (e) {
      console.warn('[VoIP] Live slice capture error:', e);
    }
  }

  private async flushLiveRecorderSlice() {
    const engine = getAudioEngine();
    const current = this.activeRecorder;
    if (!current || !this.isTransmitting) return;

    try {
      let uri: string | null = null;
      if (typeof current.stopAndUnloadAsync === 'function') {
        await current.stopAndUnloadAsync();
        uri = current.getURI();
      } else if (typeof current.stop === 'function') {
        await current.stop();
        uri = current.uri;
      }

      // Immediately restart the recorder for the next consecutive slice
      this.startConsecutiveSliceRecorder(engine);

      if (uri) {
        const base64 = await FileSystem.readAsStringAsync(uri, {
          encoding: FileSystem.EncodingType.Base64,
        });
        try {
          await FileSystem.deleteAsync(uri, { idempotent: true });
        } catch (e) {}

        if (base64 && base64.length > 50) {
          // Stream live audio chunk to room instantly!
          wsService.send({
            type: 'live_audio_chunk',
            chunk: base64,
            channel: this.channel,
            seq: ++this.streamSequence,
            is_last: false,
          });
        }
      }
    } catch (e) {
      // Continue next slice
    }
  }

  private async startConsecutiveSliceRecorder(engine: any) {
    if (!this.isTransmitting || !engine) return;
    try {
      if (engine.type === 'expo-audio') {
        const { AudioModule, RecordingPresets } = engine;
        const recorder = new AudioModule.AudioRecorder(RecordingPresets.LOW_QUALITY);
        await recorder.prepareToRecordAsync();
        recorder.record();
        this.activeRecorder = recorder;
      } else if (engine.type === 'expo-av') {
        const { Audio } = engine;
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
    } catch (e) {}
  }

  private async stopLiveSliceCapture() {
    if (this.streamSliceInterval) {
      clearInterval(this.streamSliceInterval);
      this.streamSliceInterval = null;
    }
    const current = this.activeRecorder;
    this.activeRecorder = null;
    if (current) {
      try {
        let uri: string | null = null;
        if (typeof current.stopAndUnloadAsync === 'function') {
          await current.stopAndUnloadAsync();
          uri = current.getURI();
        } else if (typeof current.stop === 'function') {
          await current.stop();
          uri = current.uri;
        }
        if (uri) {
          const base64 = await FileSystem.readAsStringAsync(uri, {
            encoding: FileSystem.EncodingType.Base64,
          });
          try {
            await FileSystem.deleteAsync(uri, { idempotent: true });
          } catch (e) {}
          if (base64 && base64.length > 50) {
            wsService.send({
              type: 'live_audio_chunk',
              chunk: base64,
              channel: this.channel,
              seq: ++this.streamSequence,
              is_last: true,
            });
          }
        }
      } catch (e) {}
    }
  }

  // ==================== INCOMING REAL-TIME VOIP PLAYBACK ====================

  private handleIncomingLiveChunk(data: any) {
    const senderId = data.sender_id;

    // 1. Master speaker mute check
    if (this.isSpeakerMuted) return;

    // 2. Individual player local mute check (MLBB / PUBG local mute)
    if (this.localMutedPlayerIds.has(senderId)) return;

    // 3. Channel filter check
    const incomingChannel = data.channel || 'all';
    if (this.speakerChannel === 'team' && incomingChannel !== 'team') return;

    if (!data.chunk && !data.is_last) return;

    const chunkItem: StreamingChunkItem = {
      id: `${Date.now()}_${Math.random().toString(36).substring(7)}`,
      senderId,
      senderName: data.sender_name || 'Player',
      chunk: data.chunk,
      channel: incomingChannel,
      seq: data.seq || 0,
      isLast: !!data.is_last,
    };

    this.streamQueue.push(chunkItem);
    if (!this.isProcessingQueue) {
      this.processLiveStreamQueue();
    }
  }

  private async processLiveStreamQueue() {
    if (this.isSpeakerMuted || this.streamQueue.length === 0) {
      this.isProcessingQueue = false;
      this.activeSpeaker = null;
      this.notify();
      return;
    }

    const item = this.streamQueue.shift()!;

    // Drop if player was muted while in queue
    if (this.localMutedPlayerIds.has(item.senderId) || !item.chunk) {
      this.processLiveStreamQueue();
      return;
    }

    const engine = getAudioEngine();
    if (!engine) {
      this.streamQueue = [];
      this.isProcessingQueue = false;
      this.activeSpeaker = null;
      this.notify();
      return;
    }

    this.isProcessingQueue = true;
    this.activeSpeaker = {
      id: item.senderId,
      name: item.senderName,
      channel: item.channel,
    };
    this.speakingPlayerIds.add(item.senderId);
    this.notify();

    const tempUri = `${FileSystem.cacheDirectory}voip_stream_${item.id}.m4a`;

    try {
      await FileSystem.writeAsStringAsync(tempUri, item.chunk, {
        encoding: FileSystem.EncodingType.Base64,
      });

      // Apply individual player volume gain
      const playerVol = this.playerVolumes.get(item.senderId) ?? 1.0;

      if (engine.type === 'expo-audio') {
        const { createAudioPlayer } = engine;
        const player = createAudioPlayer(tempUri);
        this.currentStreamPlayer = player;
        if (typeof player.setVolume === 'function') {
          player.setVolume(playerVol);
        }
        player.play();

        player.addListener('playbackStatusUpdate', async (status: any) => {
          if (
            status.playbackState === 'finished' ||
            (status.isLoaded && !status.playing && status.currentTime >= (status.duration - 0.05))
          ) {
            try {
              player.release();
            } catch (e) {}
            this.currentStreamPlayer = null;
            try {
              await FileSystem.deleteAsync(tempUri, { idempotent: true });
            } catch (e) {}
            this.processLiveStreamQueue();
          }
        });
      } else if (engine.type === 'expo-av') {
        const { Audio } = engine;
        const { sound } = await Audio.Sound.createAsync(
          { uri: tempUri },
          { shouldPlay: true, volume: playerVol }
        );
        this.currentStreamPlayer = sound;

        sound.setOnPlaybackStatusUpdate(async (status: any) => {
          if (status.isLoaded && status.didJustFinish) {
            try {
              await sound.unloadAsync();
            } catch (e) {}
            this.currentStreamPlayer = null;
            try {
              await FileSystem.deleteAsync(tempUri, { idempotent: true });
            } catch (e) {}
            this.processLiveStreamQueue();
          }
        });
      }
    } catch (err) {
      try {
        await FileSystem.deleteAsync(tempUri, { idempotent: true });
      } catch (e) {}
      this.currentStreamPlayer = null;
      this.processLiveStreamQueue();
    }
  }

  // ==================== WEBRTC SIGNALING ====================

  private handleIncomingWebRTCSignal(data: any) {
    const fromId = data.from_id;
    const signal = data.signal;
    const pc = this.rtcPeers.get(fromId);
    if (!pc || !signal) return;

    try {
      if (signal.sdp) {
        pc.setRemoteDescription(signal.sdp).then(async () => {
          if (signal.sdp.type === 'offer') {
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            wsService.send({
              type: 'webrtc_signal',
              target_id: fromId,
              signal: { sdp: pc.localDescription },
            });
          }
        });
      } else if (signal.candidate) {
        pc.addIceCandidate(signal.candidate);
      }
    } catch (e) {
      console.warn('[WebRTC] Signal handling error:', e);
    }
  }

  // ==================== PLAYER MODERATION CONTROLS ====================

  public toggleMutePlayer(playerId: string): boolean {
    if (this.localMutedPlayerIds.has(playerId)) {
      this.localMutedPlayerIds.delete(playerId);
      // Re-enable WebRTC remote track if active
      const remoteStream = this.remoteMediaStreams.get(playerId);
      if (remoteStream) {
        remoteStream.getAudioTracks().forEach((t: any) => {
          t.enabled = true;
        });
      }
      this.notify();
      return false; // unmuted
    } else {
      this.localMutedPlayerIds.add(playerId);
      // Disable WebRTC remote track immediately
      const remoteStream = this.remoteMediaStreams.get(playerId);
      if (remoteStream) {
        remoteStream.getAudioTracks().forEach((t: any) => {
          t.enabled = false;
        });
      }
      // Stop current playback from this player
      if (this.activeSpeaker?.id === playerId && this.currentStreamPlayer) {
        try {
          if (typeof this.currentStreamPlayer.stop === 'function') {
            this.currentStreamPlayer.stop();
          } else if (typeof this.currentStreamPlayer.stopAsync === 'function') {
            this.currentStreamPlayer.stopAsync();
          }
        } catch (e) {}
        this.isProcessingQueue = false;
        this.activeSpeaker = null;
        this.processLiveStreamQueue();
      }
      this.notify();
      return true; // muted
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
      if (this.isTransmitting) {
        this.stopRealtimeStream();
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
    if (this.isSpeakerMuted) {
      if (this.currentStreamPlayer) {
        try {
          if (typeof this.currentStreamPlayer.stop === 'function') {
            this.currentStreamPlayer.stop();
          } else if (typeof this.currentStreamPlayer.stopAsync === 'function') {
            this.currentStreamPlayer.stopAsync();
          }
        } catch (e) {}
        this.isProcessingQueue = false;
        this.activeSpeaker = null;
        this.streamQueue = [];
      }
      // Mute all remote WebRTC audio tracks
      this.remoteMediaStreams.forEach((stream) => {
        stream.getAudioTracks().forEach((t: any) => {
          t.enabled = false;
        });
      });
    } else {
      // Re-enable unmuted remote WebRTC audio tracks
      this.remoteMediaStreams.forEach((stream, pid) => {
        const shouldEnable = !this.localMutedPlayerIds.has(pid);
        stream.getAudioTracks().forEach((t: any) => {
          t.enabled = shouldEnable;
        });
      });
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
      this.stopRealtimeStream();
    } else {
      this.startRealtimeStream();
    }
    this.notify();
    return this.isMicMuted;
  }

  // Aliases for compatibility with UI components
  public async startRecording(): Promise<boolean> {
    return this.startRealtimeStream();
  }

  public async stopAndSendRecording(): Promise<void> {
    return this.stopRealtimeStream();
  }

  public async cancelRecording(): Promise<void> {
    return this.stopRealtimeStream();
  }
}

export const voiceService = new RealtimeVoIPVoiceService();
