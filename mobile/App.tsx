import React, { useState, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View, Alert } from 'react-native';
import { getAutoServerHost, DEFAULT_PORT } from './src/constants';
import { HomeScreen } from './src/screens/HomeScreen';
import { LobbyScreen } from './src/screens/LobbyScreen';
import { MafiaGameScreen } from './src/screens/MafiaGameScreen';
import { InAppVoIPBridge } from './src/components/InAppVoIPBridge';
import { wsService } from './src/services/websocket';
import { LobbyState, MafiaGameState } from './src/types';

export default function App() {
  const [screen, setScreen] = useState<'home' | 'lobby' | 'game'>('home');
  // Auto-detect the computer IP from the Expo connection
  const [serverHost, setServerHost] = useState(getAutoServerHost());
  const [serverPort, setServerPort] = useState(DEFAULT_PORT);

  const [roomCode, setRoomCode] = useState('');
  const [playerId, setPlayerId] = useState('');
  const [isHost, setIsHost] = useState(false);

  const [lobbyState, setLobbyState] = useState<LobbyState | null>(null);
  const [gameState, setGameState] = useState<MafiaGameState | null>(null);

  // Subscribe to WebSocket events
  useEffect(() => {
    const unsubscribe = wsService.subscribe((data) => {
      if (data.type === 'lobby_state') {
        setLobbyState(data);
        // If we were in game and server resets to lobby:
        if (screen === 'game') {
          setScreen('lobby');
        }
      } else if (data.type === 'game_state') {
        setGameState(data.data);
        if (screen !== 'game') {
          setScreen('game');
        }
      } else if (data.type === 'error') {
        Alert.alert('Game Alert', data.message);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [screen]);

  const handleRoomJoined = (
    code: string,
    pid: string,
    host: boolean,
    initialPlayer?: { id: string; nickname: string; avatar_color: string; is_host: boolean }
  ) => {
    setRoomCode(code);
    setPlayerId(pid);
    setIsHost(host);
    if (initialPlayer) {
      setLobbyState({
        room_code: code,
        host_id: host ? pid : '',
        selected_game: 'mafia',
        players: [
          {
            id: pid,
            nickname: initialPlayer.nickname,
            avatar_color: initialPlayer.avatar_color,
            is_host: host,
            is_connected: true,
          },
        ],
      });
    }
    setScreen('lobby');

    // Connect WebSocket
    wsService.connect(serverHost, serverPort, code, pid);
  };

  const handleLeaveRoom = () => {
    wsService.disconnect();
    setRoomCode('');
    setPlayerId('');
    setLobbyState(null);
    setGameState(null);
    setScreen('home');
  };

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      {screen === 'home' && (
        <HomeScreen
          serverHost={serverHost}
          setServerHost={setServerHost}
          serverPort={serverPort}
          setServerPort={setServerPort}
          onRoomJoined={handleRoomJoined}
        />
      )}

      {screen === 'lobby' && (
        <LobbyScreen
          lobbyState={lobbyState}
          myPlayerId={playerId}
          serverHost={serverHost}
          serverPort={serverPort}
          onLeaveRoom={handleLeaveRoom}
        />
      )}

      {screen === 'game' && gameState && (
        <MafiaGameScreen
          gameState={gameState}
          myPlayerId={playerId}
          isHost={isHost}
          roomCode={roomCode}
          serverHost={serverHost}
          serverPort={serverPort}
        />
      )}

      {Boolean(roomCode && playerId) && (
        <InAppVoIPBridge
          roomCode={roomCode}
          playerId={playerId}
          nickname={
            (screen === 'lobby'
              ? lobbyState?.players?.find((p) => p.id === playerId)?.nickname
              : gameState?.players?.find((p) => p.id === playerId)?.nickname) || 'Player'
          }
          peerIds={
            (screen === 'lobby'
              ? lobbyState?.players?.filter((p) => p.id !== playerId).map((p) => p.id)
              : gameState?.players?.filter((p) => p.id !== playerId).map((p) => p.id)) || []
          }
          serverHost={serverHost}
          serverPort={serverPort}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
  },
});
