import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { getInitials } from '../../lib/format';
import { useTheme } from '../../theme/theme-context';
import { fonts } from '../../theme/tokens';

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl';

interface AvatarProps {
  avatarUrl?: string | null;
  displayName?: string | null;
  size?: AvatarSize;
  style?: ViewStyle;
}

const SIZE_MAP: Record<AvatarSize, { box: number; font: number }> = {
  sm: { box: 36, font: 13 },
  md: { box: 44, font: 15 },
  lg: { box: 58, font: 20 },
  xl: { box: 80, font: 26 },
};

export function Avatar({ avatarUrl, displayName, size = 'md', style }: AvatarProps) {
  const { colors } = useTheme();
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [avatarUrl]);

  const dims = SIZE_MAP[size];
  const radius = dims.box / 2;
  const showImage = Boolean(avatarUrl && avatarUrl.trim().length > 0 && !imageFailed);

  return (
    <View
      style={[
        styles.frame,
        {
          width: dims.box,
          height: dims.box,
          borderRadius: radius,
          backgroundColor: colors.instrumentBg,
          borderColor: colors.accent,
        },
        style,
      ]}
    >
      {showImage ? (
        <Image
          source={{ uri: avatarUrl! }}
          style={{ width: dims.box - 2, height: dims.box - 2, borderRadius: radius }}
          resizeMode="cover"
          onError={() => setImageFailed(true)}
        />
      ) : (
        <Text
          style={[
            styles.initials,
            {
              color: colors.instrumentText,
              fontSize: dims.font,
              lineHeight: dims.font + 4,
            },
          ]}
        >
          {getInitials(displayName)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  initials: {
    fontFamily: fonts.headingBold,
  },
});
