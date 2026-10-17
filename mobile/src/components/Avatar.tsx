import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { FontAwesome5 } from '@expo/vector-icons';

interface AvatarProps {
  name: string;
  color?: string;
  size?: number;
  isHost?: boolean;
  isDead?: boolean;
  isSpeaking?: boolean;
  isMutedLocally?: boolean;
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  color = '#6366f1',
  size = 48,
  isHost = false,
  isDead = false,
  isSpeaking = false,
  isMutedLocally = false,
}) => {
  const initial = name ? name.trim().charAt(0).toUpperCase() : '?';

  return (
    <View style={[styles.wrapper, { width: size, height: size }]}>
      <View
        style={[
          styles.container,
          {
            backgroundColor: isDead ? '#374151' : color,
            width: size,
            height: size,
            borderRadius: size / 2,
            opacity: isDead ? 0.6 : 1,
            borderWidth: isSpeaking ? 3 : isDead ? 2 : 0,
            borderColor: isSpeaking ? '#10b981' : isDead ? '#ef4444' : 'transparent',
          },
        ]}
      >
        {isDead ? (
          <FontAwesome5 name="skull" size={size * 0.45} color="#9ca3af" />
        ) : (
          <Text style={[styles.letter, { fontSize: size * 0.45 }]}>{initial}</Text>
        )}
      </View>

      {/* Speaking Indicator Badge */}
      {isSpeaking && (
        <View style={styles.speakingBadge}>
          <FontAwesome5 name="volume-up" size={9} color="#ffffff" />
        </View>
      )}

      {/* Locally Muted Badge */}
      {isMutedLocally && (
        <View style={styles.mutedBadge}>
          <FontAwesome5 name="volume-mute" size={8} color="#ffffff" />
        </View>
      )}

      {/* Host Crown */}
      {isHost && (
        <View style={styles.crown}>
          <FontAwesome5 name="crown" size={10} color="#fbbf24" />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 4,
  },
  letter: {
    color: '#ffffff',
    fontWeight: 'bold',
  },
  crown: {
    position: 'absolute',
    top: -5,
    right: -3,
    backgroundColor: '#1e293b',
    borderRadius: 8,
    padding: 2,
    borderWidth: 1,
    borderColor: '#fbbf24',
  },
  speakingBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    backgroundColor: '#10b981',
    borderRadius: 10,
    padding: 3,
    borderWidth: 1.5,
    borderColor: '#0f172a',
  },
  mutedBadge: {
    position: 'absolute',
    top: -4,
    left: -4,
    backgroundColor: '#ef4444',
    borderRadius: 10,
    padding: 3,
    borderWidth: 1.5,
    borderColor: '#0f172a',
  },
});
