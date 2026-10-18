import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import * as WebBrowser from 'expo-web-browser';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

// Ensure browser session can complete redirect in Expo Go and Web
WebBrowser.maybeCompleteAuthSession();

export const GOOGLE_CLIENT_ID_STORAGE_KEY = '@campus_party_google_client_id';

// Read Web Client ID and iOS Client ID from environment variables
export const DEFAULT_GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ||
  '1083918106693-3qai3thvvv9h39ng1hemjks0in5b6cj5.apps.googleusercontent.com';

export const DEFAULT_GOOGLE_IOS_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '';

export const DEFAULT_GOOGLE_CLIENT_SECRET =
  process.env.EXPO_PUBLIC_GOOGLE_CLIENT_SECRET ||
  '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';

export const TUNNEL_CALLBACK_URL =
  process.env.EXPO_PUBLIC_GOOGLE_CALLBACK_URL ||
  'https://promoderation-renato-doctorally.ngrok-free.dev/api/auth/google/callback';

export interface GoogleAuthResult {
  token: string;
  idToken: string;
  email: string;
  name?: string;
  googleId?: string;
  photo?: string;
}

export const googleAuthService = {
  /**
   * Configures native Google Sign-In with Web Client ID and iOS Client ID.
   */
  configure(customWebClientId?: string, customIosClientId?: string): void {
    const webClientId = (customWebClientId || DEFAULT_GOOGLE_WEB_CLIENT_ID || '').trim();
    const iosClientId = (customIosClientId || DEFAULT_GOOGLE_IOS_CLIENT_ID || '').trim();

    try {
      GoogleSignin.configure({
        webClientId: webClientId.length > 0 ? webClientId : undefined,
        iosClientId: iosClientId.length > 0 ? iosClientId : undefined,
        offlineAccess: false,
      });
    } catch (e) {
      // In Expo Go, native GoogleSignin is not linked; WebBrowser fallback is used.
    }
  },

  async getStoredClientId(): Promise<string> {
    try {
      const stored = await AsyncStorage.getItem(GOOGLE_CLIENT_ID_STORAGE_KEY);
      if (stored && stored.trim().length > 0) {
        return stored.trim();
      }
    } catch (e) {
      console.warn('Error reading stored google client id:', e);
    }
    return DEFAULT_GOOGLE_WEB_CLIENT_ID;
  },

  async setStoredClientId(clientId: string): Promise<void> {
    try {
      await AsyncStorage.setItem(GOOGLE_CLIENT_ID_STORAGE_KEY, clientId.trim());
      this.configure(clientId.trim());
    } catch (e) {
      console.warn('Error saving google client id:', e);
    }
  },

  /**
   * Universal Google Sign-In flow:
   * 1. Attempts native GoogleSignin bottom sheet (works in standalone builds).
   * 2. Automatically falls back to WebBrowser OAuth 2.0 (works in Expo Go on iOS & Android).
   */
  async signInWithGoogle(customClientId?: string): Promise<GoogleAuthResult | null> {
    const activeClientId = customClientId || (await this.getStoredClientId());

    // 1. Try Native Google Sign-In first
    try {
      this.configure(activeClientId);
      if (Platform.OS === 'android') {
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      }

      const response = await GoogleSignin.signIn();
      if ((response as any).type === 'cancelled') {
        return null;
      }

      const payload = (response as any).data || response;
      const idToken = payload.idToken || (response as any).idToken;
      const user = payload.user || (response as any).user || {};

      if (idToken) {
        return {
          token: idToken,
          idToken: idToken,
          email: user.email || '',
          name: user.name || '',
          googleId: user.id || '',
          photo: user.photo || '',
        };
      }
    } catch (nativeErr: any) {
      if (nativeErr?.code === statusCodes?.SIGN_IN_CANCELLED) {
        return null;
      }
      // If running inside Expo Go, native module throws; seamlessly fallback to WebBrowser
      console.log('Native GoogleSignin unavailable (e.g. in Expo Go), using WebBrowser OAuth flow...');
    }

    // 2. Universal WebBrowser OAuth 2.0 fallback
    return await this.signInWithWebBrowser(activeClientId);
  },

  async signInWithWebBrowser(clientId: string): Promise<GoogleAuthResult | null> {
    const isWeb = Platform.OS === 'web';
    const redirectUri = isWeb
      ? (typeof window !== 'undefined' && window.location.origin ? window.location.origin : 'http://localhost:8081')
      : TUNNEL_CALLBACK_URL;

    const returnUrl = isWeb ? redirectUri : 'partygame://';
    const nonce = Math.random().toString(36).substring(2) + Date.now().toString(36);

    const authUrl =
      `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${encodeURIComponent(clientId)}&` +
      `redirect_uri=${encodeURIComponent(redirectUri)}&` +
      `response_type=token%20id_token&` +
      `scope=${encodeURIComponent('openid profile email')}&` +
      `prompt=select_account&` +
      `nonce=${nonce}`;

    const result = await WebBrowser.openAuthSessionAsync(authUrl, returnUrl);

    if (result.type !== 'success' || !result.url) {
      if (result.type === 'cancel' || result.type === 'dismiss') {
        return null;
      }
      throw new Error(`Google authorization cancelled or failed (status: ${result.type})`);
    }

    const url = result.url;
    let params: URLSearchParams;
    if (url.includes('#')) {
      params = new URLSearchParams(url.split('#')[1]);
    } else if (url.includes('?')) {
      params = new URLSearchParams(url.split('?')[1]);
    } else {
      params = new URLSearchParams();
    }

    const accessToken = params.get('access_token');
    const idToken = params.get('id_token');
    const token = idToken || accessToken;

    if (!token) {
      const errorMsg = params.get('error') || params.get('error_description');
      if (errorMsg) {
        throw new Error(`Google OAuth error: ${errorMsg}`);
      }
      throw new Error('Google did not return an authorization token.');
    }

    let email = '';
    let name = '';
    let googleId = '';
    let photo = '';

    try {
      const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (userInfoRes.ok) {
        const userInfo = await userInfoRes.json();
        email = userInfo.email || '';
        name = userInfo.name || '';
        googleId = userInfo.sub || '';
        photo = userInfo.picture || '';
      }
    } catch (fetchErr) {
      console.warn('Error fetching google userinfo:', fetchErr);
    }

    return {
      token,
      idToken: idToken || token,
      email,
      name,
      googleId,
      photo,
    };
  },

  async signOut(): Promise<void> {
    try {
      await GoogleSignin.signOut();
    } catch (e) {
      // Ignore if not initialized
    }
  },
};
