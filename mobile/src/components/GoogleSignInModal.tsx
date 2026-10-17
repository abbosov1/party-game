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
          var host = window.location.hostname;
          var path = window.location.pathname;
          var url = window.location.href;

          // Only check when successfully landed on myaccount or post-login page (NOT during initial form filling)
          if (host === 'myaccount.google.com' || path.indexOf('/ManageAccount') !== -1 || (host === 'accounts.google.com' && path.indexOf('/b/') !== -1)) {
            var email = null;
            var name = null;

            // 1. Check data-email attribute
            var emailAttrNode = document.querySelector('[data-email]');
            if (emailAttrNode) {
              email = emailAttrNode.getAttribute('data-email');
            }

            // 2. Check aria-label containing email
            if (!email) {
              var ariaNodes = document.querySelectorAll('[aria-label*="@"]');
              for (var i = 0; i < ariaNodes.length; i++) {
                var label = ariaNodes[i].getAttribute('aria-label') || '';
                var match = label.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,})/);
                if (match) {
                  email = match[1];
                  var nameMatch = label.match(/Google (?:Account|аккаунт):?\\s*([^(]+)/i);
                  if (nameMatch && nameMatch[1]) {
                    name = nameMatch[1].trim();
                  }
                  break;
                }
              }
            }

            // 3. Try body text search for valid google email
            if (!email) {
              var bodyMatch = document.body.innerText.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,})/);
              if (bodyMatch) {
                email = bodyMatch[1];
              }
            }

            if (email) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: 'GOOGLE_AUTH_SUCCESS',
                email: email.trim().toLowerCase(),
                name: name || document.title || ''
              }));
            }
          }
        } catch(e) {}
      }

      setInterval(checkGoogleAccount, 800);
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <TouchableOpacity onPress={() => webViewRef.current?.reload()} style={styles.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="reload" size={18} color="#94a3b8" />
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={24} color="#94a3b8" />
            </TouchableOpacity>
          </View>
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
