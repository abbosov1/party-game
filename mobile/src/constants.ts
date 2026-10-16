import { Platform } from 'react-native';

// Default development IP - can be adjusted or entered in the app settings modal
export const DEFAULT_HOST = Platform.OS === 'android' ? '10.0.2.2' : 'localhost';
export const DEFAULT_PORT = '8001';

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
