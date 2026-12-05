import { Pressable, StyleSheet, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '../icons';
import { t } from '../language/messages';
import { useTheme } from '../theme/ThemeProvider';
import { typography } from '../theme/typography';

export type ButtonVariant = 'filled' | 'outlined' | 'tonal' | 'text';
export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  iconPosition?: 'start' | 'end';
  small?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, variant = 'filled', icon, iconPosition = 'start', small, disabled, style }: ButtonProps) {
  const { palette } = useTheme();
  const filled = variant === 'filled';
  const tonal = variant === 'tonal';
  const color = filled ? palette.onGreen : tonal ? palette.onSage : palette.green;
  const backgroundColor = filled ? palette.green : tonal ? palette.sage : 'transparent';
  const symbol = icon && <Icon name={icon} size={small ? 18 : 20} color={color} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor, opacity: disabled ? 0.45 : pressed ? 0.83 : 1 },
        variant === 'outlined' && { borderWidth: 1, borderColor: palette.hair2 },
        (small || variant === 'text') && styles.shortButton,
        style,
      ]}
    >
      {iconPosition === 'start' && symbol}
      <Text style={[typography.button, small && typography.supporting, styles.segmentText, { color }]}>{label}</Text>
      {iconPosition === 'end' && symbol}
    </Pressable>
  );
}

type Choice<Value extends string> = { value: Value; label: string; disabled?: boolean };

export function Segmented<Value extends string>({ options, value, onChange, label, testID }: {
  options: readonly Choice<Value>[]; value: Value; onChange: (value: Value) => void; label: string; testID?: string;
}) {
  const { palette } = useTheme();
  const stacked = useWindowDimensions().fontScale >= 1.5;
  return (
    <View testID={testID} accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.segmented, stacked && styles.stacked,
      { backgroundColor: palette.surface, borderColor: palette.hair2 }]}>
      {options.map((option, index) => {
        const checked = value === option.value;
        const color = checked ? palette.onSage : palette.ink2;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked, disabled: Boolean(option.disabled) }}
            disabled={option.disabled}
            onPress={() => onChange(option.value)}
            style={[styles.segment, stacked && styles.stackedSegment,
              { backgroundColor: checked ? palette.sage : palette.surface, opacity: option.disabled ? 0.45 : 1 },
              index > 0 && { borderColor: palette.hair2, ...(stacked
                ? { borderTopWidth: StyleSheet.hairlineWidth } : { borderLeftWidth: StyleSheet.hairlineWidth }) }]}
          >
            {checked && <Icon name="check" color={color} size={16} />}
            <Text style={[typography.button, styles.segmentText, { color }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Switch({ label, checked, onChange, disabled, testID }: {
  label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean; testID?: string;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={[styles.toggleTarget, disabled && styles.disabled]}
    >
      <View style={[styles.toggle, {
        backgroundColor: checked ? palette.green : palette.hair2,
        alignItems: checked ? 'flex-end' : 'flex-start',
      }]}>
        <View style={[styles.thumb, { backgroundColor: checked ? palette.onGreen : palette.surface }]} />
      </View>
    </Pressable>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { palette } = useTheme();
  const color = selected ? palette.onSage : palette.ink;
  return (
    <Pressable accessibilityLabel={label} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={styles.chipTarget}>
      <View style={[styles.chip, { backgroundColor: selected ? palette.sage : 'transparent', borderColor: selected ? palette.sage : palette.hair2 }]}>
        {selected && <Icon name="check" size={16} color={color} />}
        <Text style={[typography.supporting, styles.wrap, { color }]}>{label}</Text>
      </View>
    </Pressable>
  );
}

export function Tag({ label, tone = 'sage', icon }: { label: string; tone?: 'sage' | 'gold' | 'rust'; icon?: IconName }) {
  const { palette } = useTheme();
  const [backgroundColor, color] = tone === 'rust' ? [palette.rustSoft, palette.rust]
    : tone === 'gold' ? [palette.goldSoft, palette.goldText] : [palette.sage, palette.onSage];
  return (
    <View style={[styles.tag, { backgroundColor }]}>
      {icon && <Icon name={icon} size={14} color={tone === 'gold' ? palette.gold : color} />}
      <Text style={[typography.tag, styles.wrap, { color }]}>{label}</Text>
    </View>
  );
}

export function Checkbox({ label, checked, onChange, disabled }: {
  label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={[styles.checkbox, disabled && styles.disabled]}
    >
      <View style={[styles.box, { backgroundColor: checked ? palette.green : 'transparent', borderColor: checked ? palette.green : palette.ink2 }]}>
        {checked && <Icon name="check" size={16} color={palette.onGreen} />}
      </View>
      <Text style={[typography.supporting, styles.wrap, { color: palette.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function Stepper({ value, min = 0, max = Infinity, onChange, display = String, fewerLabel, moreLabel, compact }: {
  value: number; min?: number; max?: number; onChange: (value: number) => void;
  /** Writes the value, such as "+2 min". */
  display?: (value: number) => string;
  fewerLabel?: string; moreLabel?: string;
  /** Icon-only buttons, with the labels read out by screen readers. */
  compact?: boolean;
}) {
  const { palette } = useTheme();
  const step = (label: string, icon: IconName, disabled: boolean, next: number) => compact
    ? <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled}
      onPress={() => onChange(next)} style={({ pressed }) => [styles.stepButton, { opacity: disabled ? 0.45 : pressed ? 0.83 : 1 }]}>
      <Icon name={icon} size={20} color={palette.green} />
    </Pressable>
    : <Button label={label} icon={icon} variant="text" small disabled={disabled} onPress={() => onChange(next)} />;
  return (
    <View style={[styles.stepper, { backgroundColor: palette.paper2, borderColor: palette.hair2 }]}>
      {step(fewerLabel ?? t('common.fewer'), 'remove', value <= min, Math.max(min, value - 1))}
      <Text accessibilityLiveRegion="polite" style={[typography.listTitle, compact && styles.stepValue, { color: palette.ink }]}>{display(value)}</Text>
      {step(moreLabel ?? t('common.more'), 'add', value >= max, Math.min(max, value + 1))}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { minWidth: 48, minHeight: 48, borderRadius: 24, paddingHorizontal: 22, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  shortButton: { alignSelf: 'flex-start', paddingHorizontal: 12 },
  segmented: { flexDirection: 'row', borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  stacked: { flexDirection: 'column' },
  stackedSegment: { flex: 0 },
  segment: { flex: 1, minHeight: 48, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingVertical: 4 },
  // Android can draw a label a fraction of a pixel wider than the box it was
  // measured for, which moves the last word to a hidden second line. "All
  // upcoming" on Today showed only "All". The padding absorbs the difference.
  segmentText: { flexShrink: 1, textAlign: 'center', paddingHorizontal: 1 },
  wrap: { flexShrink: 1 },
  toggleTarget: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  toggle: { width: 46, height: 26, borderRadius: 13, justifyContent: 'center', paddingHorizontal: 3 },
  thumb: { width: 20, height: 20, borderRadius: 10 },
  chipTarget: { minWidth: 48, minHeight: 48, maxWidth: '100%', justifyContent: 'center', alignSelf: 'flex-start' },
  chip: { minHeight: 34, borderRadius: 10, borderWidth: 1, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
  tag: { minHeight: 24, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 2, flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4 },
  checkbox: { minWidth: 48, minHeight: 48, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' },
  box: { width: 22, height: 22, borderRadius: 5, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  stepper: { borderWidth: 1, borderRadius: 12, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepButton: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 56, textAlign: 'center' },
  disabled: { opacity: 0.45 },
});
