import { Image } from "expo-image";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";
import { colors, fonts, radius } from "@/lib/theme";
import { Icon, type IconName } from "./Icon";

export function Screen({
  children,
  scroll = true,
  style,
  edges = ["top"],
}: {
  children: ReactNode;
  scroll?: boolean;
  style?: StyleProp<ViewStyle>;
  edges?: Array<"top" | "bottom">;
}) {
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {scroll ? (
        <ScrollView contentContainerStyle={[styles.scrollContent, style]} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, style]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

export function Title({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.title, style]}>{children}</Text>;
}

export function H2({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[styles.h2, style]}>{children}</Text>;
}

export function Body({ children, style, muted, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; muted?: boolean; numberOfLines?: number }) {
  return (
    <Text numberOfLines={numberOfLines} style={[styles.body, muted && { color: colors.taupe }, style]}>
      {children}
    </Text>
  );
}

export function Small({ children, style, muted = true, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; muted?: boolean; numberOfLines?: number }) {
  return (
    <Text numberOfLines={numberOfLines} style={[styles.small, !muted && { color: colors.espresso }, style]}>
      {children}
    </Text>
  );
}

export function Button({
  label,
  onPress,
  variant = "primary",
  icon,
  loading,
  disabled,
  style,
  small,
}: {
  label: string;
  onPress?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "light";
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const bg = { primary: colors.espresso, secondary: colors.mist, ghost: "transparent", light: colors.sand }[variant];
  const fg = variant === "primary" ? colors.ivory : colors.espresso;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon name={icon} color={fg} size={small ? 16 : 18} /> : null}
          <Text style={[styles.buttonLabel, small && { fontSize: 13 }, { color: fg }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Chip({ label, active, onPress, style }: { label: string; active?: boolean; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && { backgroundColor: colors.espresso }, style]}
    >
      <Text style={[styles.chipLabel, active && { color: colors.ivory }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
      {children}
    </ScrollView>
  );
}

export function Card({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => [styles.card, { opacity: pressed ? 0.9 : 1 }, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={[styles.toggle, value && { backgroundColor: colors.espresso }]}
    >
      <View style={[styles.toggleKnob, value && { transform: [{ translateX: 18 }] }]} />
    </Pressable>
  );
}

export function Checkbox({ value, onChange, children }: { value: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={styles.checkRow}>
      <View style={[styles.checkBox, value && { backgroundColor: colors.espresso, borderColor: colors.espresso }]}>
        {value ? <Icon name="check" size={14} color={colors.ivory} strokeWidth={2.6} /> : null}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

export function Thumb({ uri, size = 64, style, contain = true }: { uri: string | null | undefined; size?: number | "100%"; style?: StyleProp<ViewStyle>; contain?: boolean }) {
  return (
    <View style={[styles.thumb, { width: size, height: size === "100%" ? undefined : size }, style]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} contentFit={contain ? "contain" : "cover"} transition={150} />
      ) : (
        <Icon name="image" color={colors.taupe} />
      )}
    </View>
  );
}

export function Badge({ label, dark }: { label: string; dark?: boolean }) {
  return (
    <View style={[styles.badge, dark && { backgroundColor: colors.espresso }]}>
      <Text style={[styles.badgeLabel, dark && { color: colors.ivory }]}>{label}</Text>
    </View>
  );
}

export function Loading({ label }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator color={colors.espresso} />
      {label ? <Small style={{ marginTop: 8 }}>{label}</Small> : null}
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card style={{ alignItems: "flex-start", gap: 8 }}>
      <Body>{message}</Body>
      {onRetry ? <Button small variant="secondary" label="Coba lagi" onPress={onRetry} /> : null}
    </Card>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <Card style={{ alignItems: "center", paddingVertical: 28, gap: 6 }}>
      <H2 style={{ textAlign: "center" }}>{title}</H2>
      {body ? <Body muted style={{ textAlign: "center" }}>{body}</Body> : null}
      {action ? <View style={{ marginTop: 8 }}>{action}</View> : null}
    </Card>
  );
}

export function IconButton({ name, onPress, label, dark }: { name: IconName; onPress: () => void; label: string; dark?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={10} style={[styles.iconBtn, dark && { backgroundColor: colors.espresso }]}>
      <Icon name={name} color={dark ? colors.ivory : colors.espresso} />
    </Pressable>
  );
}

/** Logo Moodis: tulisan dengan dua "o" tersenyum dan bintang. */
export function Logo({ size = 28, color = colors.espresso }: { size?: number; color?: string }) {
  const s = size;
  return (
    <View style={[styles.row, { gap: 0 }]}>
      <Text style={{ fontFamily: fonts.title, fontSize: s, color, lineHeight: s * 1.15 }}>M</Text>
      <LogoEyes size={s} color={color} />
      <Text style={{ fontFamily: fonts.title, fontSize: s, color, lineHeight: s * 1.15 }}>dis</Text>
    </View>
  );
}

export function LogoEyes({ size = 28, color = colors.espresso }: { size?: number; color?: string }) {
  const w = size * 1.25;
  return (
    <Svg width={w} height={size} viewBox="0 0 50 40">
      <Circle cx={12} cy={24} r={10} stroke={color} strokeWidth={5} fill="none" />
      <Circle cx={36} cy={24} r={10} stroke={color} strokeWidth={5} fill="none" />
      <Path d="M8 26q4-4 8 0M32 26q4-4 8 0" stroke={color} strokeWidth={3} fill="none" strokeLinecap="round" />
      <Path d="M44 2q1 5 6 6-5 1-6 6-1-5-6-6 5-1 6-6Z" fill={color} />
    </Svg>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ivory },
  scrollContent: { padding: 20, paddingBottom: 40, gap: 16 },
  title: { fontFamily: fonts.title, fontSize: 28, color: colors.espresso },
  h2: { fontFamily: fonts.title, fontSize: 18, color: colors.espresso },
  body: { fontFamily: fonts.text, fontSize: 15, lineHeight: 21, color: colors.espresso },
  small: { fontFamily: fonts.text, fontSize: 12.5, lineHeight: 17, color: colors.taupe },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  button: { borderRadius: radius.pill, paddingVertical: 15, paddingHorizontal: 22, alignItems: "center", justifyContent: "center" },
  buttonSmall: { paddingVertical: 8, paddingHorizontal: 14 },
  buttonLabel: { fontFamily: fonts.textSemi, fontSize: 15 },
  chip: { backgroundColor: colors.mist, borderRadius: radius.pill, paddingVertical: 8, paddingHorizontal: 14 },
  chipLabel: { fontFamily: fonts.textMedium, fontSize: 13, color: colors.espresso },
  card: { backgroundColor: colors.mist, borderRadius: radius.lg, padding: 16 },
  toggle: { width: 44, height: 26, borderRadius: 13, backgroundColor: colors.linen, padding: 3 },
  toggleKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: colors.white },
  checkRow: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  checkBox: { width: 20, height: 20, borderRadius: 5, borderWidth: 1.5, borderColor: colors.taupe, alignItems: "center", justifyContent: "center", marginTop: 1 },
  thumb: { backgroundColor: colors.linen, borderRadius: radius.md, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  badge: { backgroundColor: colors.sand, borderRadius: radius.pill, paddingVertical: 4, paddingHorizontal: 10, alignSelf: "flex-start" },
  badgeLabel: { fontFamily: fonts.textSemi, fontSize: 11, color: colors.espresso },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.mist },
});
