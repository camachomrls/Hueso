import { Stack } from 'expo-router';
import React from 'react';
import { useTheme } from '../../../src/theme/theme-context';

export default function MusicianDetailLayout() {
  const { colors } = useTheme();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="request" />
    </Stack>
  );
}
