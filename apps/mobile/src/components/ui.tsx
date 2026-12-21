import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { initials } from '@shortcut/core';
import { colors, radius } from '@/theme';
import { useI18n } from '@/lib/i18n';

export const DISPLAY = { fontWeight: '700' as const, letterSpacing: -0.4 };

export function Screen({ children, scroll = true, footer }: { children: ReactNode; scroll?: boolean; footer?: ReactNode }) {
  const body = scroll ? (
    <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">{children}</ScrollView>
  ) : (
    <View style={[s.content, { flex: 1 }]}>{children}</View>
  );
  return (
    <SafeAreaView style={s.screen} edges={['left', 'right']}>
      {body}
      {footer ? <View style={s.footer}>{footer}</View> : null}
    </SafeAreaView>
  );
}

export function H1({ children }: { children: ReactNode }) {
  return <Text style={[DISPLAY, { fontSize: 30, color: colors.ink }]} accessibilityRole="header">{children}</Text>;
}
export function H2({ children }: { children: ReactNode }) {
  return <Text style={[DISPLAY, { fontSize: 19, color: colors.ink }]} accessibilityRole="header">{children}</Text>;
}
export function Eyebrow({ children }: { children: ReactNode }) {
  return <Text style={{ fontSize: 12, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase', color: colors.muted }}>{children}</Text>;
}
export function Muted({ children, small }: { children: ReactNode; small?: boolean }) {
  return <Text style={{ color: colors.muted, fontSize: small ? 13 : 15 }}>{children}</Text>;
}

type Variant = 'primary' | 'dark' | 'outline' | 'danger';
export function Button({ title, onPress, variant = 'dark', disabled, busy, small }: { title: string; onPress?: () => void; variant?: Variant; disabled?: boolean; busy?: boolean; small?: boolean }) {
  const bg = variant === 'primary' ? colors.accent : variant === 'dark' ? colors.ink : colors.surface;
  const fg = variant === 'primary' || variant === 'dark' ? colors.onInk : variant === 'danger' ? colors.accent : colors.ink;
  const border = variant === 'outline' ? colors.ink : variant === 'danger' ? colors.line : bg;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy }}
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [s.btn, small && s.btnSm, { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }]}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={{ color: fg, fontWeight: '600', fontSize: small ? 13 : 16 }}>{title}</Text>}
    </Pressable>
  );
}

export function Chip({ label, on, onPress }: { label: string; on?: boolean; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={onPress} style={[s.chip, on && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
      <Text style={{ color: on ? colors.onInk : colors.ink, fontWeight: '500', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, style, dark }: { children: ReactNode; style?: ViewStyle; dark?: boolean }) {
  return <View style={[s.card, dark && { backgroundColor: colors.ink, borderColor: colors.ink }, style]}>{children}</View>;
}

/** A labelled input. `ltr` keeps phone numbers and codes left-to-right in Arabic too. */
export function Field({ label, ltr, ...props }: TextInputProps & { label: string; ltr?: boolean }) {
  const { dir } = useI18n();
  const ltrStyle = ltr ? { writingDirection: 'ltr' as const, textAlign: dir === 'rtl' ? ('right' as const) : ('left' as const) } : null;
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink }}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} {...props} style={[s.input, ltrStyle, props.style]} accessibilityLabel={label} />
    </View>
  );
}

export function Tile({ name, index = 0, size = 56 }: { name: string; index?: number; size?: number }) {
  const bg = [colors.ink, colors.brand, colors.mint][index % 3]!;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 4.5, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: index % 3 === 0 ? colors.onInk : colors.ink, fontWeight: '700', fontSize: size / 3 }}>{initials(name)}</Text>
    </View>
  );
}

export function DateTile({ dow, dom, dim }: { dow: string; dom: string; dim?: boolean }) {
  return (
    <View style={{ width: 56, height: 60, borderRadius: radius.md, backgroundColor: dim ? colors.line : colors.accent, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 11, fontWeight: '600', letterSpacing: 0.8, color: dim ? colors.ink : colors.onInk }}>{dow}</Text>
      <Text style={{ fontSize: 24, fontWeight: '700', color: dim ? colors.ink : colors.onInk }}>{dom}</Text>
    </View>
  );
}

const BADGE: Record<string, [string, string, string]> = {
  confirmed: [colors.okSoft, colors.ok, 'Confirmed'],
  completed: [colors.okSoft, colors.ok, 'Completed'],
  pending: [colors.warnSoft, colors.warn, 'Waiting for shop'],
  cancelled: [colors.accentSoft, colors.accentText, 'Cancelled'],
  declined: [colors.accentSoft, colors.accentText, 'Declined'],
  no_show: [colors.accentSoft, colors.accentText, 'Missed'],
};
export function Badge({ status }: { status: string }) {
  const { t } = useI18n();
  const [bg, fg, label] = BADGE[status] ?? [colors.lineSoft, colors.ink, status];
  return <View style={{ alignSelf: 'flex-start', backgroundColor: bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}><Text style={{ color: fg, fontSize: 12, fontWeight: '600' }}>{t(label)}</Text></View>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <View style={s.empty}><Text style={{ color: colors.muted, textAlign: 'center' }}>{children}</Text></View>;
}
export function ErrorText({ children }: { children: ReactNode }) {
  return <View style={{ backgroundColor: colors.accentSoft, padding: 12, borderRadius: radius.md }}><Text style={{ color: colors.accentText }}>{children}</Text></View>;
}
export function Loading() {
  return <View style={{ padding: 40 }}><ActivityIndicator color={colors.ink} /></View>;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  content: { padding: 20, gap: 16, paddingBottom: 40 },
  footer: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.line, padding: 16, paddingBottom: 28, gap: 10 },
  btn: { minHeight: 52, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  btnSm: { minHeight: 38, borderRadius: 999, paddingHorizontal: 14 },
  chip: { minHeight: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, justifyContent: 'center' },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, borderRadius: radius.lg, padding: 14 },
  input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  empty: { padding: 28, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line, borderRadius: radius.lg, backgroundColor: colors.surface },
});
