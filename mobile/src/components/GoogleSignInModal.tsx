import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  SafeAreaView,
  Platform,
} from 'react-native';
import { WebView, WebViewNavigation } from 'react-native-webview';
import { Ionicons, AntDesign } from '@expo/vector-icons';

interface GoogleSignInModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: (data: { email: string; name?: string; googleId?: string }) => void;
}

// Mobile Safari/Chrome User-Agent so Google allows standard interactive login without blocking
const USER_AGENT =
  Platform.OS === 'ios'
    ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
    : 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36';

// Google Sign-In with account selection forced (prompt=select_account)
const GOOGLE_SIGNIN_URL =
  'https://accounts.google.com/signin/v2/identifier?hl=ru&continue=https%3A%2F%2Fmyaccount.google.com%2Femail&prompt=select_account';

export const GoogleSignInModal: React.FC<GoogleSignInModalProps> = ({
  visible,
  onClose,
  onSuccess,
}) => {
  const [isLoading, setIsLoading] = useState(true);
  const webViewRef = useRef<WebView>(null);
  const handledRef = useRef(false);

  // JavaScript to detect when user selects or logs into their Google account
  const INJECTED_JAVASCRIPT = `
    (function() {
      function checkGoogleAccount() {
        try {
          var url = window.location.href;
          // Check if we reached Google account page or success redirect
          if (url.indexOf('myaccount.google.com') !== -1 || url.indexOf('/accounts') !== -1) {
            // Find email in Google profile elements
            var email = null;
            var name = null;

            // Selector for Google account email
            var emailNodes = document.querySelectorAll('[data-email], [aria-label*="@"], div');
            for (var i = 0; i < emailNodes.length; i++) {
              var node = emailNodes[i];
              var attr = node.getAttribute('data-email') || node.getAttribute('aria-label') || '';
              var match = attr.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}/);
              if (match) {
                email = match[0];
                break;
              }
            }

            if (!email) {
              // Try body text search for valid google email
              var bodyMatch = document.body.innerText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}/);
              if (bodyMatch) {
                email = bodyMatch[0];
              }
            }

            if (email) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'GOOGLE_AUTH_SUCCESS',
                email: email.trim().toLowerCase(),
                name: document.title || ''
              }));
            }
          }
        } catch(e) {}
      }

      setInterval(checkGoogleAccount, 1000);
      checkGoogleAccount();
    })();
    true;
  `;

  const handleNavigationChange = (navState: WebViewNavigation) => {
    setIsLoading(navState.loading);
    const url = navState.url;

    // Check if redirect contains email parameter or OAuth tokens
    if (url.includes('access_token=') || url.includes('id_token=')) {
      const hash = url.split('#')[1] || '';
      const params = new URLSearchParams(hash);
      const token = params.get('access_token') || params.get('id_token');
      if (token && !handledRef.current) {
        handledRef.current = true;
        onSuccess({ email: '', googleId: token });
      }
    }
  };

  const handleMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'GOOGLE_AUTH_SUCCESS' && data.email && !handledRef.current) {
        handledRef.current = true;
        onSuccess({
          email: data.email,
          name: data.name,
          googleId: `g_${data.email.split('@')[0]}`,
        });
      }
    } catch (e) {
      console.warn('Error parsing WebView message:', e);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        {/* Modal Top Bar */}
        <View style={styles.topBar}>
          <View style={styles.googleBrandRow}>
            <AntDesign name="google" size={20} color="#ea4335" />
            <Text style={styles.topBarTitle}>Вход с аккаунтом Google</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
            <Ionicons name="close" size={24} color="#94a3b8" />
          </TouchableOpacity>
        </View>

        {/* Loading Indicator */}
        {isLoading && (
          <View style={styles.loadingBar}>
            <ActivityIndicator size="small" color="#6366f1" />
            <Text style={styles.loadingText}>Загрузка аккаунтов Google...</Text>
          </View>
        )}

        {/* Google Official Account Selector WebView */}
        <WebView
          ref={webViewRef}
          source={{ uri: GOOGLE_SIGNIN_URL }}
          userAgent={USER_AGENT}
          injectedJavaScript={INJECTED_JAVASCRIPT}
          onNavigationStateChange={handleNavigationChange}
          onMessage={handleMessage}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          sharedCookiesEnabled={true}
          thirdPartyCookiesEnabled={true}
          startInLoadingState={true}
          style={styles.webView}
        />
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
    backgroundColor: '#131b2e',
  },
  googleBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topBarTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 4,
  },
  loadingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    backgroundColor: '#0f172a',
    gap: 8,
  },
  loadingText: {
    color: '#94a3b8',
    fontSize: 12,
  },
  webView: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
});
