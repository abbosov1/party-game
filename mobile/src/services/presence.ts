import { RoomInvitation } from '../types';
import { buildWsUrl } from '../constants';

type PresenceListener = (invitation: RoomInvitation) => void;
type FriendRequestListener = (req: { request_id: number; sender: any }) => void;
type FriendResponseListener = (resp: { action: 'accepted' | 'declined'; friend: any }) => void;

class PresenceService {
  private socket: WebSocket | null = null;
  private listeners: Set<PresenceListener> = new Set();
  private friendRequestListeners: Set<FriendRequestListener> = new Set();
  private friendResponseListeners: Set<FriendResponseListener> = new Set();
  private currentUserId: string | null = null;
  private serverHost: string = '';
  private serverPort: string = '';
  private pingInterval: any = null;
  private isExplicitlyClosed: boolean = false;

  subscribe(listener: PresenceListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  subscribeFriendRequest(listener: FriendRequestListener): () => void {
    this.friendRequestListeners.add(listener);
    return () => {
      this.friendRequestListeners.delete(listener);
    };
  }

  subscribeFriendResponse(listener: FriendResponseListener): () => void {
    this.friendResponseListeners.add(listener);
    return () => {
      this.friendResponseListeners.delete(listener);
    };
  }

  connect(serverHost: string, serverPort: string, userId: string) {
    if (this.socket && this.currentUserId === userId) {
      return;
    }
    this.disconnect();

    this.serverHost = serverHost;
    this.serverPort = serverPort;
    this.currentUserId = userId;
    this.isExplicitlyClosed = false;

    const wsUrl = buildWsUrl(serverHost, serverPort, `/ws/user/${userId}`);

    try {
      this.socket = new WebSocket(wsUrl);

      this.socket.onopen = () => {
        // Start ping
        this.pingInterval = setInterval(() => {
          if (this.socket && this.socket.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify({ type: 'ping' }));
          }
        }, 15000);
      };

      this.socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'room_invitation') {
            const invitation: RoomInvitation = {
              id: data.invitation_id,
              room_code: data.room_code,
              created_at: Date.now(),
              from_user_id: data.sender.id,
              from_username: data.sender.username,
              university: data.sender.university,
              faculty: data.sender.faculty,
              avatar_color: data.sender.avatar_color,
            };
            this.notifyListeners(invitation);
          } else if (data.type === 'friend_request_received') {
            this.friendRequestListeners.forEach((fn) => {
              try {
                fn(data);
              } catch (e) {}
            });
          } else if (data.type === 'friend_request_responded') {
            this.friendResponseListeners.forEach((fn) => {
              try {
                fn(data);
              } catch (e) {}
            });
          } else if (data.type === 'pending_invitations' && Array.isArray(data.invitations)) {
            // Pick most recent invitation if any
            if (data.invitations.length > 0) {
              const inv = data.invitations[0];
              const invitation: RoomInvitation = {
                id: inv.id,
                room_code: inv.room_code,
                created_at: inv.created_at * 1000,
                from_user_id: inv.from_user_id,
                from_username: inv.from_username,
                university: inv.university,
                faculty: inv.faculty,
                avatar_color: inv.avatar_color,
              };
              this.notifyListeners(invitation);
            }
          }
        } catch (e) {
          console.warn('Error parsing presence message:', e);
        }
      };

      this.socket.onerror = () => {};

      this.socket.onclose = () => {
        if (this.pingInterval) {
          clearInterval(this.pingInterval);
          this.pingInterval = null;
        }
        this.socket = null;
        // Attempt reconnect if not explicitly closed
        if (!this.isExplicitlyClosed && this.currentUserId) {
          setTimeout(() => {
            if (!this.isExplicitlyClosed && this.currentUserId) {
              this.connect(this.serverHost, this.serverPort, this.currentUserId);
            }
          }, 3000);
        }
      };
    } catch (e) {
      console.warn('Presence connection error:', e);
    }
  }

  private notifyListeners(invitation: RoomInvitation) {
    this.listeners.forEach((listener) => {
      try {
        listener(invitation);
      } catch (e) {
        console.error('Error in presence listener:', e);
      }
    });
  }

  disconnect() {
    this.isExplicitlyClosed = true;
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.currentUserId = null;
  }
}

export const presenceService = new PresenceService();
