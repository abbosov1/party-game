import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProfile, FriendUser, SearchedUser, IncomingFriendRequest } from '../types';
import { buildHttpUrl } from '../constants';

const USER_SESSION_KEY = '@campus_party_user_session';

export const authService = {
  async loadUserSession(): Promise<UserProfile | null> {
    try {
      const data = await AsyncStorage.getItem(USER_SESSION_KEY);
      if (data) {
        return JSON.parse(data);
      }
    } catch (e) {
      console.warn('Failed to load user session:', e);
    }
    return null;
  },

  async saveUserSession(user: UserProfile): Promise<void> {
    try {
      await AsyncStorage.setItem(USER_SESSION_KEY, JSON.stringify(user));
    } catch (e) {
      console.warn('Failed to save user session:', e);
    }
  },

  async clearUserSession(): Promise<void> {
    try {
      await AsyncStorage.removeItem(USER_SESSION_KEY);
    } catch (e) {
      console.warn('Failed to clear user session:', e);
    }
  },

  async loginWithGoogle(
    serverHost: string,
    serverPort: string,
    payload: {
      token?: string;
      email?: string;
      google_id?: string;
      suggested_username?: string;
      avatar_color?: string;
    }
  ): Promise<UserProfile> {
    const url = buildHttpUrl(serverHost, serverPort, '/api/auth/google');
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Login failed with status ${res.status}`);
    }

    const data = await res.json();
    const user: UserProfile = data.user;
    await this.saveUserSession(user);
    return user;
  },

  async updateProfile(
    serverHost: string,
    serverPort: string,
    payload: {
      user_id: string;
      username: string;
      university: string;
      faculty: string;
      course: string;
      bio: string;
      avatar_color: string;
    }
  ): Promise<UserProfile> {
    const url = buildHttpUrl(serverHost, serverPort, '/api/users/profile');
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Update failed with status ${res.status}`);
    }

    const data = await res.json();
    const user: UserProfile = data.user;
    await this.saveUserSession(user);
    return user;
  },

  async getFriends(serverHost: string, serverPort: string, userId: string): Promise<FriendUser[]> {
    const url = buildHttpUrl(serverHost, serverPort, `/api/friends/list/${userId}`);
    const res = await fetch(url, {
      headers: { 'ngrok-skip-browser-warning': '1' },
    });
    if (!res.ok) {
      throw new Error('Failed to load friends list');
    }
    const data = await res.json();
    return data.friends || [];
  },

  async searchUsers(
    serverHost: string,
    serverPort: string,
    query: string,
    currentUserId: string
  ): Promise<SearchedUser[]> {
    const url = buildHttpUrl(
      serverHost,
      serverPort,
      `/api/users/search?q=${encodeURIComponent(query.trim())}&current_user_id=${encodeURIComponent(currentUserId)}`
    );
    const res = await fetch(url, {
      headers: { 'ngrok-skip-browser-warning': '1' },
    });
    if (!res.ok) {
      throw new Error('Ошибка поиска пользователей');
    }
    const data = await res.json();
    return data.users || [];
  },

  async sendFriendRequest(
    serverHost: string,
    serverPort: string,
    senderId: string,
    recipientId: string
  ): Promise<any> {
    const url = buildHttpUrl(serverHost, serverPort, '/api/friends/request');
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({ sender_id: senderId, recipient_id: recipientId }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Не удалось отправить запрос в друзья');
    }

    return await res.json();
  },

  async getIncomingFriendRequests(
    serverHost: string,
    serverPort: string,
    userId: string
  ): Promise<IncomingFriendRequest[]> {
    const url = buildHttpUrl(serverHost, serverPort, `/api/friends/requests/incoming/${userId}`);
    const res = await fetch(url, {
      headers: { 'ngrok-skip-browser-warning': '1' },
    });
    if (!res.ok) {
      throw new Error('Ошибка загрузки входящих запросов');
    }
    const data = await res.json();
    return data.requests || [];
  },

  async respondToFriendRequest(
    serverHost: string,
    serverPort: string,
    requestId: number,
    recipientId: string,
    action: 'accept' | 'decline'
  ): Promise<any> {
    const url = buildHttpUrl(serverHost, serverPort, '/api/friends/requests/respond');
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({
        request_id: requestId,
        recipient_id: recipientId,
        action,
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Не удалось ответить на запрос');
    }

    return await res.json();
  },

  async muteRoomInvitesMinute(
    serverHost: string,
    serverPort: string,
    invitationId: number,
    userId: string,
    roomCode: string
  ): Promise<void> {
    const url = buildHttpUrl(serverHost, serverPort, `/api/invitations/${invitationId}/mute_minute`);
    await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({
        user_id: userId,
        room_code: roomCode,
        duration_seconds: 60,
      }),
    }).catch(() => {});
  },

  async removeFriend(
    serverHost: string,
    serverPort: string,
    userId: string,
    friendId: string
  ): Promise<boolean> {
    const url = buildHttpUrl(serverHost, serverPort, '/api/friends/remove');
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({ user_id: userId, friend_id: friendId }),
    });
    return res.ok;
  },

  async inviteFriendToRoom(
    serverHost: string,
    serverPort: string,
    roomCode: string,
    senderUserId: string,
    friendUserId: string
  ): Promise<boolean> {
    const url = buildHttpUrl(serverHost, serverPort, `/api/rooms/${roomCode}/invite`);
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({ sender_user_id: senderUserId, friend_user_id: friendUserId }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to invite friend');
    }

    return true;
  },

  async dismissInvitation(
    serverHost: string,
    serverPort: string,
    invitationId: number,
    userId: string
  ): Promise<void> {
    const url = buildHttpUrl(serverHost, serverPort, `/api/invitations/${invitationId}/dismiss`);
    await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify({ invitation_id: invitationId, user_id: userId }),
    }).catch(() => {});
  },
};
