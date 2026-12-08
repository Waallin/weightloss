import { Dimensions } from "react-native";
import React, { useEffect, useState } from "react";
import { Image, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { StackNavigationProp } from "@react-navigation/stack";
import * as haptics from "expo-haptics";
import { Ionicons } from "@expo/vector-icons";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { typography } from "../../../constants/texts";
import { RootStackParamList } from "../../navigation/types";
import { calculatePoints } from "../../../services/dietPoints";
import useTodayProgressStore from "../../../stores/useTodayProgressStore";
import useUserStore from "../../../stores/useUserStore";
import { trackMixpanelEvent } from "../../../services/mixpanel";
import { trackOnboardingStep } from "../../../services/onboardingTracking";
import { analyticsEvents } from "../../../constants/analytics";

const MASCOT_SIZE = Math.min(Dimensions.get("window").width * 0.95, 380);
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

  // Ingen "Skip": den som inte har mat framme väljer ett exempelfoto
  const handleSample = () => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    navigation.navigate("ScanFoodScreen", { fromFirstDayGuide: true, autoSample: true });
  };

  if (!ready) {
    return <SafeAreaView style={{ flex: 1, backgroundColor: colors.ui.background }} edges={["top", "bottom"]} />;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.ui.background }} edges={["top", "bottom"]}>
      <View style={{ flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
        <View style={{ flex: 1, justifyContent: "center" }}>
          <View style={{ alignItems: "center" }}>
            <Image
              source={require("../../../assets/mascot/camera.png")}
              resizeMode="contain"
              style={{ width: MASCOT_SIZE, height: MASCOT_SIZE }}
            />
          </View>
          <View style={{ alignItems: "center", marginTop: spacing.sm }}>
            <Text
              style={{
                ...typography.screenTitle,
                fontSize: 30,
                lineHeight: 36,
                color: colors.text.primary,
                textAlign: "center",
              }}
            >
              Try it on your first meal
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
              {`You have ${points} points today. Snap what you’re eating, or pick a sample, and see what it costs.`}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleScan}
          style={{
            height: 58,
            borderRadius: 14,
            backgroundColor: colors.ui.primary,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
          }}
        >
          <Ionicons name="camera-outline" size={22} color={colors.ui.white} />
          <Text style={{ ...typography.button, fontSize: 18, color: colors.ui.white }}>Scan a meal</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handleSample}
          style={{
            marginTop: spacing.sm,
            height: 54,
            borderRadius: 14,
            backgroundColor: colors.ui.componentBackground,
            borderWidth: 1,
            borderColor: colors.ui.cardBorder,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
          }}
        >
          <Ionicons name="images-outline" size={20} color={colors.ui.primary} />
          <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>No food nearby? Pick a sample photo</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default FirstDayGuideScreen;
