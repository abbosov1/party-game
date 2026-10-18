import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Platform } from 'react-native';

// Ensure browser session can complete redirect
WebBrowser.maybeCompleteAuthSession();

export const GOOGLE_CLIENT_ID_STORAGE_KEY = '@campus_party_google_client_id';

// Default / fallback Google Client ID if configured
export const DEFAULT_GOOGLE_CLIENT_ID = '';

export interface GoogleAuthResult {
  token?: string;
  email: string;
  name?: string;
  googleId?: string;
}

export const googleAuthService = {
  async getStoredClientId(): Promise<string> {
    try {
      const stored = await AsyncStorage.getItem(GOOGLE_CLIENT_ID_STORAGE_KEY);
      if (stored && stored.trim().length > 0) {
        return stored.trim();
      }
    } catch (e) {
      console.warn('Error reading stored google client id:', e);
    }
    return DEFAULT_GOOGLE_CLIENT_ID;
  },

  async setStoredClientId(clientId: string): Promise<void> {
    try {
      await AsyncStorage.setItem(GOOGLE_CLIENT_ID_STORAGE_KEY, clientId.trim());
    } catch (e) {
      console.warn('Error saving google client id:', e);
    }
  },

  /**
   * Starts genuine Google OAuth 2.0 flow via system browser (Safari / Chrome)
   * opens accounts.google.com directly.
   */
  async signInWithGoogle(customClientId?: string): Promise<GoogleAuthResult | null> {
    const clientId = (customClientId || (await this.getStoredClientId())).trim();

    if (!clientId) {
      throw new Error(
        'CLIENT_ID_REQUIRED: Для открытия настоящего Google Auth (accounts.google.com) требуется Google Client ID из Google Cloud Console.'
      );
    }

    // Official redirect URI for Expo / native app
    const redirectUri = AuthSession.makeRedirectUri({
      scheme: 'partygame',
      preferLocalhost: true,
    });

    const nonce = Math.random().toString(36).substring(2) + Date.now().toString(36);

    // Official Google OAuth 2.0 authorization endpoint
    const authUrl =
      `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${encodeURIComponent(clientId)}&` +
      `redirect_uri=${encodeURIComponent(redirectUri)}&` +
      `response_type=token%20id_token&` +
      `scope=${encodeURIComponent('openid profile email')}&` +
      `prompt=select_account&` +
      `nonce=${nonce}`;

    console.log('Opening official Google OAuth URL:', authUrl);

    // Opens real Safari / Chrome system browser
    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);

    if (result.type !== 'success' || !result.url) {
      if (result.type === 'cancel' || result.type === 'dismiss') {
        return null; // User cancelled
      }
      throw new Error(`Google авторизация отменена или не удалась (статус: ${result.type})`);
    }

    // Parse tokens from redirect URL hash (#access_token=... or ?access_token=...)
    const url = result.url;
    const hash = url.includes('#') ? url.split('#')[1] : (url.includes('?') ? url.split('?')[1] : '');
    const params = new URLSearchParams(hash);

    const accessToken = params.get('access_token');
    const idToken = params.get('id_token');
    const token = accessToken || idToken;

    if (!token) {
      // Check for error in response
      const errorMsg = params.get('error') || params.get('error_description');
      if (errorMsg) {
        throw new Error(`Google OAuth error: ${errorMsg}`);
      }
      throw new Error('Google не вернул токен авторизации.');
    }

    // Verify and fetch official Google user profile from Google's servers
    try {
      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (userInfoRes.ok) {
        const userInfo = await userInfoRes.json();
        return {
          token,
          email: userInfo.email,
          name: userInfo.name,
          googleId: userInfo.sub,
        };
      }
    } catch (fetchErr) {
      console.warn('Error fetching google userinfo:', fetchErr);
    }

    return {
      token,
      email: '',
    };
  },
};
