import React, { useEffect, useState } from "react";
import { Dimensions, Image, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { StackNavigationProp } from "@react-navigation/stack";
import * as haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { typography } from "../../../constants/texts";
import { analyticsEvents } from "../../../constants/analytics";
import { useHealthKitPermissions, useTodaySteps } from "../../../services/healthkit";
import { trackMixpanelEvent } from "../../../services/mixpanel";
import { trackOnboardingStep } from "../../../services/onboardingTracking";
import useHealthConnected from "../../../hooks/useHealthConnected";
import useUserStore from "../../../stores/useUserStore";
import { formatNumber, personalStepGoal } from "../../../utils/goals";
import type { RootStackParamList } from "../../navigation/types";

const MASCOT_SIZE = Math.min(Dimensions.get("window").width * 0.9, 360);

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
      <View style={{ flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
        <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
          <Image
            source={require("../../../assets/mascot/easier.png")}
            resizeMode="contain"
            style={{ width: MASCOT_SIZE, height: MASCOT_SIZE }}
          />
          <Text
            style={{
              ...typography.screenTitle,
              fontSize: 30,
              lineHeight: 36,
              color: colors.text.primary,
              textAlign: "center",
              marginTop: spacing.sm,
            }}
          >
            Your steps earn you extra points
          </Text>
          <Text
            style={{
              ...typography.bodyMedium,
              lineHeight: 21,
              color: colors.goals.muted,
              textAlign: "center",
              marginTop: 8,
              paddingHorizontal: spacing.md,
            }}
          >
            {`Your goal is ${formatNumber(stepGoal)} steps a day. Connect Apple Health and every walk adds points to your day, with nothing to log.`}
          </Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleConnect}
          disabled={connecting}
          style={{
            height: 58,
            borderRadius: 14,
            backgroundColor: colors.ui.primary,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            opacity: connecting ? 0.7 : 1,
          }}
        >
          <Ionicons name="footsteps-outline" size={22} color={colors.ui.white} />
          <Text style={{ ...typography.button, fontSize: 18, color: colors.ui.white }}>Connect Apple Health</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={goOn}
          style={{ height: 44, justifyContent: "center", alignItems: "center", marginTop: spacing.xs }}
        >
          <Text style={{ ...typography.cardTitle, color: colors.goals.muted }}>Not now</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default OnboardingStepsScreen;
