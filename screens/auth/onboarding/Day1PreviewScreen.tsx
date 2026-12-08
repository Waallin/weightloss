import React, { useEffect } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { StackNavigationProp } from "@react-navigation/stack";
import { MotiView } from "moti";
import { ReduceMotion } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import * as haptics from "expo-haptics";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { textStyles, typography } from "../../../constants/texts";
import GoalRing from "../../../components/GoalRing";
import { calculatePoints } from "../../../services/dietPoints";
import { trackOnboardingStep } from "../../../services/onboardingTracking";
import { useTodaySteps } from "../../../services/healthkit";
import useUserStore from "../../../stores/useUserStore";
import useTodayDietStore from "../../../stores/useTodayDietStore";
import { formatNumber, personalStepGoal, ptsWord } from "../../../utils/goals";
import { ONBOARDING_PADDING, OnboardingButton, OnboardingFooter, onboardingCard } from "./onboardingUI";
import type { RootStackParamList } from "../../navigation/types";

const currentYear = new Date().getFullYear();

/**
 * "Here's your day 1": en stillbild av startskärmen med användarens egen budget, den skannade måltiden
 * och stegmålet. Går inte att trycka i. Visas efter Apple Health-frågan, före påminnelsen.
 */
const Day1PreviewScreen = () => {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const { user } = useUserStore();
  const { todayDiet } = useTodayDietStore();
  const todaySteps = Math.max(0, Math.round(useTodaySteps()));

  const meal = Array.isArray(todayDiet) && todayDiet.length > 0 ? todayDiet[todayDiet.length - 1] : null;
  const mealPoints = Number(meal?.points ?? 0);
  const stepGoal = personalStepGoal(user);
  // Samma budget som startskärmen: dagens steg ger extrapoäng
  const points = calculatePoints(
    user?.currentWeight ?? user?.startWeight ?? 0,
    user?.height ?? 0,
    currentYear - (user?.birthYear ?? currentYear),
    user?.gender ?? "Male",
    todaySteps,
  );
  const budget = points.total;
  const stepBonus = points.stepBonus;
  const left = Math.max(0, budget - mealPoints);

  useEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
    trackOnboardingStep("day1_preview", { budget, meal_points: mealPoints, step_goal: stepGoal, steps: todaySteps });
  }, []);

  const goOn = () => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    navigation.navigate("TrialReminder");
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.ui.background }} edges={["top", "bottom"]}>
      <View style={{ flex: 1, paddingHorizontal: ONBOARDING_PADDING }}>
        <View style={{ height: 44 + spacing.lg }} />
        <Text style={textStyles.onboardingTitle}>Here’s your day 1</Text>
        <Text style={{ ...textStyles.onboardingBody, marginTop: spacing.sm }}>
          This is what you’ll see when you open Kudoo. Two goals a day: eat within your points and get your steps in.
        </Text>

        {/* Stillbild av startskärmen, inte tryckbar */}
        <View pointerEvents="none" style={{ marginTop: spacing.lg, gap: spacing.md }} accessible accessibilityLabel="Preview of your home screen">
          <MotiView
            from={{ opacity: 0, translateY: 14 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: "timing", duration: 450, delay: 100, reduceMotion: ReduceMotion.Never }}
            style={{ ...onboardingCard, paddingTop: 18 }}
          >
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", paddingHorizontal: spacing.xs }}>
              <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>Your two goals</Text>
              <Text style={{ ...typography.bodySemiBold, color: colors.goals.muted }}>Today</Text>
            </View>
            <View style={{ flexDirection: "row", marginTop: 14, gap: spacing.sm }}>
              <View style={{ flex: 1, alignItems: "center" }}>
                <GoalRing fill={(Math.min(mealPoints / Math.max(budget, 1), 1)) * 100} color={colors.goals.eatRing}>
                  <Text style={{ ...typography.displayNumeric, fontSize: 30, lineHeight: 34, color: colors.text.primary }}>
                    {left}
                  </Text>
                  <Text style={{ ...typography.small, color: colors.goals.muted }}>left of {budget}</Text>
                </GoalRing>
                <View style={{ marginTop: 10, flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.goals.eatRing }} />
                  <Text style={{ ...typography.cardTitle, fontSize: 15, color: colors.text.primary }}>Eat smart</Text>
                </View>
              </View>
              <View style={{ flex: 1, alignItems: "center" }}>
                <GoalRing
                  fill={Math.min(todaySteps / Math.max(stepGoal, 1), 1) * 100}
                  color={colors.goals.moveRing}
                  trackColor={colors.goals.moveTrack}
                  width={12}
                >
                  <Text style={{ ...typography.displayNumeric, fontSize: 26, lineHeight: 32, color: colors.text.primary }}>
                    {formatNumber(todaySteps)}
                  </Text>
                  <Text style={{ ...typography.small, color: colors.goals.muted }}>of {formatNumber(stepGoal)} steps</Text>
                </GoalRing>
                <View style={{ marginTop: 10, flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.goals.moveRing }} />
                  <Text style={{ ...typography.cardTitle, fontSize: 15, color: colors.text.primary }}>Move daily</Text>
                </View>
              </View>
            </View>
          </MotiView>

          {meal ? (
            <MotiView
              from={{ opacity: 0, translateY: 14 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{ type: "timing", duration: 450, delay: 250, reduceMotion: ReduceMotion.Never }}
              style={{ ...onboardingCard, flexDirection: "row", alignItems: "center", gap: 14 }}
            >
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 16,
                  backgroundColor: colors.goals.eatSoft,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="restaurant" size={22} color={colors.goals.eatRing} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ ...typography.bodyMedium, color: colors.goals.muted }}>Your first meal</Text>
                <Text numberOfLines={1} style={{ ...typography.cardTitle, color: colors.text.primary, marginTop: 2 }}>
                  {meal.title}
                </Text>
              </View>
              <Text style={{ ...typography.cardTitle, color: colors.goals.eatSoftText }}>
                {mealPoints} {ptsWord(mealPoints)}
              </Text>
            </MotiView>
          ) : null}

          {todaySteps > 0 ? (
            <MotiView
              from={{ opacity: 0, translateY: 14 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{ type: "timing", duration: 450, delay: 380, reduceMotion: ReduceMotion.Never }}
              style={{ ...onboardingCard, flexDirection: "row", alignItems: "center", gap: 14 }}
            >
              <View
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 16,
                  backgroundColor: colors.goals.moveSoft,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="footsteps" size={22} color={colors.goals.moveRing} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ ...typography.bodyMedium, color: colors.goals.muted }}>Your steps today</Text>
                <Text numberOfLines={1} style={{ ...typography.cardTitle, color: colors.text.primary, marginTop: 2 }}>
                  {formatNumber(todaySteps)} steps
                </Text>
              </View>
              {stepBonus > 0 ? (
                <Text style={{ ...typography.cardTitle, color: colors.goals.move }}>
                  +{stepBonus} {ptsWord(stepBonus)}
                </Text>
              ) : null}
            </MotiView>
          ) : null}
        </View>

        <View style={{ flex: 1 }} />
        <OnboardingFooter>
          <OnboardingButton title="Continue" icon="arrow-forward" iconAfter onPress={goOn} />
        </OnboardingFooter>
      </View>
    </SafeAreaView>
  );
};

export default Day1PreviewScreen;
