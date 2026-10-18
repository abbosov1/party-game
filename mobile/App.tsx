import React, { useState, useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View, Alert, ActivityIndicator } from 'react-native';
import { getAutoServerHost, DEFAULT_PORT, buildHttpUrl } from './src/constants';
import { HomeScreen } from './src/screens/HomeScreen';
import { LobbyScreen } from './src/screens/LobbyScreen';
import { MafiaGameScreen } from './src/screens/MafiaGameScreen';
import { LoginScreen } from './src/screens/LoginScreen';
import { RoomInviteNotificationBanner } from './src/components/RoomInviteNotificationBanner';
import { InAppVoIPBridge } from './src/components/InAppVoIPBridge';
import { wsService } from './src/services/websocket';
import { voiceService } from './src/services/voice';
import { authService } from './src/services/auth';
import { presenceService } from './src/services/presence';
import { LobbyState, MafiaGameState, UserProfile } from './src/types';
import { LanguageProvider } from './src/i18n/LanguageContext';

export default function App() {
  const [screen, setScreen] = useState<'home' | 'lobby' | 'game'>('home');
  const [serverHost, setServerHost] = useState(getAutoServerHost());
  const [serverPort, setServerPort] = useState(DEFAULT_PORT);

  // Auth state
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  // Game state
  const [roomCode, setRoomCode] = useState('');
  const [playerId, setPlayerId] = useState('');
  const [isHost, setIsHost] = useState(false);

  const [lobbyState, setLobbyState] = useState<LobbyState | null>(null);
  const [gameState, setGameState] = useState<MafiaGameState | null>(null);

  // 1. Check local session on launch
  useEffect(() => {
    const initAuth = async () => {
      try {
        const session = await authService.loadUserSession();
        if (session) {
          setCurrentUser(session);
        }
      } catch (e) {
        console.warn('Failed to load initial session:', e);
      } finally {
        setIsAuthLoading(false);
      }
    };
    initAuth();
  }, []);

  // 2. Connect user presence when logged in
  useEffect(() => {
    if (currentUser) {
      presenceService.connect(serverHost, serverPort, currentUser.id);
    } else {
      presenceService.disconnect();
    }
  }, [currentUser, serverHost, serverPort]);

  // 3. Subscribe to room WebSocket events
  useEffect(() => {
    const unsubscribe = wsService.subscribe((data) => {
      if (data.type === 'lobby_state') {
        setLobbyState(data);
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
    initialPlayer?: {
      id: string;
      nickname: string;
      avatar_color: string;
      is_host: boolean;
      university?: string;
      faculty?: string;
      course?: string;
    }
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
            university: initialPlayer.university,
            faculty: initialPlayer.faculty,
            course: initialPlayer.course,
          },
        ],
      });
    }
    setScreen('lobby');

    // Reset voice mic & speaker to default MUTED/OFF for new room
    voiceService.resetRoomState();

    // Connect WebSocket
    wsService.connect(serverHost, serverPort, code, pid);
  };

  const handleLeaveRoom = () => {
    wsService.disconnect();
    voiceService.resetRoomState();
    setRoomCode('');
    setPlayerId('');
    setLobbyState(null);
    setGameState(null);
    setScreen('home');
  };

  const handleJoinRoomFromInvite = async (targetCode: string) => {
    if (!currentUser) return;
    if (screen !== 'home') {
      handleLeaveRoom();
    }

    try {
      const url = buildHttpUrl(serverHost, serverPort, '/api/rooms/join');
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': '1',
        },
        body: JSON.stringify({
          code: targetCode.toUpperCase().trim(),
          nickname: currentUser.username,
          avatar_color: currentUser.avatar_color,
          user_id: currentUser.id,
          university: currentUser.university,
          faculty: currentUser.faculty,
          course: currentUser.course,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || 'Не удалось присоединиться к комнате');
      }

      const data = await res.json();
      handleRoomJoined(data.room_code, data.player_id, false, {
        id: data.player_id,
        nickname: currentUser.username,
        avatar_color: currentUser.avatar_color,
        is_host: false,
        university: currentUser.university,
        faculty: currentUser.faculty,
        course: currentUser.course,
      });
    } catch (e: any) {
      Alert.alert('Ошибка входа', e.message);
    }
  };

  const handleLogout = () => {
    if (screen !== 'home') {
      handleLeaveRoom();
    }
    presenceService.disconnect();
    setCurrentUser(null);
  };

  if (isAuthLoading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#6366f1" />
      </View>
    );
  }

  return (
    <LanguageProvider>
      <View style={styles.container}>
        <StatusBar style="light" />

        {/* Auth Screen */}
        {!currentUser && (
          <LoginScreen
            serverHost={serverHost}
            setServerHost={setServerHost}
            serverPort={serverPort}
            setServerPort={setServerPort}
            onLoginSuccess={setCurrentUser}
          />
        )}

        {/* Main Screens */}
        {currentUser && screen === 'home' && (
          <HomeScreen
            user={currentUser}
            onProfileUpdated={setCurrentUser}
            onLogout={handleLogout}
            serverHost={serverHost}
            setServerHost={setServerHost}
            serverPort={serverPort}
            setServerPort={setServerPort}
            onRoomJoined={handleRoomJoined}
          />
        )}

        {currentUser && screen === 'lobby' && (
          <LobbyScreen
            lobbyState={lobbyState}
            myPlayerId={playerId}
            currentUser={currentUser}
            serverHost={serverHost}
            serverPort={serverPort}
            onLeaveRoom={handleLeaveRoom}
          />
        )}

        {currentUser && screen === 'game' && gameState && (
          <MafiaGameScreen
            gameState={gameState}
            myPlayerId={playerId}
            isHost={isHost}
            roomCode={roomCode}
            serverHost={serverHost}
            serverPort={serverPort}
            onLeaveGame={handleLeaveRoom}
          />
        )}

        {/* Real-time Room Invite Notification Modal */}
        {currentUser && (
          <RoomInviteNotificationBanner
            currentUser={currentUser}
            serverHost={serverHost}
            serverPort={serverPort}
            onJoinRoom={handleJoinRoomFromInvite}
          />
        )}

        {/* VoIP Live Audio Chat */}
        {Boolean(roomCode && playerId) && (
          <InAppVoIPBridge
            roomCode={roomCode}
            playerId={playerId}
            nickname={
              (screen === 'lobby'
                ? lobbyState?.players?.find((p) => p.id === playerId)?.nickname
                : gameState?.players?.find((p) => p.id === playerId)?.nickname) ||
              currentUser?.username ||
              'Player'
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
    </LanguageProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#060b14',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#060b14',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
