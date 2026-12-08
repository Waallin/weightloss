import React from "react";
import { ActivityIndicator, Dimensions, Image, ImageSourcePropType, Text, TouchableOpacity, View, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { typography } from "../../../constants/texts";

/**
 * Gemensamma mått för alla onboardingskärmar (frågor, plan, första måltiden, steg, påminnelse),
 * så att marginaler, knappar, kort och länkar är lika stora överallt.
 */
export const ONBOARDING_PADDING = spacing.lg;
export const ONBOARDING_BUTTON_HEIGHT = 56;
export const ONBOARDING_RADIUS = 16;
export const ONBOARDING_CARD_RADIUS = 20;
/** Maskot/illustration överst på skärmar utan frågor */
export const ONBOARDING_HERO_SIZE = Math.min(Dimensions.get("window").width * 0.78, 320);

export const onboardingCard: ViewStyle = {
  backgroundColor: colors.ui.white,
  borderRadius: ONBOARDING_CARD_RADIUS,
  padding: spacing.md,
  borderWidth: 1,
  borderColor: colors.ui.cardBorder,
};

type IconName = React.ComponentProps<typeof Ionicons>["name"];

export const OnboardingButton: React.FC<{
  title: string;
  onPress: () => void;
  icon?: IconName;
  /** Ikon efter texten i stället för före */
  iconAfter?: boolean;
  variant?: "primary" | "secondary";
  loading?: boolean;
  disabled?: boolean;
}> = ({ title, onPress, icon, iconAfter = false, variant = "primary", loading = false, disabled = false }) => {
  const primary = variant === "primary";
  const fg = primary ? colors.ui.white : colors.text.primary;
  const iconColor = primary ? colors.ui.white : colors.ui.primary;
  const iconEl = icon ? <Ionicons name={icon} size={20} color={iconColor} /> : null;
  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={{
        height: ONBOARDING_BUTTON_HEIGHT,
        borderRadius: ONBOARDING_RADIUS,
        backgroundColor: primary ? colors.ui.primary : colors.ui.white,
        borderWidth: primary ? 0 : 1,
        borderColor: colors.ui.cardBorder,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={iconColor} />
      ) : (
        <>
          {iconAfter ? null : iconEl}
          <Text style={{ ...typography.button, fontSize: 18, color: fg }}>{title}</Text>
          {iconAfter ? iconEl : null}
        </>
      )}
    </TouchableOpacity>
  );
};

/** Sekundärt textval under knappen: "Not now", "Skip", "Sign in" */
export const OnboardingTextLink: React.FC<{ title: string; onPress: () => void }> = ({ title, onPress }) => (
  <TouchableOpacity
    activeOpacity={0.7}
    onPress={onPress}
    accessibilityRole="button"
    style={{ height: 44, alignItems: "center", justifyContent: "center", marginTop: spacing.xs }}
  >
    <Text style={{ ...typography.cardTitle, color: colors.goals.muted }}>{title}</Text>
  </TouchableOpacity>
);

/**
 * Knappytan längst ner. Platsen för textlänken hålls alltid, så att knappen ligger på
 * exakt samma höjd på varje skärm oavsett om det finns ett "Not now" eller inte.
 */
export const OnboardingFooter: React.FC<{
  children?: React.ReactNode;
  link?: { title: string; onPress: () => void } | null;
}> = ({ children, link }) => (
  <View style={{ paddingTop: spacing.sm }}>
    {children}
    {link ? <OnboardingTextLink title={link.title} onPress={link.onPress} /> : <View style={{ height: 44 + spacing.xs }} />}
  </View>
);

/**
 * Maskotbild överst på skärmar utan frågor. Bilderna har inbakad bakgrund, så de ligger i ett
 * rundat kort (som välkomstvyns skanningskort) i stället för att flyta med en synlig kant.
 */
export const OnboardingHero: React.FC<{ source: ImageSourcePropType }> = ({ source }) => (
  <View
    style={{
      width: ONBOARDING_HERO_SIZE,
      height: ONBOARDING_HERO_SIZE,
      borderRadius: 32,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: colors.ui.cardBorder,
      backgroundColor: colors.ui.white,
    }}
  >
    <Image source={source} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
  </View>
);
