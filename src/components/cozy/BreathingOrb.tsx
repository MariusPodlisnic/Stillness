import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useCozyTheme } from '@/theme/ThemeProvider';

export function BreathingOrb({
  size = 136,
  label,
  sublabel,
}: {
  size?: number;
  label: string;
  sublabel?: string;
}) {
  const { palette } = useCozyTheme();
  const scale = useSharedValue(0.92);
  const opacity = useSharedValue(0.35);

  useEffect(() => {
    scale.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 3600, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.92, { duration: 3600, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.6, { duration: 3600, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.28, { duration: 3600, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [scale, opacity]);

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <View style={[styles.container, { width: size + 28, height: size + 28 }]}>
      <Animated.View
        style={[
          styles.halo,
          {
            width: size + 24,
            height: size + 24,
            borderRadius: (size + 24) / 2,
            backgroundColor: palette.primarySoft,
          },
          haloStyle,
        ]}
      />
      <View
        style={[
          styles.inner,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: palette.surfaceElevated,
            borderColor: palette.primary,
          },
        ]}
      >
        <Text style={[styles.label, { color: palette.text }]}>{label}</Text>
        {sublabel ? (
          <Text style={[styles.sublabel, { color: palette.textMuted }]}>{sublabel}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
  },
  inner: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  label: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  sublabel: {
    fontSize: 12,
    marginTop: 2,
    textAlign: 'center',
  },
});
