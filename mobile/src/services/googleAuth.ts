import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, NativeModules, TurboModuleRegistry } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';

// Ensure browser session can complete redirect in Expo Go and Web
WebBrowser.maybeCompleteAuthSession();

export const GOOGLE_CLIENT_ID_STORAGE_KEY = '@campus_party_google_client_id';

// Read Web Client ID and iOS Client ID from environment variables
export const DEFAULT_GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ||
  '1048666939206-189ioqrice49jv9cbqfukb6fvc4fboc7.apps.googleusercontent.com';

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

/**
 * Safely checks if native RNGoogleSignin is compiled and available in the current binary.
 * In Expo Go, this returns null without calling TurboModuleRegistry.getEnforcing(), preventing crashes.
 */
function getNativeGoogleSigninModule(): any | null {
  // Never attempt native TurboModule in Expo Go
  if (
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient ||
    (Constants as any).appOwnership === 'expo'
  ) {
    return null;
  }

  try {
    const hasTurbo =
      typeof TurboModuleRegistry?.get === 'function'
        ? TurboModuleRegistry.get('RNGoogleSignin')
        : null;
    const hasBridge = (NativeModules as any)?.RNGoogleSignin;

    if (!hasTurbo && !hasBridge) {
      return null;
    }

    // Module is registered in native binary (e.g. standalone or custom dev client build)
    return require('@react-native-google-signin/google-signin');
  } catch {
    return null;
  }
}

export const googleAuthService = {
  /**
   * Configures native Google Sign-In with Web Client ID and iOS Client ID.
   */
  configure(customWebClientId?: string, customIosClientId?: string): void {
    const nativeModule = getNativeGoogleSigninModule();
    if (!nativeModule?.GoogleSignin) return;

    const webClientId = (customWebClientId || DEFAULT_GOOGLE_WEB_CLIENT_ID || '').trim();
    const iosClientId = (customIosClientId || DEFAULT_GOOGLE_IOS_CLIENT_ID || '').trim();

    try {
      nativeModule.GoogleSignin.configure({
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
    const nativeModule = getNativeGoogleSigninModule();

    // 1. Try Native Google Sign-In first if available
    if (nativeModule?.GoogleSignin) {
      try {
        const { GoogleSignin, statusCodes } = nativeModule;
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
        if (
          nativeErr?.code === 'SIGN_IN_CANCELLED' ||
          nativeErr?.code === nativeModule?.statusCodes?.SIGN_IN_CANCELLED
        ) {
          return null;
        }
        console.log('Native GoogleSignin unavailable or errored, using WebBrowser OAuth flow...');
      }
    }

    // 2. Universal WebBrowser OAuth 2.0 fallback (Expo Go & Web)
    return await this.signInWithWebBrowser(activeClientId);
  },

  async signInWithWebBrowser(clientId: string): Promise<GoogleAuthResult | null> {
    const isWeb = Platform.OS === 'web';
    const redirectUri = isWeb
      ? (typeof window !== 'undefined' && window.location.origin ? window.location.origin : 'http://localhost:8081')
      : TUNNEL_CALLBACK_URL;

    // Use Linking.createURL to generate the active app return URL (exp://... in Expo Go, partygame:// in standalone)
    const appReturnUrl = Linking.createURL('auth');
    const returnUrl = isWeb ? redirectUri : appReturnUrl;
    const nonce = Math.random().toString(36).substring(2) + Date.now().toString(36);

    const authUrl =
      `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${encodeURIComponent(clientId)}&` +
      `redirect_uri=${encodeURIComponent(redirectUri)}&` +
      `response_type=code%20token%20id_token&` +
      `scope=${encodeURIComponent('openid profile email')}&` +
      `state=${encodeURIComponent(appReturnUrl)}&` +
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
    const token = params.get('token') || idToken || accessToken;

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
    const nativeModule = getNativeGoogleSigninModule();
    if (!nativeModule?.GoogleSignin) return;
    try {
      await nativeModule.GoogleSignin.signOut();
    } catch (e) {
      // Ignore if not initialized
    }
  },
};
