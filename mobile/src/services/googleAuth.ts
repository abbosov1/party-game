import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Ensure browser session can complete redirect
WebBrowser.maybeCompleteAuthSession();

export const GOOGLE_CLIENT_ID_STORAGE_KEY = '@campus_party_google_client_id';

// Official Google Cloud OAuth credentials provided by user
export const DEFAULT_GOOGLE_CLIENT_ID =
  '1048666939206-189ioqrice49jv9cbqfukb6fvc4fboc7.apps.googleusercontent.com';
export const DEFAULT_GOOGLE_CLIENT_SECRET =
  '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';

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
   * opening official accounts.google.com directly.
   */
  async signInWithGoogle(customClientId?: string): Promise<GoogleAuthResult | null> {
    const clientId = (customClientId || (await this.getStoredClientId())).trim();

    if (!clientId) {
      throw new Error(
        'CLIENT_ID_REQUIRED: Для открытия официального окна Google (accounts.google.com) требуется Google Client ID.'
      );
    }

    // Authorized redirect URIs configured in Google Cloud Console
    // http://localhost:8081 is intercepted directly by native WebBrowser / ASWebAuthenticationSession
    const redirectUri =
      Platform.OS === 'web' && typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'http://localhost:8081';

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

    // Opens real native Safari / Chrome browser
    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);

    if (result.type !== 'success' || !result.url) {
      if (result.type === 'cancel' || result.type === 'dismiss') {
        return null; // User cancelled
      }
      throw new Error(`Google авторизация отменена или не удалась (статус: ${result.type})`);
    }

    // Parse tokens from redirect URL (#access_token=... or ?access_token=... or ?code=...)
    const url = result.url;
    let params: URLSearchParams;
    if (url.includes('#')) {
      params = new URLSearchParams(url.split('#')[1]);
    } else if (url.includes('?')) {
      params = new URLSearchParams(url.split('?')[1]);
    } else {
      params = new URLSearchParams();
    }

    let accessToken = params.get('access_token');
    const idToken = params.get('id_token');
    const code = params.get('code');

    // If Google returned authorization code, exchange it for tokens
    if (!accessToken && code) {
      try {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            code,
            client_id: clientId,
            client_secret: DEFAULT_GOOGLE_CLIENT_SECRET,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code',
          }).toString(),
        });

        if (tokenRes.ok) {
          const tokenData = await tokenRes.json();
          accessToken = tokenData.access_token || tokenData.id_token;
        }
      } catch (tokenErr) {
        console.warn('Error exchanging code for token:', tokenErr);
      }
    }

    const token = accessToken || idToken;

    if (!token) {
      const errorMsg = params.get('error') || params.get('error_description');
      if (errorMsg) {
        throw new Error(`Google OAuth error: ${errorMsg}`);
      }
      throw new Error('Google не вернул токен авторизации. Попробуйте еще раз.');
    }

    // Verify and fetch official Google user profile from Google's userinfo API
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
