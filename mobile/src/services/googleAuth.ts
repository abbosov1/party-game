import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export const GOOGLE_CLIENT_ID_STORAGE_KEY = '@campus_party_google_client_id';

// Read Web Client ID and iOS Client ID from environment variables
export const DEFAULT_GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ||
  '';

export const DEFAULT_GOOGLE_IOS_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '';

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
      console.warn('Error configuring Google Sign-In:', e);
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
   * Native Google Sign-In flow displaying a native modal (Bottom Sheet).
   * Executes GoogleSignin.hasPlayServices() and GoogleSignin.signIn().
   */
  async signInWithGoogle(customClientId?: string): Promise<GoogleAuthResult | null> {
    const activeClientId = customClientId || (await this.getStoredClientId());
    this.configure(activeClientId);

    try {
      if (Platform.OS === 'android') {
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      }

      const response = await GoogleSignin.signIn();

      if ((response as any).type === 'cancelled') {
        return null;
      }

      // Handle both v16 structured response ({ type: 'success', data: { idToken, user } }) and legacy
      const payload = (response as any).data || response;
      const idToken = payload.idToken || (response as any).idToken;
      const user = payload.user || (response as any).user || {};

      if (!idToken) {
        throw new Error('Google Sign-In failed: No ID Token received from Google.');
      }

      return {
        token: idToken,
        idToken: idToken,
        email: user.email || '',
        name: user.name || '',
        googleId: user.id || '',
        photo: user.photo || '',
      };
    } catch (error: any) {
      if (error.code === statusCodes.SIGN_IN_CANCELLED) {
        return null;
      }
      if (error.code === statusCodes.IN_PROGRESS) {
        throw new Error('Google Sign-In is already in progress.');
      }
      if (error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new Error('Google Play Services is not available or outdated.');
      }
      console.warn('Google Sign-In native error:', error);
      throw error;
    }
  },

  async signOut(): Promise<void> {
    try {
      await GoogleSignin.signOut();
    } catch (e) {
      console.warn('Error during Google sign-out:', e);
    }
  },
};
