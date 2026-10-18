import { NativeModules, Platform } from 'react-native';
import Constants from 'expo-constants';

export const TUNNEL_BACKEND_HOST =
  process.env.EXPO_PUBLIC_TUNNEL_BACKEND_HOST || 'promoderation-renato-doctorally.ngrok-free.dev';

export const getAutoServerHost = (): string => {
  // 1. If public TUNNEL_BACKEND_HOST is configured, always prefer it for seamless multiplayer across different Wi-Fi & cellular networks!
  if (TUNNEL_BACKEND_HOST && TUNNEL_BACKEND_HOST.includes('.') && !TUNNEL_BACKEND_HOST.startsWith('192.')) {
    return TUNNEL_BACKEND_HOST;
  }

  // 2. Try Expo Constants hostUri (e.g. "10.18.8.209:8081" -> "10.18.8.209")
  const hostUri = Constants.expoConfig?.hostUri || (Constants as any).manifest?.debuggerHost;
  if (hostUri) {
    const ip = hostUri.split(':')[0];
    if (ip && ip !== 'localhost' && ip !== '127.0.0.1') {
      return ip;
    }
  }

  // 3. Try NativeModules scriptURL
  const scriptURL = NativeModules.SourceCode?.scriptURL;
  if (scriptURL) {
    const match = scriptURL.match(/:\/\/([^:/]+)/);
    if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
      return match[1];
    }
  }

  // 4. Fallback to active Wi-Fi IP from env or default
  return process.env.EXPO_PUBLIC_LOCAL_FALLBACK_IP || '192.168.0.160';
};

export const DEFAULT_PORT = process.env.EXPO_PUBLIC_DEFAULT_PORT || '8001';

export const buildHttpUrl = (serverHost: string, serverPort: string, path: string = ''): string => {
  let host = (serverHost || '').trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
  const cleanPath = path ? (path.startsWith('/') ? path : `/${path}`) : '';

  if (
    host.includes('ngrok') ||
    host.includes('.dev') ||
    host.includes('.app') ||
    host.includes('exp.direct') ||
    serverPort === '443' ||
    serverPort === ''
  ) {
    return `https://${host}${cleanPath}`;
  }
  return `http://${host}:${serverPort || '8001'}${cleanPath}`;
};

export const buildWsUrl = (serverHost: string, serverPort: string, path: string = ''): string => {
  let host = (serverHost || '').trim().replace(/^wss?:\/\//, '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  const cleanPath = path ? (path.startsWith('/') ? path : `/${path}`) : '';

  if (
    host.includes('ngrok') ||
    host.includes('.dev') ||
    host.includes('.app') ||
    host.includes('exp.direct') ||
    serverPort === '443' ||
    serverPort === ''
  ) {
    return `wss://${host}${cleanPath}`;
  }
  return `ws://${host}:${serverPort || '8001'}${cleanPath}`;
};

export const AVATAR_COLORS = [
  '#ef4444', // Red
  '#f97316', // Orange
  '#eab308', // Yellow
  '#10b981', // Emerald
  '#06b6d4', // Cyan
  '#3b82f6', // Blue
  '#6366f1', // Indigo
  '#a855f7', // Purple
  '#ec4899', // Pink
];
