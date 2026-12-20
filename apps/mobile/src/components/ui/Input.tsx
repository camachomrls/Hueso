import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../../theme/theme-context';
import { radii, spacing, typography } from '../../theme/tokens';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: keyof typeof Ionicons.glyphMap;
  leftIconColor?: string;
  leftElement?: React.ReactNode;
  rightElement?: React.ReactNode;
  surface?: 'card' | 'inner';
  containerStyle?: ViewStyle;
}

export function Input({
  label,
  error,
  helperText,
  leftIcon,
  leftIconColor,
  leftElement,
  rightElement,
  surface = 'card',
  containerStyle,
  multiline,
  style,
  onFocus,
  onBlur,
  ...rest
}: InputProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);

  const bgColor = surface === 'inner' ? colors.innerCard : colors.card;
  const borderColor = error ? colors.dangerBorder : focused ? colors.accent : colors.border;

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? <Text style={[styles.label, { color: colors.textSoft }]}>{label}</Text> : null}
      <View
        style={[
          styles.fieldShell,
          {
            backgroundColor: bgColor,
            borderColor,
          },
          multiline && styles.multilineShell,
        ]}
      >
        {leftElement ? <View style={styles.adornment}>{leftElement}</View> : null}
        {!leftElement && leftIcon ? (
          <Ionicons
            name={leftIcon}
            size={18}
            color={leftIconColor ?? colors.accent}
            style={styles.leftIcon}
          />
        ) : null}
        <TextInput
          placeholderTextColor={colors.textMuted}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            { color: colors.textPrimary },
            multiline && styles.multiline,
            style,
          ]}
          {...rest}
        />
        {rightElement ? <View style={styles.adornment}>{rightElement}</View> : null}
      </View>
      {error ? (
        <Text style={[styles.error, { color: colors.dangerText }]}>{error}</Text>
      ) : helperText ? (
        <Text style={[styles.helper, { color: colors.textMuted }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs,
  },
  label: {
    ...typography.captionStrong,
  },
  fieldShell: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  multilineShell: {
    alignItems: 'flex-start',
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
  },
  leftIcon: {
    flexShrink: 0,
  },
  adornment: {
    flexShrink: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  input: {
    flex: 1,
    paddingVertical: spacing.sm,
    minWidth: 0,
    ...typography.body,
  },
  multiline: {
    minHeight: 84,
    textAlignVertical: 'top',
    paddingTop: 2,
  },
  error: {
    ...typography.caption,
  },
  helper: {
    ...typography.caption,
  },
});
