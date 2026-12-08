import type { TextStyle } from "react-native";
import { colors } from "./colors";
import { fonts } from "./fonts";

export const textSizes = {
  xxs: 10,
  xs: 12,
  sm: 14,
  md: 16,
  lg: 18,
  xl: 20,
  xxl: 22,
  xxxl: 26,
  /** Large hero numbers (rings, gauges) */
  display: 32,
  /** Splash / wordmark lockup */
  splashWordmark: 28,
  /** Legacy layout hack: wraps vector icon inside Text on round nav button */
  roundedNavIcon: 35,
} as const;

export const lineHeights = {
  caption: 14,
  small: 18,
  body: 22,
  title: 24,
  headline: 28,
  /** Article reading body (more comfortable) */
  article: 26,
} as const;

/**
 * Single place for font size + weight + family. Prefer these over ad-hoc Text styles.
 * Adjust tokens here to change typography app-wide.
 */
export const typography = {
  sectionTitle: {
    fontFamily: fonts.primary.semiBold,
    fontSize: textSizes.lg,
    fontWeight: "600" as const,
  },
  cardTitle: {
    fontFamily: fonts.primary.semiBold,
    fontSize: textSizes.md,
    fontWeight: "600" as const,
  },
  body: {
    fontFamily: fonts.primary.regular,
    fontSize: textSizes.md,
    fontWeight: "400" as const,
  },
  small: {
    fontFamily: fonts.primary.regular,
    fontSize: textSizes.xs,
    fontWeight: "400" as const,
  },
  caption: {
    fontFamily: fonts.primary.regular,
    fontSize: textSizes.xxs,
    fontWeight: "400" as const,
  },
  captionSemiBold: {
    fontFamily: fonts.primary.semiBold,
    fontSize: textSizes.xxs,
    fontWeight: "600" as const,
  },
  /** 16px medium — default emphasized line (former `textStyles.primary` base) */
  titleMedium: {
    fontFamily: fonts.primary.medium,
    fontSize: textSizes.md,
    fontWeight: "500" as const,
  },
  bodyMedium: {
    fontFamily: fonts.primary.medium,
    fontSize: textSizes.sm,
    fontWeight: "500" as const,
  },
  /** 14px semibold — compact labels, offer rows */
  bodySemiBold: {
    fontFamily: fonts.primary.semiBold,
    fontSize: textSizes.sm,
    fontWeight: "600" as const,
  },
  screenTitle: {
    fontFamily: fonts.primary.bold,
    fontSize: textSizes.display,
    fontWeight: "700" as const,
  },
  headline: {
    fontFamily: fonts.primary.bold,
    fontSize: textSizes.xl,
    fontWeight: "700" as const,
  },
  headlineSemi: {
    fontFamily: fonts.primary.semiBold,
    fontSize: textSizes.md,
    fontWeight: "500" as const,
  },
  subheadline: {
    fontFamily: fonts.primary.semiBold,
    fontSize: textSizes.lg,
    fontWeight: "600" as const,
  },
  /** Section headings that stay bold (e.g. colored cards, legacy “Small Wins”) */
  titleBold: {
    fontFamily: fonts.primary.bold,
    fontSize: textSizes.lg,
    fontWeight: "700" as const,
  },
  /** Large emoji / icon label in stat rows */
  emojiLarge: {
    fontFamily: fonts.primary.bold,
    fontSize: textSizes.xxxl,
    fontWeight: "700" as const,
  },
  button: {
    fontFamily: fonts.primary.bold,
    fontSize: textSizes.xl,
    fontWeight: "700" as const,
  },
  buttonSecondary: {
    fontFamily: fonts.primary.bold,
    fontSize: textSizes.sm,
    fontWeight: "700" as const,
  },
  displayNumeric: {
    fontFamily: fonts.primary.bold,
    fontSize: textSizes.display,
    fontWeight: "700" as const,
  },
  statLabel: {
    fontFamily: fonts.primary.regular,
    fontSize: textSizes.xs,
    fontWeight: "400" as const,
  },
  statValue: {
    fontFamily: fonts.primary.semiBold,
    fontSize: textSizes.md,
    fontWeight: "600" as const,
  },
  splashWordmark: {
    fontFamily: fonts.primary.regular,
    fontSize: textSizes.splashWordmark,
    fontWeight: "300" as const,
  },
  splashTagline: {
    fontFamily: fonts.primary.regular,
    fontSize: textSizes.md,
    fontWeight: "300" as const,
  },
  socialProofStat: {
    fontFamily: fonts.primary.bold,
    fontSize: textSizes.xxl,
    fontWeight: "700" as const,
  },
  /** Selected row in native-style wheel pickers */
  wheelPickerSelected: {
    fontFamily: fonts.primary.bold,
    fontSize: textSizes.xxl + 6,
    fontWeight: "700" as const,
  },
} as const satisfies Record<string, TextStyle>;

export const textStyles = {
  primary: {
    ...typography.titleMedium,
    color: colors.text.primary,
  },

  secondary: {
    ...typography.body,
    color: colors.text.secondary,
  },

  /** Rubrik på alla onboardingskärmar, en storlek överallt */
  onboardingTitle: {
    ...typography.screenTitle,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.4,
    color: colors.text.primary,
  },

  /** Brödtext under rubriken på alla onboardingskärmar */
  onboardingBody: {
    fontFamily: fonts.primary.medium,
    fontWeight: "500" as const,
    fontSize: textSizes.md,
    lineHeight: 23,
    color: colors.goals.muted,
  },

  listItemTitle: {
    ...typography.sectionTitle,
    color: colors.text.primary,
  },

  listItemMeta: {
    ...typography.body,
    color: colors.text.secondary,
  },

  listItemEmphasis: {
    ...typography.bodyMedium,
    color: colors.ui.primary,
  },

  screenSectionTitle: {
    ...typography.sectionTitle,
    color: colors.text.primary,
  },
};

export const progressCardCopy = {
  goalComplete: "Goal reached",
  claim: "Claim",
  claimHint: "Tap to claim your reward",
} as const;

/** Progress screen — calendar card */
export const progressCalendarCopy = {
  sectionTitle: "Your journey",
  startedPrefix: "Started",
  legendJourneyDays: "Journey",
} as const;

/** Progress screen — circular goal gauge (center label under %) */
export const progressGaugeCopy = {
  toGoalLabel: "to goal",
} as const;

/** Progress screen — start / current / goal weights under the gauge */
export const progressWeightsCopy = {
  startLabel: "Start weight",
  currentLabel: "Current weight",
  goalLabel: "Goal weight",
  notSet: "—",
} as const;

/** Home screen — Points progress card microcopy */
export function getHomePointsMicroCopy(total: number, used: number): string {
  const remaining = total - used;
  if (total > 0 && remaining > 0) {
    return `${remaining} left today`;
  }
  if (total > 0) {
    return "You've eaten over your limit today";
  }
  return "Your daily points will show here";
}

/**
 * Diet calorie hero — encouraging line under the big remaining number.
 * Avoids repeating the remaining count (shown large above).
 */
export function getDietCalorieHeroMicroCopy(
  total: number,
  used: number,
): string {
  const remaining = total - used;
  if (total <= 0) {
    return "Your daily points will show here";
  }
  if (remaining < 0) {
    return "Over budget today. Fresh start tomorrow.";
  }
  if (remaining === 0) {
    return "Right on target. Nice work";
  }
  const ratio = remaining / total;
  if (ratio >= 0.6) {
    return "Plenty of room today. Enjoy your meals";
  }
  if (ratio >= 0.35) {
    return "Solid pace. Keep choosing well";
  }
  if (ratio >= 0.15) {
    return "Getting close. Eat mindfully";
  }
  return "Almost there. Make it count";
}

export const dietLabels = {
  /** Diet home — empty list below "Today's diet" */
  emptyDietTitle: "Nothing logged yet",
  emptyDietSubtitle: "Tap + to add food and track your day.",
  gramsUnit: "g",
  kudos: "Points",
  /** Compact suffix next to the numeric points value on food rows */
  pointsSuffix: "pts",
  /** Unit shown after calorie values on diet list rows */
  caloriesUnit: "kcal",
  recent: "Recent",
  /** Label under the hero ring number (remaining points) */
  heroPointsLeftLabel: "pts left",
  /** When remaining points are negative */
  heroPointsOverLabel: "over budget",
  /** If parent omits microcopy on the diet hero */
  heroMicrocopyFallback: "Keep it up!",
} as const;

/** Visningsläge för mat: bara poäng, båda (poäng stort + kcal litet) eller bara kcal. Väljs i Preferences. */
export const kcalLabels = {
  unit: "kcal",
  settingTitle: "Show food as",
  settingDescription: "Points or calories. Prefer calories? Switch here.",
  modeOptions: { points: "Points", kcal: "Calories" },
} as const;

export const dietFoodSearchPlaceholder =
  'Search food and recipes, e.g. "banana"' as const;

export const recipeDetailCopy = {
  ingredientsSection: "Ingredients",
  instructionsSection: "Instructions",
  addToDietCta: "Add to diet",
} as const;

export const logWeightCopy = {
  screenTitle: "Log weight",
  question: "What's your weight today?",
  hint: "Use your usual morning weight.",
  placeholder: "e.g. 160",
  unitLb: "lb",
  save: "Save",
} as const;

export const authCopy = {
  underageBlockedTitle: "Kudoo is designed for adults",
  underageBlockedBody:
    "Kudoo’s weight-loss program is intended for people aged 18 and older. Because you indicated that you’re under 18, you can’t create a Kudoo account.",
} as const;
