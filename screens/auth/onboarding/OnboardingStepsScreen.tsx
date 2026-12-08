import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { StackNavigationProp } from "@react-navigation/stack";
import * as haptics from "expo-haptics";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { textStyles } from "../../../constants/texts";
import { ONBOARDING_PADDING, OnboardingButton, OnboardingFooter, OnboardingHero } from "./onboardingUI";
import { analyticsEvents } from "../../../constants/analytics";
import { useHealthKitPermissions, useTodaySteps } from "../../../services/healthkit";
import { trackMixpanelEvent } from "../../../services/mixpanel";
import { trackOnboardingStep } from "../../../services/onboardingTracking";
import useHealthConnected from "../../../hooks/useHealthConnected";
import useUserStore from "../../../stores/useUserStore";
import { formatNumber, personalStepGoal } from "../../../utils/goals";
import type { RootStackParamList } from "../../navigation/types";

/** "Your steps earn you extra points": Apple Health-frågan i sitt sammanhang, och den kan hoppas över. */
const OnboardingStepsScreen = () => {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const { user } = useUserStore();
  const todaySteps = useTodaySteps();
  const { markRequested } = useHealthConnected(todaySteps);
  const { requestPermission } = useHealthKitPermissions();
  const [connecting, setConnecting] = useState(false);
  const stepGoal = personalStepGoal(user);

  useEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
    trackOnboardingStep("steps_points");
  }, []);

  const goOn = () => navigation.navigate("TrialReminder");

  const handleConnect = async () => {
    if (connecting) return;
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    setConnecting(true);
    trackMixpanelEvent(analyticsEvents.healthPermissionPrompted, { source: "onboarding" });
    try {
      await requestPermission();
    } catch (error) {
      console.log("Error requesting HealthKit permission:", error);
    } finally {
      setConnecting(false);
    }
    await markRequested();
    goOn();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.ui.background }} edges={["top", "bottom"]}>
      <View style={{ flex: 1, paddingHorizontal: ONBOARDING_PADDING }}>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <OnboardingHero source={require("../../../assets/mascot/easier.png")} />
          <Text style={{ ...textStyles.onboardingTitle, textAlign: "center", marginTop: spacing.lg }}>
            Your steps earn you extra points
          </Text>
          <Text style={{ ...textStyles.onboardingBody, textAlign: "center", marginTop: spacing.sm }}>
            {`Your goal is ${formatNumber(stepGoal)} steps a day. Connect Apple Health and every walk adds points to your day, with nothing to log.`}
          </Text>
        </View>

        <OnboardingFooter link={{ title: "Not now", onPress: goOn }}>
          <OnboardingButton title="Connect Apple Health" icon="footsteps-outline" onPress={handleConnect} loading={connecting} />
        </OnboardingFooter>
      </View>
    </SafeAreaView>
  );
};

export default OnboardingStepsScreen;
