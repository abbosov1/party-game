import React, { useState, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View, Alert } from 'react-native';
import { DEFAULT_HOST, DEFAULT_PORT } from './src/constants';
import { HomeScreen } from './src/screens/HomeScreen';
import { LobbyScreen } from './src/screens/LobbyScreen';
import { MafiaGameScreen } from './src/screens/MafiaGameScreen';
import { wsService } from './src/services/websocket';
import { LobbyState, MafiaGameState } from './src/types';

export default function App() {
  const [screen, setScreen] = useState<'home' | 'lobby' | 'game'>('home');
  // Default to local network IP for ease of multi-device testing
  const [serverHost, setServerHost] = useState('10.18.32.155');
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

  const handleRoomJoined = (code: string, pid: string, host: boolean) => {
    setRoomCode(code);
    setPlayerId(pid);
    setIsHost(host);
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
