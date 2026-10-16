import { buildWsUrl } from '../constants';

type MessageHandler = (data: any) => void;

class WebSocketService {
  private socket: WebSocket | null = null;
  private handlers: Set<MessageHandler> = new Set();
  private isConnecting: boolean = false;
  private roomCode: string = '';
  private playerId: string = '';
  private serverUrl: string = '';

  connect(serverHost: string, serverPort: string, roomCode: string, playerId: string) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      if (this.roomCode === roomCode && this.playerId === playerId) {
        return; // Already connected to this room
      }
      this.disconnect();
    }

    this.roomCode = roomCode;
    this.playerId = playerId;
    this.serverUrl = buildWsUrl(serverHost, serverPort, `/ws/${roomCode}/${playerId}`);
    this.isConnecting = true;

    try {
      this.socket = new WebSocket(this.serverUrl);

      this.socket.onopen = () => {
        this.isConnecting = false;
        console.log(`[WS] Connected to room ${roomCode} as ${playerId}`);
      };

      this.socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          this.handlers.forEach((handler) => handler(data));
        } catch (err) {
          console.error('[WS] Parse error:', err);
        }
      };

      this.socket.onerror = (error) => {
        console.warn('[WS] Error:', error);
      };

      this.socket.onclose = (event) => {
        this.isConnecting = false;
        console.log(`[WS] Disconnected: code=${event.code}`);
      };
    } catch (err) {
      this.isConnecting = false;
      console.error('[WS] Connection exception:', err);
    }
  }

  send(message: Record<string, any>) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
    } else {
      console.warn('[WS] Socket not open, cannot send:', message);
    }
  }

  subscribe(handler: MessageHandler) {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  disconnect() {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.isConnecting = false;
  }
}

export const wsService = new WebSocketService();
