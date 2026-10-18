import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProfile, FriendUser, SearchedUser, IncomingFriendRequest } from '../types';
import { buildHttpUrl } from '../constants';

const USER_SESSION_KEY = '@campus_party_user_session';
export const ACCESS_TOKEN_KEY = '@campus_party_access_token';
export const REFRESH_TOKEN_KEY = '@campus_party_refresh_token';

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
      await AsyncStorage.removeItem(ACCESS_TOKEN_KEY);
      await AsyncStorage.removeItem(REFRESH_TOKEN_KEY);
    } catch (e) {
      console.warn('Failed to clear user session:', e);
    }
  },

  async getAccessToken(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(ACCESS_TOKEN_KEY);
    } catch {
      return null;
    }
  },

  async getRefreshToken(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(REFRESH_TOKEN_KEY);
    } catch {
      return null;
    }
  },

  async loginWithCredentials(
    serverHost: string,
    serverPort: string,
    payload: {
      username: string;
      password: string;
      avatar_color?: string;
    }
  ): Promise<{ user: UserProfile; action: 'login' | 'register'; message: string }> {
    const url = buildHttpUrl(serverHost, serverPort, '/api/auth/login');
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
      throw new Error(err.detail || `Kirishda xatolik yuz berdi (HTTP ${res.status})`);
    }

    const data = await res.json();
    const user: UserProfile = data.user;

    if (data.access_token) {
      await AsyncStorage.setItem(ACCESS_TOKEN_KEY, data.access_token);
      (user as any).session_token = data.access_token;
    }
    if (data.refresh_token) {
      await AsyncStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
    }

    await this.saveUserSession(user);
    return {
      user,
      action: data.action || 'login',
      message: data.message || 'Muvaffaqiyatli kirdingiz!',
    };
  },

  async refreshSession(serverHost: string, serverPort: string): Promise<UserProfile | null> {
    const refreshToken = await this.getRefreshToken();
    if (!refreshToken) return null;

    try {
      const url = buildHttpUrl(serverHost, serverPort, '/api/auth/refresh');
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': '1',
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.access_token) {
          await AsyncStorage.setItem(ACCESS_TOKEN_KEY, data.access_token);
        }
        if (data.refresh_token) {
          await AsyncStorage.setItem(REFRESH_TOKEN_KEY, data.refresh_token);
        }
        if (data.user) {
          await this.saveUserSession(data.user);
          return data.user;
        }
      }
    } catch (e) {
      console.warn('Session refresh error:', e);
    }
    return null;
  },

  async loginWithGoogle(
    serverHost: string,
    serverPort: string,
    payload: {
      token?: string;
      id_token?: string;
      email?: string;
      google_id?: string;
      suggested_username?: string;
      avatar_color?: string;
    }
  ): Promise<UserProfile> {
    const postBody = {
      ...payload,
      token: payload.token || payload.id_token,
      id_token: payload.id_token || payload.token,
    };

    let url = buildHttpUrl(serverHost, serverPort, '/api/auth/google');
    let res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': '1',
      },
      body: JSON.stringify(postBody),
    });

    if (res.status === 404) {
      url = buildHttpUrl(serverHost, serverPort, '/auth/google');
      res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': '1',
        },
        body: JSON.stringify(postBody),
      });
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Login failed with status ${res.status}`);
    }

    const data = await res.json();
    const user: UserProfile = data.user;
    if (data.token || data.access_token) {
      (user as any).session_token = data.token || data.access_token;
    }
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
      throw new Error('User search failed');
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
      throw new Error(err.detail || 'Failed to send friend request');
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
      throw new Error('Failed to load incoming requests');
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
      throw new Error(err.detail || 'Failed to respond to request');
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

  async getGameHistory(
    serverHost: string,
    serverPort: string,
    userId: string,
    limit: number = 20,
    offset: number = 0,
    gameType?: string
  ): Promise<{ total: number; history: any[] }> {
    let endpoint = `/api/users/${encodeURIComponent(userId)}/history?limit=${limit}&offset=${offset}`;
    if (gameType) {
      endpoint += `&game_type=${encodeURIComponent(gameType)}`;
    }
    const url = buildHttpUrl(serverHost, serverPort, endpoint);
    const res = await fetch(url, {
      headers: { 'ngrok-skip-browser-warning': '1' },
    });
    if (!res.ok) {
      throw new Error('Failed to load game history');
    }
    const data = await res.json();
    return {
      total: data.total || 0,
      history: data.history || [],
    };
  },

  async getGameStats(
    serverHost: string,
    serverPort: string,
    userId: string
  ): Promise<any> {
    const url = buildHttpUrl(serverHost, serverPort, `/api/users/${encodeURIComponent(userId)}/stats`);
    const res = await fetch(url, {
      headers: { 'ngrok-skip-browser-warning': '1' },
    });
    if (!res.ok) {
      throw new Error('Failed to load game stats');
    }
    const data = await res.json();
    return data.stats || null;
  },
};
