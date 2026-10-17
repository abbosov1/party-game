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
  nickname,
  peerIds = [],
}) => {
  const webViewRef = useRef<WebView>(null);
  const isMountedRef = useRef(true);
  const isEngineReadyRef = useRef(false);

  // 1. Configure iOS/Android hardware audio session & request permissions
  useEffect(() => {
    isMountedRef.current = true;
    const setupAudioSession = async () => {
      try {
        // MUST set allowsRecording: true on iOS to enable hardware microphone capture
        await setAudioModeAsync({
          allowsRecording: true,
          playsInSilentMode: true,
          interruptionMode: 'doNotMix',
          shouldPlayInBackground: true,
        });

        const current = await getRecordingPermissionsAsync();
        if (!current.granted) {
          const res = await requestRecordingPermissionsAsync();
          console.log('[VoIP Bridge] Mic permission result:', res.granted);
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

  // 2. Send commands to WebView WebRTC engine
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

  // 4. Listen to incoming WebRTC signals from game WebSocket and forward to WebView
  useEffect(() => {
    const unsubscribe = wsService.subscribe((data) => {
      if (!data) return;
      if (data.type === 'webrtc_signal') {
        const fromId = data.from_id;
        const signal = data.signal;
        if (fromId && signal && webViewRef.current) {
          const js = `if (window.handleNativeSignal) { window.handleNativeSignal(${JSON.stringify(fromId)}, ${JSON.stringify(signal)}); } true;`;
          webViewRef.current.injectJavaScript(js);
        }
      }
    });

    return () => {
      unsubscribe();
    };
  }, []);

  // 5. Synchronize room peers whenever player list changes
  useEffect(() => {
    if (!webViewRef.current || !isEngineReadyRef.current) return;
    const js = `if (window.syncPeers) { window.syncPeers(${JSON.stringify(peerIds)}); } true;`;
    webViewRef.current.injectJavaScript(js);
  }, [peerIds]);

  // 6. Handle messages posted from inside the WebView
  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'voip_ready') {
        console.log('[VoIP Bridge] WebRTC Live Voice Engine READY!');
        isEngineReadyRef.current = true;
        // Sync current room peers immediately
        const js = `if (window.syncPeers) { window.syncPeers(${JSON.stringify(peerIds)}); } true;`;
        webViewRef.current?.injectJavaScript(js);
      } else if (data.type === 'signal') {
        // Send WebRTC signal (SDP Offer/Answer or ICE Candidate) via game WebSocket
        wsService.send({
          type: 'webrtc_signal',
          target_id: data.target_id,
          signal: data.signal,
        });
      } else if (data.type === 'speaking') {
        voiceService.handleLocalSpeakingChange(!!data.speaking);
        // Broadcast speaking update to all players
        wsService.send({
          type: 'voice_speaking',
          speaking: !!data.speaking,
          channel: voiceService.getState().channel,
        });
      } else if (data.type === 'log') {
        console.log('[VoIP Bridge Log]:', data.message);
      } else if (data.type === 'voip_error') {
        console.warn('[VoIP Bridge Error]:', data.error);
      }
    } catch (err) {
      console.warn('[VoIP Bridge] Message parse error:', event.nativeEvent.data);
    }
  };

  if (!roomCode || !playerId) {
    return null;
  }

  // Pure WebRTC Voice Mesh running silently in local origin
  const voipHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>VoIP Bridge</title>
</head>
<body>
  <div id="status">VoIP Active</div>

  <script>
    (function() {
      var myId = "${playerId}";
      var peers = {}; // peerId -> { pc, audioElem, gainNode }
      var localStream = null;
      var audioCtx = null;
      var analyser = null;

      var micMuted = false; // Open Mic by default!
      var speakerMuted = false;
      var localMutedMap = {};
      var volumeMap = {};
      var isSpeakingLocal = false;

      function postToRN(data) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(data));
        }
      }

      function log(msg) {
        postToRN({ type: 'log', message: msg });
      }

      var rtcConfig = {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
          { urls: 'stun:stun3.l.google.com:19302' },
          { urls: 'stun:stun4.l.google.com:19302' }
        ],
        iceCandidatePoolSize: 6
      };

      // 1. Setup AudioContext and VAD (Voice Activity Detection)
      function setupAudioEngine(stream) {
        try {
          var AudioCtxClass = window.AudioContext || window.webkitAudioContext;
          if (AudioCtxClass) {
            audioCtx = new AudioCtxClass();
            var source = audioCtx.createMediaStreamSource(stream);
            analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);

            var dataArr = new Uint8Array(analyser.frequencyBinCount);
            setInterval(function() {
              if (audioCtx && audioCtx.state === 'suspended') {
                audioCtx.resume();
              }
              if (!analyser || micMuted) {
                if (isSpeakingLocal) {
                  isSpeakingLocal = false;
                  postToRN({ type: 'speaking', speaking: false });
                }
                return;
              }

              analyser.getByteFrequencyData(dataArr);
              var sum = 0;
              for (var i = 0; i < dataArr.length; i++) {
                sum += dataArr[i];
              }
              var avg = sum / dataArr.length;
              var speakingNow = avg > 14;
              if (speakingNow !== isSpeakingLocal) {
                isSpeakingLocal = speakingNow;
                postToRN({ type: 'speaking', speaking: speakingNow });
              }
            }, 120);
          }
        } catch (e) {
          log('VAD setup warning: ' + e.message);
        }
      }

      // 2. Capture Microphone
      function initMic() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          postToRN({ type: 'voip_error', error: 'getUserMedia not supported' });
          return;
        }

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
          localStream.getAudioTracks().forEach(function(t) {
            t.enabled = !micMuted;
          });
          setupAudioEngine(stream);
          postToRN({ type: 'voip_ready' });
        })
        .catch(function(err) {
          log('getUserMedia standard error: ' + err.message + '. Retrying generic audio...');
          navigator.mediaDevices.getUserMedia({ audio: true, video: false })
            .then(function(stream) {
              localStream = stream;
              localStream.getAudioTracks().forEach(function(t) {
                t.enabled = !micMuted;
              });
              setupAudioEngine(stream);
              postToRN({ type: 'voip_ready' });
            })
            .catch(function(e2) {
              postToRN({ type: 'voip_error', error: e2.message });
            });
        });
      }

      // 3. Create or Retrieve Peer Connection
      function createPeer(targetId, isInitiator) {
        if (peers[targetId]) {
          return peers[targetId].pc;
        }

        var pc = new RTCPeerConnection(rtcConfig);

        // Add local mic audio tracks
        if (localStream) {
          localStream.getAudioTracks().forEach(function(track) {
            pc.addTrack(track, localStream);
          });
        }

        // On ICE Candidate generated locally
        pc.onicecandidate = function(event) {
          if (event.candidate) {
            postToRN({
              type: 'signal',
              target_id: targetId,
              signal: { candidate: event.candidate }
            });
          }
        };

        // On receiving remote live audio stream
        pc.ontrack = function(event) {
          log('Received remote live audio from ' + targetId);
          var stream = event.streams && event.streams[0] ? event.streams[0] : new MediaStream([event.track]);

          // Route to HTML5 audio element
          var audio = document.getElementById('audio_' + targetId);
          if (!audio) {
            audio = document.createElement('audio');
            audio.id = 'audio_' + targetId;
            audio.autoplay = true;
            audio.playsInline = true;
            audio.setAttribute('playsinline', '');
            audio.setAttribute('webkit-playsinline', '');
            audio.setAttribute('autoplay', '');
            document.body.appendChild(audio);
          }
          audio.srcObject = stream;
          audio.muted = speakerMuted || !!localMutedMap[targetId];
          audio.volume = (typeof volumeMap[targetId] === 'number') ? volumeMap[targetId] : 1.0;
          var p = audio.play();
          if (p && p.catch) {
            p.catch(function(e) { log('Audio play error: ' + e.message); });
          }

          // Also route via WebAudio Destination
          try {
            if (audioCtx) {
              var srcNode = audioCtx.createMediaStreamSource(stream);
              var gainNode = audioCtx.createGain();
              gainNode.gain.value = (speakerMuted || !!localMutedMap[targetId]) ? 0 : ((typeof volumeMap[targetId] === 'number') ? volumeMap[targetId] : 1.0);
              srcNode.connect(gainNode);
              gainNode.connect(audioCtx.destination);
              if (peers[targetId]) {
                peers[targetId].gainNode = gainNode;
              }
            }
          } catch (we) {
            log('WebAudio routing note: ' + we.message);
          }

          if (peers[targetId]) {
            peers[targetId].audioElem = audio;
          }
        };

        peers[targetId] = { pc: pc, audioElem: null, gainNode: null };

        if (isInitiator) {
          pc.createOffer({ offerToReceiveAudio: true })
            .then(function(offer) {
              return pc.setLocalDescription(offer);
            })
            .then(function() {
              postToRN({
                type: 'signal',
                target_id: targetId,
                signal: { sdp: pc.localDescription }
              });
            })
            .catch(function(err) {
              log('createOffer error: ' + err.message);
            });
        }

        return pc;
      }

      function removePeer(peerId) {
        var p = peers[peerId];
        if (p) {
          try { p.pc.close(); } catch(e) {}
          if (p.audioElem) {
            try {
              p.audioElem.pause();
              p.audioElem.srcObject = null;
              p.audioElem.remove();
            } catch(e) {}
          }
          delete peers[peerId];
          log('Removed peer: ' + peerId);
        }
      }

      // 4. Synchronize Peers (Deterministic Tie-Breaker)
      window.syncPeers = function(peerList) {
        if (!peerList || !Array.isArray(peerList)) return;

        var currentSet = {};
        peerList.forEach(function(pid) { currentSet[pid] = true; });

        // Remove disconnected peers
        Object.keys(peers).forEach(function(existingId) {
          if (!currentSet[existingId]) {
            removePeer(existingId);
          }
        });

        // Connect to new peers
        peerList.forEach(function(targetId) {
          if (targetId === myId) return;
          if (!peers[targetId]) {
            var isInitiator = myId < targetId;
            log('Initiating connection to peer: ' + targetId + ' (isInitiator=' + isInitiator + ')');
            createPeer(targetId, isInitiator);
          }
        });
      };

      // 5. Handle Incoming Signal from Peer via React Native WebSocket
      window.handleNativeSignal = function(fromId, signal) {
        if (!fromId || !signal) return;
        var isInitiator = myId < fromId;
        var pc = peers[fromId] ? peers[fromId].pc : createPeer(fromId, isInitiator);

        if (signal.sdp) {
          var desc = new RTCSessionDescription(signal.sdp);
          pc.setRemoteDescription(desc)
            .then(function() {
              if (desc.type === 'offer') {
                return pc.createAnswer();
              }
            })
            .then(function(answer) {
              if (answer) {
                return pc.setLocalDescription(answer).then(function() {
                  postToRN({
                    type: 'signal',
                    target_id: fromId,
                    signal: { sdp: pc.localDescription }
                  });
                });
              }
            })
            .catch(function(err) {
              log('SDP signal error: ' + err.message);
            });
        } else if (signal.candidate) {
          try {
            pc.addIceCandidate(new RTCIceCandidate(signal.candidate))
              .catch(function(err) {
                log('addIceCandidate note: ' + err.message);
              });
          } catch(e) {
            log('Candidate note: ' + e.message);
          }
        }
      };

      // 6. Native Audio Control Commands
      window.handleNativeCommand = function(cmd) {
        if (!cmd || !cmd.type) return;

        if (audioCtx && audioCtx.state === 'suspended') {
          audioCtx.resume();
        }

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
          log('Mic mute set: ' + micMuted);
        } else if (cmd.type === 'set_speaker_muted') {
          speakerMuted = !!cmd.muted;
          Object.keys(peers).forEach(function(pid) {
            var item = peers[pid];
            if (item.audioElem) {
              item.audioElem.muted = speakerMuted || !!localMutedMap[pid];
            }
            if (item.gainNode) {
              item.gainNode.gain.value = (speakerMuted || !!localMutedMap[pid]) ? 0 : ((typeof volumeMap[pid] === 'number') ? volumeMap[pid] : 1.0);
            }
          });
          log('Speaker mute set: ' + speakerMuted);
        } else if (cmd.type === 'mute_player') {
          localMutedMap[cmd.playerId] = !!cmd.muted;
          var p = peers[cmd.playerId];
          if (p) {
            if (p.audioElem) {
              p.audioElem.muted = speakerMuted || !!localMutedMap[cmd.playerId];
            }
            if (p.gainNode) {
              p.gainNode.gain.value = (speakerMuted || !!localMutedMap[cmd.playerId]) ? 0 : ((typeof volumeMap[cmd.playerId] === 'number') ? volumeMap[cmd.playerId] : 1.0);
            }
          }
          log('Player ' + cmd.playerId + ' muted: ' + !!cmd.muted);
        } else if (cmd.type === 'set_player_volume') {
          volumeMap[cmd.playerId] = cmd.volume;
          var p2 = peers[cmd.playerId];
          if (p2) {
            var vol = Math.max(0, Math.min(1.0, cmd.volume));
            if (p2.audioElem) p2.audioElem.volume = vol;
            if (p2.gainNode) p2.gainNode.gain.value = (speakerMuted || !!localMutedMap[cmd.playerId]) ? 0 : vol;
          }
        }
      };

      // Start engine
      window.addEventListener('load', initMic);
      if (document.readyState === 'complete') {
        initMic();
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
