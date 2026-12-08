import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import * as haptics from "expo-haptics";
import { MotiView } from "moti";
import { ReduceMotion } from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import Purchases, { type PurchasesOffering } from "react-native-purchases";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { textStyles, typography } from "../../../constants/texts";
import { ONBOARDING_PADDING, OnboardingButton, OnboardingFooter, onboardingCard } from "./onboardingUI";
import { getNotificationToken } from "../../../services/notifications";
import { updateDocument } from "../../../services/firebase";
import { finishFirstDayGuide } from "../../../services/finishFirstDayGuide";
import { trackOnboardingStep } from "../../../services/onboardingTracking";
import useUserStore from "../../../stores/useUserStore";

/** Längsta gratisperioden i offeringen, i dagar. 0 = ingen provperiod (t.ex. "weekly_only" i experimentet). */
export function trialDaysInOffering(offering: PurchasesOffering | null | undefined): number {
  let best = 0;
  for (const pkg of offering?.availablePackages ?? []) {
    const intro = pkg.product.introPrice;
    if (!intro || intro.price !== 0) continue;
    const units = intro.periodNumberOfUnits * (intro.cycles || 1);
    const days =
      intro.periodUnit === "DAY"
        ? units
        : intro.periodUnit === "WEEK"
          ? units * 7
          : intro.periodUnit === "MONTH"
            ? units * 30
            : intro.periodUnit === "YEAR"
              ? units * 365
              : 0;
    best = Math.max(best, days);
  }
  return best;
}

/**
 * Sista skärmen före betalväggen. Enda stället notisfrågan ställs.
 * Har offeringen en provperiod lovar vi en påminnelse innan den tar slut (schemaläggs vid köpet,
 * se scheduleTrialEndingReminder). Utan provperiod (experimentets variant B) lovas bara dagliga påminnelser.
 */
const TrialReminderScreen = () => {
  const navigation = useNavigation<any>();
  const [trialDays, setTrialDays] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const leaving = useRef(false);

  useEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
    let cancelled = false;
    (async () => {
      let days = 0;
      try {
        const offerings = await Purchases.getOfferings();
        days = trialDaysInOffering(offerings.current);
      } catch (error) {
        console.log("Could not read offering for reminder screen:", error);
      }
      if (cancelled) return;
      setTrialDays(days);
      trackOnboardingStep("reminder", { has_trial: days > 0, trial_days: days });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const goToPaywall = () => {
    if (leaving.current) return;
    leaving.current = true;
    void finishFirstDayGuide(navigation, "after_first_scan");
  };

  const handleRemind = async () => {
    if (busy) return;
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    setBusy(true);
    try {
      const notificationToken = await getNotificationToken();
      const store = useUserStore.getState();
      if (store.user?.email) {
        store.setUser({ ...store.user, notificationToken });
        updateDocument("users", store.user.email, { notificationToken }).catch((error) =>
          console.log("Could not save notification token:", error),
        );
      }
    } catch {
      // Nekad eller otillgänglig: betalväggen ändå
    } finally {
      setBusy(false);
      goToPaywall();
    }
  };

  if (trialDays === null) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.ui.background, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={colors.ui.primary} />
      </SafeAreaView>
    );
  }

  const hasTrial = trialDays > 0;
  const reminderDay = Math.max(1, trialDays - 2);
  const timeline = hasTrial
    ? [
        { icon: "lock-open" as const, title: "Today", body: "Full access to your plan." },
        { icon: "notifications" as const, title: `Day ${reminderDay}`, body: "We’ll send you a reminder." },
        { icon: "star" as const, title: `Day ${trialDays}`, body: "Your free trial ends. Cancel anytime before." },
      ]
    : [
        { icon: "restaurant" as const, title: "Meals", body: "A nudge at lunch to snap your meal." },
        { icon: "footsteps" as const, title: "Steps", body: "An afternoon reminder to take a walk." },
      ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.ui.background }} edges={["top", "bottom"]}>
      <View style={{ flex: 1, paddingHorizontal: ONBOARDING_PADDING }}>
        <View style={{ flex: 1, justifyContent: "center", gap: spacing.lg }}>
          <View
            style={{
              alignSelf: "center",
              width: 88,
              height: 88,
              borderRadius: 44,
              backgroundColor: colors.goals.eatSoft,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="notifications" size={44} color={colors.goals.eat} />
          </View>
          <Text style={{ ...textStyles.onboardingTitle, textAlign: "center" }}>
            {hasTrial ? "We’ll remind you before your free trial ends" : "Want a nudge to stay on track?"}
          </Text>
          <View style={{ ...onboardingCard, padding: spacing.lg, gap: spacing.md }}>
            {timeline.map((item, index) => {
              // Med provperiod markeras "Today" i tidslinjen; utan provperiod är raderna likvärdiga
              const highlighted = hasTrial && index === 0;
              return (
              <MotiView
                key={item.title}
                from={{ opacity: 0, translateX: -10 }}
                animate={{ opacity: 1, translateX: 0 }}
                transition={{ type: "timing", duration: 380, delay: 120 * index, reduceMotion: ReduceMotion.Never }}
                style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: highlighted ? colors.goals.eat : hasTrial ? colors.ui.white : colors.goals.eatSoft,
                    borderWidth: hasTrial ? 1 : 0,
                    borderColor: highlighted ? colors.goals.eat : colors.ui.cardBorder,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name={item.icon} size={20} color={highlighted ? colors.ui.white : colors.goals.eat} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>{item.title}</Text>
                  <Text style={{ ...typography.bodyMedium, color: colors.goals.muted }}>{item.body}</Text>
                </View>
              </MotiView>
              );
            })}
          </View>
        </View>
        <OnboardingFooter link={{ title: "Not now", onPress: goToPaywall }}>
          <OnboardingButton
            title={hasTrial ? "Remind me" : "Turn on reminders"}
            icon="notifications-outline"
            onPress={handleRemind}
            loading={busy}
          />
        </OnboardingFooter>
      </View>
    </SafeAreaView>
  );
};

export default TrialReminderScreen;
