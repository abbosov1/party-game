import React, { useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import {
  requestRecordingPermissionsAsync,
  getRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import { voiceService } from '../services/voice';
import { wsService } from '../services/websocket';

interface InAppVoIPBridgeProps {
  roomCode: string;
  playerId: string;
  nickname: string;
  peerIds?: string[];
  serverHost: string;
  serverPort: string;
}

export const InAppVoIPBridge: React.FC<InAppVoIPBridgeProps> = ({
  roomCode,
  playerId,
}) => {
  const webViewRef = useRef<WebView>(null);
  const isMountedRef = useRef(true);

  // 1. Configure iOS/Android hardware audio session for VoIP Calling
  useEffect(() => {
    isMountedRef.current = true;
    const setupAudioSession = async () => {
      try {
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
          interruptionMode: 'doNotMix',
          shouldPlayInBackground: true,
        });

        const current = await getRecordingPermissionsAsync();
        if (!current.granted) {
          const res = await requestRecordingPermissionsAsync();
          console.log('[VoIP Bridge] Mic permission granted:', res.granted);
        }
      } catch (err) {
        console.warn('[VoIP Bridge] Audio session setup error:', err);
      }
    };

    setupAudioSession();

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // 2. Dispatch commands (mute, volume, channel) to WebView
  const sendCommandToBridge = useCallback((cmd: any) => {
    if (!webViewRef.current) return;
    try {
      const jsonStr = JSON.stringify(cmd);
      const jsCode = `if (window.handleNativeCommand) { window.handleNativeCommand(${jsonStr}); } true;`;
      webViewRef.current.injectJavaScript(jsCode);
    } catch (err) {
      console.warn('[VoIP Bridge] Command send failed:', err);
    }
  }, []);

  // 3. Register command dispatcher with voiceService
  useEffect(() => {
    voiceService.registerBridge(sendCommandToBridge);
    return () => {
      voiceService.unregisterBridge();
    };
  }, [sendCommandToBridge]);

  // 4. Listen to incoming live audio chunks from game WebSocket and forward to WebView for playback
  useEffect(() => {
    const unsubscribe = wsService.subscribe((data) => {
      if (!data) return;
      if (data.type === 'live_audio_chunk') {
        const senderId = data.sender_id;
        const chunk = data.chunk;
        if (senderId && chunk && webViewRef.current) {
          const js = `if (window.playRemoteChunk) { window.playRemoteChunk("${senderId}", "${chunk}"); } true;`;
          webViewRef.current.injectJavaScript(js);
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // 5. Handle messages from WebView audio engine
  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'voip_ready') {
        console.log('[VoIP Bridge] Real-Time Streaming Audio Engine READY!');
        voiceService.syncToBridge();
      } else if (data.type === 'audio_chunk') {
        // Broadcast live voice chunk to all other players in the room
        wsService.send({
          type: 'live_audio_chunk',
          chunk: data.chunk,
          channel: voiceService.getState().channel,
        });
      } else if (data.type === 'speaking') {
        voiceService.handleLocalSpeakingChange(!!data.speaking);
        wsService.send({
          type: 'voice_speaking',
          speaking: !!data.speaking,
          channel: voiceService.getState().channel,
        });
      } else if (data.type === 'log') {
        console.log('[VoIP Bridge]:', data.message);
      } else if (data.type === 'voip_error') {
        console.warn('[VoIP Bridge Error]:', data.error);
      }
    } catch (err) {
      console.warn('[VoIP Bridge] Parse error:', event.nativeEvent.data);
    }
  };

  if (!roomCode || !playerId) {
    return null;
  }

  // HTML Web Audio Live VoIP Engine
  const voipHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>VoIP Audio Engine</title>
</head>
<body>
  <div id="status">VoIP Active</div>

  <script>
    (function() {
      var myId = "${playerId}";
      var audioCtx = null;
      var localStream = null;
      var processor = null;
      var peerGains = {};
      var peerPlayTimes = {};

      var micMuted = true;
      var speakerMuted = true;
      var localMutedMap = {};
      var volumeMap = {};
      var isSpeakingLocal = false;
      var silenceGrace = 0;

      function postToRN(data) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(data));
        }
      }

      function log(msg) {
        postToRN({ type: 'log', message: msg });
      }

      function getOrCreateAudioContext() {
        if (!audioCtx) {
          var AudioCtxClass = window.AudioContext || window.webkitAudioContext;
          if (AudioCtxClass) {
            audioCtx = new AudioCtxClass();
          }
        }
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume();
        }
        return audioCtx;
      }

      // Linear downsample from inputSampleRate to 16000Hz
      function downsampleBuffer(buffer, inputSampleRate, outputSampleRate) {
        if (outputSampleRate === inputSampleRate) {
          return buffer;
        }
        var sampleRateRatio = inputSampleRate / outputSampleRate;
        var newLength = Math.round(buffer.length / sampleRateRatio);
        var result = new Float32Array(newLength);
        var offsetResult = 0;
        var offsetBuffer = 0;
        while (offsetResult < result.length) {
          var nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio);
          var accum = 0, count = 0;
          for (var i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
            accum += buffer[i];
            count++;
          }
          result[offsetResult] = count > 0 ? (accum / count) : 0;
          offsetResult++;
          offsetBuffer = nextOffsetBuffer;
        }
        return result;
      }

      function floatTo16BitPCM(input) {
        var output = new Int16Array(input.length);
        for (var i = 0; i < input.length; i++) {
          // Moderate boost (1.35x) to ensure clear, loud voice on phone speakers
          var s = Math.max(-1, Math.min(1, input[i] * 1.35));
          output[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
        }
        return output;
      }

      function int16ToBase64(int16Array) {
        var bytes = new Uint8Array(int16Array.buffer);
        var binary = '';
        var len = bytes.byteLength;
        for (var i = 0; i < len; i++) {
          binary += String.fromCharCode(bytes[i]);
        }
        return window.btoa(binary);
      }

      function base64ToInt16(base64) {
        var binary = window.atob(base64);
        var bytes = new Uint8Array(binary.length);
        for (var i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        return new Int16Array(bytes.buffer);
      }

      function getOrCreatePeerGain(peerId) {
        var ctx = getOrCreateAudioContext();
        if (!peerGains[peerId]) {
          var gain = ctx.createGain();
          peerGains[peerId] = gain;
        }
        var vol = (typeof volumeMap[peerId] === 'number') ? volumeMap[peerId] : 1.0;
        if (speakerMuted || localMutedMap[peerId]) {
          vol = 0;
        }
        peerGains[peerId].gain.setValueAtTime(vol, ctx.currentTime);
        return peerGains[peerId];
      }

      // ================= PLAY REMOTE AUDIO CHUNK WITH JITTER BUFFER =================
      window.playRemoteChunk = function(senderId, base64Chunk) {
        if (!base64Chunk || speakerMuted || localMutedMap[senderId]) return;

        var ctx = getOrCreateAudioContext();
        if (!ctx) return;

        try {
          var int16 = base64ToInt16(base64Chunk);
          var float32 = new Float32Array(int16.length);
          for (var i = 0; i < int16.length; i++) {
            float32[i] = int16[i] / 32768.0;
          }

          var audioBuf = ctx.createBuffer(1, float32.length, 16000);
          audioBuf.getChannelData(0).set(float32);

          var src = ctx.createBufferSource();
          src.buffer = audioBuf;

          var gain = getOrCreatePeerGain(senderId);
          src.connect(gain);
          gain.connect(ctx.destination);

          var now = ctx.currentTime;
          var nextTime = peerPlayTimes[senderId];

          // 70ms Adaptive Jitter Buffer:
          // Smooths out network timing variations and prevents audio packet gaps/stuttering
          if (!nextTime || nextTime < now) {
            nextTime = now + 0.07;
          } else if (nextTime - now > 0.4) {
            nextTime = now + 0.07;
          }

          src.start(nextTime);
          peerPlayTimes[senderId] = nextTime + audioBuf.duration;
        } catch (e) {
          log('Playback error: ' + e.message);
        }
      };

      // ================= MICROPHONE CAPTURE & STREAMING =================
      function initMicrophone() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          postToRN({ type: 'voip_error', error: 'getUserMedia not supported' });
          return;
        }

        var ctx = getOrCreateAudioContext();

        navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true
          },
          video: false
        })
        .then(function(stream) {
          localStream = stream;
          if (micMuted) {
            localStream.getAudioTracks().forEach(function(t) {
              t.enabled = false;
            });
          }
          var source = ctx.createMediaStreamSource(stream);

          // 4096 buffer size at 48kHz = ~85ms chunks (~11 pkts/sec)
          // Eliminates React Native JS bridge congestion while keeping latency minimal
          processor = ctx.createScriptProcessor(4096, 1, 1);

          processor.onaudioprocess = function(e) {
            if (micMuted) {
              if (isSpeakingLocal) {
                isSpeakingLocal = false;
                postToRN({ type: 'speaking', speaking: false });
              }
              return;
            }

            var input = e.inputBuffer.getChannelData(0);

            // Compute RMS for sensitive speech detection
            var sum = 0;
            for (var i = 0; i < input.length; i++) {
              sum += input[i] * input[i];
            }
            var rms = Math.sqrt(sum / input.length);
            var isVoice = rms > 0.007; // Natural speech threshold

            if (isVoice !== isSpeakingLocal) {
              isSpeakingLocal = isVoice;
              postToRN({ type: 'speaking', speaking: isVoice });
            }

            if (isVoice || silenceGrace > 0) {
              if (!isVoice) {
                silenceGrace--;
              } else {
                silenceGrace = 10; // Keep streaming for ~850ms to prevent mid-sentence clipping
              }

              var downsampled = downsampleBuffer(input, ctx.sampleRate, 16000);
              var pcm16 = floatTo16BitPCM(downsampled);
              var b64 = int16ToBase64(pcm16);

              postToRN({
                type: 'audio_chunk',
                chunk: b64
              });
            }
          };

          var muteGain = ctx.createGain();
          muteGain.gain.value = 0;
          source.connect(processor);
          processor.connect(muteGain);
          muteGain.connect(ctx.destination);

          postToRN({ type: 'voip_ready' });
        })
        .catch(function(err) {
          log('getUserMedia error: ' + err.message + '. Retrying generic audio...');
          navigator.mediaDevices.getUserMedia({ audio: true, video: false })
            .then(function(stream) {
              localStream = stream;
              if (micMuted) {
                localStream.getAudioTracks().forEach(function(t) {
                  t.enabled = false;
                });
              }
              var source = ctx.createMediaStreamSource(stream);
              processor = ctx.createScriptProcessor(4096, 1, 1);
              processor.onaudioprocess = function(e) {
                if (micMuted) return;
                var input = e.inputBuffer.getChannelData(0);
                var sum = 0;
                for (var i = 0; i < input.length; i++) sum += input[i] * input[i];
                var rms = Math.sqrt(sum / input.length);
                var isVoice = rms > 0.007;
                if (isVoice !== isSpeakingLocal) {
                  isSpeakingLocal = isVoice;
                  postToRN({ type: 'speaking', speaking: isVoice });
                }
                if (isVoice || silenceGrace > 0) {
                  if (!isVoice) silenceGrace--; else silenceGrace = 10;
                  var downsampled = downsampleBuffer(input, ctx.sampleRate, 16000);
                  var pcm16 = floatTo16BitPCM(downsampled);
                  postToRN({ type: 'audio_chunk', chunk: int16ToBase64(pcm16) });
                }
              };
              var muteGain = ctx.createGain();
              muteGain.gain.value = 0;
              source.connect(processor);
              processor.connect(muteGain);
              muteGain.connect(ctx.destination);
              postToRN({ type: 'voip_ready' });
            })
            .catch(function(e2) {
              postToRN({ type: 'voip_error', error: e2.message });
            });
        });
      }

      // ================= NATIVE COMMAND HANDLER =================
      window.handleNativeCommand = function(cmd) {
        if (!cmd || !cmd.type) return;

        var ctx = getOrCreateAudioContext();

        if (cmd.type === 'set_mic_muted') {
          micMuted = !!cmd.muted;
          if (localStream) {
            localStream.getAudioTracks().forEach(function(t) {
              t.enabled = !micMuted;
            });
          }
          if (micMuted && isSpeakingLocal) {
            isSpeakingLocal = false;
            postToRN({ type: 'speaking', speaking: false });
          }
          if (!micMuted && ctx && ctx.state === 'suspended') {
            ctx.resume();
          }
          log('Mic mute set: ' + micMuted);
        } else if (cmd.type === 'set_speaker_muted') {
          speakerMuted = !!cmd.muted;
          if (!speakerMuted && ctx && ctx.state === 'suspended') {
            ctx.resume();
          }
          Object.keys(peerGains).forEach(function(pid) {
            var g = peerGains[pid];
            if (g) {
              g.gain.setValueAtTime((speakerMuted || !!localMutedMap[pid]) ? 0 : ((typeof volumeMap[pid] === 'number') ? volumeMap[pid] : 1.0), ctx.currentTime);
            }
          });
          log('Speaker mute set: ' + speakerMuted);
        } else if (cmd.type === 'mute_player') {
          localMutedMap[cmd.playerId] = !!cmd.muted;
          var g2 = peerGains[cmd.playerId];
          if (g2) {
            g2.gain.setValueAtTime((speakerMuted || !!localMutedMap[cmd.playerId]) ? 0 : ((typeof volumeMap[cmd.playerId] === 'number') ? volumeMap[cmd.playerId] : 1.0), ctx.currentTime);
          }
          log('Player ' + cmd.playerId + ' muted: ' + !!cmd.muted);
        } else if (cmd.type === 'set_player_volume') {
          volumeMap[cmd.playerId] = cmd.volume;
          var g3 = peerGains[cmd.playerId];
          if (g3) {
            var vol = Math.max(0, Math.min(1.0, cmd.volume));
            g3.gain.setValueAtTime((speakerMuted || !!localMutedMap[cmd.playerId]) ? 0 : vol, ctx.currentTime);
          }
        }
      };

      // Periodic check to keep AudioContext active on iOS
      setInterval(function() {
        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume();
        }
      }, 1000);

      window.addEventListener('load', initMicrophone);
      if (document.readyState === 'complete') {
        initMicrophone();
      }
    })();
  </script>
</body>
</html>
  `;

  return (
    <View style={styles.hiddenContainer} pointerEvents="none">
      <WebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: voipHtml, baseUrl: 'http://localhost' }}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        allowsInlineMediaPlayback={true}
        mediaPlaybackRequiresUserAction={false}
        androidLayerType="hardware"
        mediaCapturePermissionGrantType="grant"
        onMessage={handleMessage}
        style={styles.hiddenWebView}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  hiddenContainer: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0.01,
    overflow: 'hidden',
    bottom: -100,
    left: -100,
  },
  hiddenWebView: {
    width: 1,
    height: 1,
  },
});
