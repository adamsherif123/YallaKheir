import { useCallback, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { AnimatedCounter } from '@/components/AnimatedCounter';
import { Avatar } from '@/components/Avatar';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { ProgressBar } from '@/components/ProgressBar';
import { Text } from '@/components/Text';
import { useLocale } from '@/lib/i18n';
import type { Category } from '@/lib/types';
import { categoryColors, spacing } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeProvider';

const BUTTON_VARIANTS = ['primary', 'secondary', 'ghost', 'danger'] as const;
const BUTTON_SIZES = ['sm', 'md', 'lg'] as const;
const CATEGORIES = Object.keys(categoryColors) as Category[];
const CHIP_LABELS = ['Medical', 'Food', 'Water', 'Education', 'Housing', 'Debt relief', 'Orphans'];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="h2">{title}</Text>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

export default function KitchenSinkScreen() {
  const { colors, isDark, toggle } = useTheme();
  const { locale, setLocale } = useLocale();
  const [replayKey, setReplayKey] = useState(0);
  const [selectedChips, setSelectedChips] = useState<Set<string>>(new Set(['Food']));
  const [nameText, setNameText] = useState('');
  const [amountText, setAmountText] = useState('');
  const [amountPiastres, setAmountPiastres] = useState(0);

  const toggleChip = useCallback((label: string) => {
    setSelectedChips((prev) => {
      const next = new Set(prev);
      if (next.has(label)) next.delete(label);
      else next.add(label);
      return next;
    });
  }, []);

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.content}>
      <View style={styles.controlsRow}>
        <Button variant="secondary" size="sm" onPress={toggle}>
          {isDark ? 'Dark' : 'Light'}
        </Button>
        <Button variant="secondary" size="sm" onPress={() => setLocale(locale === 'ar' ? 'en' : 'ar')}>
          {locale === 'ar' ? 'عربي' : 'English'}
        </Button>
        <Button variant="secondary" size="sm" onPress={() => setReplayKey((k) => k + 1)}>
          Replay animations
        </Button>
      </View>

      <Section title="AnimatedCounter">
        <Text variant="caption" color="textMuted">
          formatCurrency(12840000, &quot;ar&quot;)
        </Text>
        <AnimatedCounter key={`ar-${replayKey}`} target={12_840_000} format="currency" locale="ar" />
        <Text variant="caption" color="textMuted">
          formatCurrency(12840000, &quot;en&quot;)
        </Text>
        <AnimatedCounter key={`en-${replayKey}`} target={12_840_000} format="currency" locale="en" />
      </Section>

      <Section title="ProgressBar">
        <Text variant="caption" color="textMuted">
          0
        </Text>
        <ProgressBar key={`p0-${replayKey}`} value={0} />
        <Text variant="caption" color="textMuted">
          0.5
        </Text>
        <ProgressBar key={`p1-${replayKey}`} value={0.5} />
        <Text variant="caption" color="textMuted">
          1
        </Text>
        <ProgressBar key={`p2-${replayKey}`} value={1} />
        <Text variant="caption" color="textMuted">
          1.4 (overfunded — clamps to 1, does not overflow)
        </Text>
        <ProgressBar key={`p3-${replayKey}`} value={1.4} />
      </Section>

      <Section title="Avatar">
        <View style={styles.row}>
          <Avatar name="أحمد حسن" />
          <Avatar name="Ahmed Hassan" />
        </View>
      </Section>

      <Section title="Badge — giving types">
        <View style={styles.rowWrap}>
          <Badge variant="neutral" label="Sadaqah" />
          <Badge variant="neutral" label="Sadaqah Jariya" />
          <Badge variant="zakat" label="Zakat" />
          <Badge variant="zakat" label="Zakat Eligible" />
        </View>
      </Section>

      <Section title="Badge — categories">
        <View style={styles.rowWrap}>
          {CATEGORIES.map((category) => (
            <Badge key={category} variant="category" category={category} label={category} />
          ))}
        </View>
      </Section>

      <Section title="Badge — status">
        <View style={styles.rowWrap}>
          <Badge variant="status" status="pending" label="Pending" />
          <Badge variant="status" status="succeeded" label="Succeeded" />
          <Badge variant="status" status="failed" label="Failed" />
          <Badge variant="status" status="refunded" label="Refunded" />
        </View>
      </Section>

      <Section title="Button — every variant × size">
        <Text variant="caption" color="textMuted">
          Default (press any button to see the interactive &quot;pressed&quot; scale animation —
          that state is inherently interactive, not statically renderable)
        </Text>
        {BUTTON_VARIANTS.map((variant) => (
          <View key={variant} style={styles.rowWrap}>
            {BUTTON_SIZES.map((size) => (
              <Button key={`${variant}-${size}`} variant={variant} size={size} onPress={() => {}}>
                {`${variant}/${size}`}
              </Button>
            ))}
          </View>
        ))}

        <Text variant="caption" color="textMuted">
          Disabled
        </Text>
        {BUTTON_VARIANTS.map((variant) => (
          <View key={`disabled-${variant}`} style={styles.rowWrap}>
            {BUTTON_SIZES.map((size) => (
              <Button key={`d-${variant}-${size}`} variant={variant} size={size} disabled>
                {`${variant}/${size}`}
              </Button>
            ))}
          </View>
        ))}

        <Text variant="caption" color="textMuted">
          Loading
        </Text>
        {BUTTON_VARIANTS.map((variant) => (
          <View key={`loading-${variant}`} style={styles.rowWrap}>
            {BUTTON_SIZES.map((size) => (
              <Button key={`l-${variant}-${size}`} variant={variant} size={size} loading>
                {`${variant}/${size}`}
              </Button>
            ))}
          </View>
        ))}
      </Section>

      <Section title="Card">
        <View style={styles.rowWrap}>
          <Card shadow="soft">
            <Text>Soft shadow</Text>
          </Card>
          <Card shadow="raised" onPress={() => {}}>
            <Text>Raised, pressable</Text>
          </Card>
        </View>
      </Section>

      <Section title="Input">
        <Input label="Name" value={nameText} onChangeText={setNameText} placeholder="Ahmed Hassan" />
        <Input
          label="Amount (EGP)"
          value={amountText}
          onChangeText={setAmountText}
          variant="numeric"
          onChangeValue={setAmountPiastres}
          helperText={`= ${amountPiastres} piastres`}
          placeholder="0.00"
        />
        <Input label="With error" value="" onChangeText={() => {}} error="This field is required" />
      </Section>

      <Section title="Chip (row-scrollable)">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {CHIP_LABELS.map((label) => (
            <Chip key={label} label={label} selected={selectedChips.has(label)} onPress={() => toggleChip(label)} />
          ))}
        </ScrollView>
      </Section>

      <Section title="Gold text contrast">
        <Text variant="h2" color="accentText">
          accentText — readable on cream
        </Text>
        <Text variant="h2" color="accent">
          accent — do not use as text color
        </Text>
      </Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.xl,
  },
  controlsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  section: {
    gap: spacing.sm,
  },
  sectionBody: {
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
