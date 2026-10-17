import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';

interface VoiceSpeakingWavesProps {
  isSpeaking: boolean;
  size?: 'small' | 'medium' | 'large';
  color?: string;
}

export const VoiceSpeakingWaves: React.FC<VoiceSpeakingWavesProps> = ({
  isSpeaking,
  size = 'medium',
  color = '#10b981',
}) => {
  const anim1 = useRef(new Animated.Value(0.3)).current;
  const anim2 = useRef(new Animated.Value(0.6)).current;
  const anim3 = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    if (!isSpeaking) {
      anim1.setValue(0.2);
      anim2.setValue(0.2);
      anim3.setValue(0.2);
      return;
    }

    const createLoop = (anim: Animated.Value, minH: number, maxH: number, duration: number) => {
      return Animated.loop(
        Animated.sequence([
          Animated.timing(anim, {
            toValue: maxH,
            duration,
            useNativeDriver: false,
          }),
          Animated.timing(anim, {
            toValue: minH,
            duration,
            useNativeDriver: false,
          }),
        ])
      );
    };

    const loop1 = createLoop(anim1, 0.2, 1.0, 240);
    const loop2 = createLoop(anim2, 0.3, 0.9, 180);
    const loop3 = createLoop(anim3, 0.25, 0.85, 290);

    loop1.start();
    loop2.start();
    loop3.start();

    return () => {
      loop1.stop();
      loop2.stop();
      loop3.stop();
    };
  }, [isSpeaking]);

  if (!isSpeaking) {
    return null;
  }

  const maxHeight = size === 'small' ? 12 : size === 'large' ? 22 : 16;
  const barWidth = size === 'small' ? 2.5 : size === 'large' ? 4 : 3;
  const gap = size === 'small' ? 2 : 3;

  return (
    <View style={[styles.container, { gap }]}>
      <Animated.View
        style={[
          styles.bar,
          {
            backgroundColor: color,
            width: barWidth,
            height: anim1.interpolate({
              inputRange: [0, 1],
              outputRange: [3, maxHeight],
            }),
          },
        ]}
      />
      <Animated.View
        style={[
          styles.bar,
          {
            backgroundColor: color,
            width: barWidth,
            height: anim2.interpolate({
              inputRange: [0, 1],
              outputRange: [4, maxHeight],
            }),
          },
        ]}
      />
      <Animated.View
        style={[
          styles.bar,
          {
            backgroundColor: color,
            width: barWidth,
            height: anim3.interpolate({
              inputRange: [0, 1],
              outputRange: [3, maxHeight * 0.85],
            }),
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 22,
    paddingHorizontal: 4,
    justifyContent: 'center',
  },
  bar: {
    borderRadius: 2,
  },
});
