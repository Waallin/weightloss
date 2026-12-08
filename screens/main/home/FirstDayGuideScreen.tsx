import React, { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { StackNavigationProp } from "@react-navigation/stack";
import * as haptics from "expo-haptics";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { textStyles } from "../../../constants/texts";
import {
  ONBOARDING_PADDING,
  OnboardingHero,
  OnboardingButton,
  OnboardingFooter,
} from "../../auth/onboarding/onboardingUI";
import { RootStackParamList } from "../../navigation/types";
import { calculatePoints } from "../../../services/dietPoints";
import useTodayProgressStore from "../../../stores/useTodayProgressStore";
import useUserStore from "../../../stores/useUserStore";
import { trackMixpanelEvent } from "../../../services/mixpanel";
import { trackOnboardingStep } from "../../../services/onboardingTracking";
import { analyticsEvents } from "../../../constants/analytics";

const currentYear = new Date().getFullYear();

export { FIRST_DAY_GUIDE_STEP_KEY } from "../../../services/finishFirstDayGuide";

/**
 * Onboarding 1.4, "Try it for real": första måltiden skannas mot användarens egen budget.
 * Efter loggningen: FirstDayDashboard → OnboardingSteps (Apple Health) → TrialReminder → betalväggen.
 */
const FirstDayGuideScreen = () => {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, "FirstDayGuide">>();
  const { todayProgress } = useTodayProgressStore();
  const { user } = useUserStore();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (route.params?.mealLogged) {
      // Måltiden är loggad: visa den mot dagens budget innan stegen och betalväggen
      navigation.replace("FirstDayDashboard");
      return;
    }
    setReady(true);
  }, [route.params?.mealLogged]);

  useEffect(() => {
    if (!ready) return;
    trackMixpanelEvent(analyticsEvents.firstDayGuideViewed);
    trackOnboardingStep("first_meal");
  }, [ready]);

  const fallbackPoints = calculatePoints(
    user?.currentWeight ?? user?.startWeight ?? 0,
    user?.height ?? 0,
    currentYear - (user?.birthYear ?? currentYear),
    user?.gender ?? "Male",
    0,
  ).total;
  const points = todayProgress?.points?.total || fallbackPoints;

  const handleScan = () => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    navigation.navigate("ScanFoodScreen", { fromFirstDayGuide: true });
  };

  // Hoppa över måltiden: direkt till Apple Health-steget, sedan TrialReminder och betalväggen
  const handleSkip = () => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    trackMixpanelEvent(analyticsEvents.firstDayGuideSkipped);
    navigation.navigate("OnboardingSteps");
  };

  const handleSample = () => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    navigation.navigate("ScanFoodScreen", { fromFirstDayGuide: true, autoSample: true });
  };

  if (!ready) {
    return <SafeAreaView style={{ flex: 1, backgroundColor: colors.ui.background }} edges={["top", "bottom"]} />;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.ui.background }} edges={["top", "bottom"]}>
      <View style={{ flex: 1, paddingHorizontal: ONBOARDING_PADDING }}>
        <View style={{ alignItems: "flex-end" }}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={handleSkip}
            accessibilityRole="button"
            hitSlop={8}
            style={{ height: 44, justifyContent: "center", paddingHorizontal: spacing.xs }}
          >
            <Text style={{ ...textStyles.onboardingBody, color: colors.goals.muted }}>Skip</Text>
          </TouchableOpacity>
        </View>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <OnboardingHero source={require("../../../assets/mascot/camera.png")} />
          <Text style={{ ...textStyles.onboardingTitle, textAlign: "center", marginTop: spacing.lg }}>
            Try it on your first meal
          </Text>
          <Text style={{ ...textStyles.onboardingBody, textAlign: "center", marginTop: spacing.sm }}>
            {`You have ${points} points today. Snap what you’re eating, or pick a sample, and see what it costs.`}
          </Text>
        </View>

        <OnboardingFooter link={{ title: "No food nearby? Use a sample photo", onPress: handleSample }}>
          <OnboardingButton title="Scan a meal" icon="camera-outline" onPress={handleScan} />
        </OnboardingFooter>
      </View>
    </SafeAreaView>
  );
};

export default FirstDayGuideScreen;
