import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { useCozyTheme } from '@/theme/ThemeProvider';

export function AppIconAvatar({
  appName,
  iconUri,
  size = 36,
  accentColor,
}: {
  appName: string;
  iconUri?: string | null;
  size?: number;
  accentColor?: string;
}) {
  const { palette } = useCozyTheme();
  const radius = Math.round(size * 0.28);

  if (iconUri) {
    return (
      <Image
        source={{ uri: iconUri }}
        style={[
          styles.img,
          {
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: palette.surfaceSubtle,
          },
        ]}
        resizeMode="cover"
      />
    );
  }

  const initial = appName.trim().charAt(0).toUpperCase() || '?';
  return (
    <View
      style={[
        styles.fallback,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: accentColor ? `${accentColor}22` : palette.primarySoft,
          borderColor: palette.border,
        },
      ]}
    >
      <Text
        style={[
          styles.initial,
          {
            fontSize: Math.round(size * 0.44),
            color: accentColor ?? palette.primary,
          },
        ]}
      >
        {initial}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  img: {
    overflow: 'hidden',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  initial: {
    fontWeight: '700',
  },
});
