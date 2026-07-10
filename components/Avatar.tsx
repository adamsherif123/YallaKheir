import { StyleSheet, View } from 'react-native';

import { Text } from './Text';
import { useLocale } from '@/lib/i18n';
import { getInitials } from '@/lib/text';
import { useTheme } from '@/theme/ThemeProvider';

export type AvatarSize = 'sm' | 'md' | 'lg';

export type AvatarProps = {
  name: string;
  size?: AvatarSize;
};

const SIZE_PX: Record<AvatarSize, number> = { sm: 32, md: 40, lg: 56 };

// Reference bug this guards against: "أحمد حسن" rendered as "ي" (the last
// letter of the last name) from indexing a visually-reversed string with
// name[0]. getInitials handles the split-first-name + first-grapheme logic
// correctly — never reimplement that here.
export function Avatar({ name, size = 'md' }: AvatarProps) {
  const { colors } = useTheme();
  const { locale } = useLocale();
  const dimension = SIZE_PX[size];
  const initials = getInitials(name, locale);

  return (
    <View
      style={[
        styles.base,
        { width: dimension, height: dimension, borderRadius: dimension / 2, backgroundColor: colors.primary },
      ]}
    >
      <Text color="onPrimary" style={{ fontSize: dimension * 0.4 }}>
        {initials}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
