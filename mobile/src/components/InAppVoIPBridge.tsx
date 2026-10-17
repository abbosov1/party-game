import React, { useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { requestRecordingPermissionsAsync, getRecordingPermissionsAsync } from 'expo-audio';
import { voiceService } from '../services/voice';
import { buildWsUrl } from '../constants';

interface InAppVoIPBridgeProps {
  roomCode: string;
  playerId: string;
  nickname: string;
  serverHost: string;
  serverPort: string;
}

export const InAppVoIPBridge: React.FC<InAppVoIPBridgeProps> = ({
  roomCode,
  playerId,
  nickname,
  serverHost,
  serverPort,
}) => {
  const webViewRef = useRef<WebView>(null);
  const isMountedRef = useRef(true);

  // 1. Ensure Native Microphone Permission is Granted
  useEffect(() => {
    isMountedRef.current = true;
    const requestMicPermission = async () => {
      try {
        const current = await getRecordingPermissionsAsync();
        if (!current.granted) {
          const res = await requestRecordingPermissionsAsync();
          console.log('[VoIP Bridge] Mic permission requested:', res.granted);
        }
      } catch (err) {
        console.warn('[VoIP Bridge] Error checking mic permission:', err);
      }
    };

    requestMicPermission();

    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // 2. Command dispatcher to WebView
  const sendCommandToBridge = useCallback((cmd: any) => {
    if (!webViewRef.current) return;
    try {
      const jsonStr = JSON.stringify(cmd);
      // Use injectJavaScript for guaranteed delivery across iOS & Android
      const jsCode = `if (window.handleNativeCommand) { window.handleNativeCommand(${jsonStr}); } true;`;
      webViewRef.current.injectJavaScript(jsCode);
    } catch (err) {
      console.warn('[VoIP Bridge] Failed to send command to webview:', err);
    }
  }, []);

  // 3. Register sender with voiceService
  useEffect(() => {
    voiceService.registerBridge(sendCommandToBridge);

    return () => {
      voiceService.unregisterBridge();
    };
  }, [sendCommandToBridge]);

  // 4. Handle messages from WebView WebRTC engine
  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'voip_ready') {
        console.log('[VoIP Bridge] Real-time VoIP WebRTC Engine Ready!');
      } else if (data.type === 'local_speaking') {
        voiceService.handleLocalSpeakingChange(!!data.speaking);
      } else if (data.type === 'log') {
        console.log('[VoIP Bridge Log]:', data.message);
      } else if (data.type === 'voip_error') {
        console.warn('[VoIP Bridge Error]:', data.error);
      }
    } catch (err) {
      console.warn('[VoIP Bridge] Bad message from webview:', event.nativeEvent.data);
    }
  };

  if (!roomCode || !playerId) {
    return null;
  }

  const wsVoipUrl = buildWsUrl(
    serverHost,
    serverPort,
    `/ws/voip/${encodeURIComponent(roomCode)}/${encodeURIComponent(playerId)}?nickname=${encodeURIComponent(nickname || 'Player')}`
  );

  // Inline HTML for the WebRTC Mesh Voice Engine
  const voipHtml = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <title>VoIP WebRTC Bridge</title>
  <style>
    body { background: #000; color: #fff; font-family: sans-serif; margin: 0; padding: 4px; overflow: hidden; }
  </style>
</head>
<body>
  <div id="status">VoIP Initializing...</div>

  <script>
    (function() {
      var wsUrl = "${wsVoipUrl}";
      var myId = "${playerId}";
      var peers = {}; // peerId -> { pc, audioElem }
      var localStream = null;
      var audioCtx = null;
      var analyser = null;
      var ws = null;
      var reconnectTimer = null;

      var micMuted = true;
      var speakerMuted = false;
      var currentChannel = 'all';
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
          { urls: 'stun:stun2.l.google.com:19302' }
        ],
        iceCandidatePoolSize: 4
      };

      // 1. Setup AudioContext and Voice Activity Detection (VAD)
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
                  notifySpeaking(false);
                }
                return;
              }

              analyser.getByteFrequencyData(dataArr);
              var sum = 0;
              for (var i = 0; i < dataArr.length; i++) {
                sum += dataArr[i];
              }
              var avg = sum / dataArr.length;
              var speakingNow = avg > 16;
              if (speakingNow !== isSpeakingLocal) {
                isSpeakingLocal = speakingNow;
                notifySpeaking(speakingNow);
              }
            }, 150);
          }
        } catch (e) {
          log('VAD setup warning: ' + e.message);
        }
      }

      function notifySpeaking(speaking) {
        postToRN({ type: 'local_speaking', speaking: speaking });
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'speaking',
            speaking: speaking,
            channel: currentChannel
          }));
        }
      }

      // 2. Capture Microphone
      function initMic() {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          postToRN({ type: 'voip_error', error: 'getUserMedia not supported' });
          connectWebSocket();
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
          // Apply initial mic mute status (starts muted for Push-to-Talk)
          localStream.getAudioTracks().forEach(function(t) {
            t.enabled = !micMuted;
          });
          setupAudioEngine(stream);
          postToRN({ type: 'voip_ready' });
          connectWebSocket();
        })
        .catch(function(err) {
          log('getUserMedia error: ' + err.message + '. Retrying without constraints...');
          navigator.mediaDevices.getUserMedia({ audio: true, video: false })
            .then(function(stream) {
              localStream = stream;
              localStream.getAudioTracks().forEach(function(t) {
                t.enabled = !micMuted;
              });
              setupAudioEngine(stream);
              postToRN({ type: 'voip_ready' });
              connectWebSocket();
            })
            .catch(function(e2) {
              postToRN({ type: 'voip_error', error: e2.message });
              connectWebSocket();
            });
        });
      }

      // 3. WebRTC Peer Connection Helper
      function getOrCreatePeer(peerId, isInitiator) {
        if (peers[peerId]) {
          return peers[peerId].pc;
        }

        var pc = new RTCPeerConnection(rtcConfig);

        // Add our microphone audio track to the peer
        if (localStream) {
          localStream.getAudioTracks().forEach(function(track) {
            pc.addTrack(track, localStream);
          });
        }

        // On receiving remote audio stream
        pc.ontrack = function(event) {
          log('Received remote audio track from ' + peerId);
          var stream = event.streams && event.streams[0] ? event.streams[0] : new MediaStream([event.track]);
          var audioElem = document.getElementById('audio_' + peerId);
          if (!audioElem) {
            audioElem = document.createElement('audio');
            audioElem.id = 'audio_' + peerId;
            audioElem.autoplay = true;
            audioElem.playsInline = true;
            audioElem.setAttribute('playsinline', '');
            audioElem.setAttribute('webkit-playsinline', '');
            document.body.appendChild(audioElem);
          }
          audioElem.srcObject = stream;
          audioElem.muted = speakerMuted || !!localMutedMap[peerId];
          audioElem.volume = (typeof volumeMap[peerId] === 'number') ? volumeMap[peerId] : 1.0;
          audioElem.play().catch(function(err) {
            log('Audio play error: ' + err.message);
          });

          if (peers[peerId]) {
            peers[peerId].audioElem = audioElem;
          }
        };

        // On ICE Candidate generated locally
        pc.onicecandidate = function(event) {
          if (event.candidate && ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({
              type: 'signal',
              target_id: peerId,
              signal_data: {
                candidate: event.candidate
              }
            }));
          }
        };

        pc.onconnectionstatechange = function() {
          log('Peer ' + peerId + ' connection state: ' + pc.connectionState);
          if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed' || pc.connectionState === 'closed') {
            removePeer(peerId);
          }
        };

        peers[peerId] = { pc: pc, audioElem: null };

        // If initiator, generate SDP offer
        if (isInitiator) {
          pc.createOffer({ offerToReceiveAudio: true })
            .then(function(offer) {
              return pc.setLocalDescription(offer);
            })
            .then(function() {
              if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({
                  type: 'signal',
                  target_id: peerId,
                  signal_data: {
                    sdp: pc.localDescription
                  }
                }));
              }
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
        }
      }

      // 4. Connect WebSocket Signaling
      function connectWebSocket() {
        if (ws) {
          try { ws.close(); } catch(e) {}
        }

        try {
          ws = new WebSocket(wsUrl);
        } catch (err) {
          log('WebSocket init error: ' + err.message);
          scheduleReconnect();
          return;
        }

        ws.onopen = function() {
          log('VoIP signaling connected to: ' + wsUrl);
          document.getElementById('status').innerText = 'VoIP Connected';
        };

        ws.onclose = function() {
          log('VoIP signaling closed. Reconnecting...');
          document.getElementById('status').innerText = 'VoIP Reconnecting...';
          scheduleReconnect();
        };

        ws.onerror = function(err) {
          log('VoIP signaling error');
        };

        ws.onmessage = function(event) {
          try {
            var msg = JSON.parse(event.data);
            if (msg.type === 'init_peers') {
              // Existing peers in the room: initiate call to them
              var peersList = msg.peers || [];
              log('Received existing peers: ' + peersList.length);
              peersList.forEach(function(peer) {
                getOrCreatePeer(peer.id, true);
              });
            } else if (msg.type === 'peer_joined') {
              log('New peer joined: ' + msg.peer_id);
              // Wait for their offer or prepare peer connection
              getOrCreatePeer(msg.peer_id, false);
            } else if (msg.type === 'peer_left') {
              log('Peer left: ' + msg.peer_id);
              removePeer(msg.peer_id);
            } else if (msg.type === 'signal') {
              var fromId = msg.from_id;
              var signal = msg.signal_data;
              if (!fromId || !signal) return;

              var pc = getOrCreatePeer(fromId, false);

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
                        if (ws && ws.readyState === WebSocket.OPEN) {
                          ws.send(JSON.stringify({
                            type: 'signal',
                            target_id: fromId,
                            signal_data: {
                              sdp: pc.localDescription
                            }
                          }));
                        }
                      });
                    }
                  })
                  .catch(function(err) {
                    log('SDP handling error: ' + err.message);
                  });
              } else if (signal.candidate) {
                try {
                  pc.addIceCandidate(new RTCIceCandidate(signal.candidate))
                    .catch(function(err) {
                      log('addIceCandidate error: ' + err.message);
                    });
                } catch (e) {
                  log('Candidate error: ' + e.message);
                }
              }
            }
          } catch (err) {
            log('WS message parse error: ' + err.message);
          }
        };
      }

      function scheduleReconnect() {
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(function() {
          connectWebSocket();
        }, 2500);
      }

      // 5. Native Command Handler from React Native
      window.handleNativeCommand = function(cmd) {
        if (!cmd || !cmd.type) return;

        if (cmd.type === 'set_mic_muted') {
          micMuted = !!cmd.muted;
          if (localStream) {
            localStream.getAudioTracks().forEach(function(t) {
              t.enabled = !micMuted;
            });
          }
          if (micMuted && isSpeakingLocal) {
            isSpeakingLocal = false;
            notifySpeaking(false);
          }
          log('Mic mute set to: ' + micMuted);
        } else if (cmd.type === 'set_speaker_muted') {
          speakerMuted = !!cmd.muted;
          Object.keys(peers).forEach(function(pid) {
            var audio = peers[pid].audioElem;
            if (audio) {
              audio.muted = speakerMuted || !!localMutedMap[pid];
            }
          });
          log('Speaker mute set to: ' + speakerMuted);
        } else if (cmd.type === 'mute_player') {
          localMutedMap[cmd.playerId] = !!cmd.muted;
          var p = peers[cmd.playerId];
          if (p && p.audioElem) {
            p.audioElem.muted = speakerMuted || !!localMutedMap[cmd.playerId];
          }
          log('Player ' + cmd.playerId + ' muted: ' + !!cmd.muted);
        } else if (cmd.type === 'set_player_volume') {
          volumeMap[cmd.playerId] = cmd.volume;
          var p2 = peers[cmd.playerId];
          if (p2 && p2.audioElem) {
            p2.audioElem.volume = Math.max(0, Math.min(1.0, cmd.volume));
          }
        } else if (cmd.type === 'set_channel') {
          currentChannel = cmd.channel || 'all';
          log('Channel set to: ' + currentChannel);
        }
      };

      // Also listen to window postMessage
      window.addEventListener('message', function(ev) {
        try {
          var cmd = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
          window.handleNativeCommand(cmd);
        } catch(e) {}
      });
      document.addEventListener('message', function(ev) {
        try {
          var cmd = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
          window.handleNativeCommand(cmd);
        } catch(e) {}
      });

      // Start engine
      window.addEventListener('load', function() {
        initMic();
      });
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
        source={{ html: voipHtml, baseUrl: 'https://party-game.local' }}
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
