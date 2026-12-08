import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import * as haptics from "expo-haptics";
import { MotiView } from "moti";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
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
 * Har offeringen en provperiod lovar vi en avstämning innan den tar slut (schemaläggs vid köpet,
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
        { icon: "lock-open" as const, title: "Today", body: "Full access to your plan.", tag: "Free" },
        { icon: "notifications" as const, title: `Day ${reminderDay}`, body: "We’ll check in on how it’s going." },
        { icon: "star" as const, title: `Day ${trialDays}`, body: "Your free trial ends. Cancel anytime before." },
      ]
    : [
        { icon: "restaurant" as const, title: "Meals", body: "A nudge at lunch to snap your meal." },
        { icon: "footsteps" as const, title: "Steps", body: "An afternoon reminder to take a walk." },
      ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.ui.background }} edges={["top", "bottom"]}>
      <View style={{ flex: 1, paddingHorizontal: ONBOARDING_PADDING }}>
        <View style={{ flex: 1, justifyContent: "center" }}>
          <ReminderBell />
          <MotiView
            from={{ opacity: 0, translateY: 8 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: "timing", duration: 420, delay: 150, reduceMotion: ReduceMotion.Never }}
          >
            <Text style={{ ...textStyles.onboardingTitle, textAlign: "center", marginTop: spacing.lg }}>
              {hasTrial ? "We’ll check in with you" : "Want a nudge to stay on track?"}
            </Text>
            <Text style={{ ...textStyles.onboardingBody, textAlign: "center", marginTop: spacing.sm }}>
              {hasTrial ? "No surprises. Your plan and your trial dates, right here." : "Two short nudges a day, nothing more."}
            </Text>
          </MotiView>
          <MotiView
            from={{ opacity: 0, translateY: 14 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: "timing", duration: 480, delay: 300, reduceMotion: ReduceMotion.Never }}
            style={{ marginTop: spacing.xl }}
          >
            <ReminderTimeline items={timeline} highlightFirst={hasTrial} />
          </MotiView>
        </View>
        <OnboardingFooter link={{ title: "Not now", onPress: goToPaywall }}>
          <OnboardingButton
            title={hasTrial ? "Turn on check-ins" : "Turn on reminders"}
            icon="notifications-outline"
            onPress={handleRemind}
            loading={busy}
          />
        </OnboardingFooter>
      </View>
    </SafeAreaView>
  );
};

type TimelineItem = { icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; body: string; tag?: string };

const BELL_SIZE = 96;
const NODE = 44;
const ROW_GAP = 22;
const TIMELINE_START = 650;
const STEP_MS = 420;

/** Klockan: grön gradient, pulserande ringar bakom och en liten ringning med jämna mellanrum */
const ReminderBell = () => (
  <View style={{ alignSelf: "center", width: BELL_SIZE * 1.9, height: BELL_SIZE * 1.9, alignItems: "center", justifyContent: "center" }}>
    {[0, 1].map((i) => (
      <MotiView
        key={i}
        from={{ scale: 0.9, opacity: 0.45 }}
        animate={{ scale: 1.75, opacity: 0 }}
        transition={{ type: "timing", duration: 2400, delay: 900 * i, loop: true, repeatReverse: false, reduceMotion: ReduceMotion.Never }}
        style={{
          position: "absolute",
          width: BELL_SIZE,
          height: BELL_SIZE,
          borderRadius: BELL_SIZE / 2,
          borderWidth: 2,
          borderColor: colors.goals.eat,
        }}
      />
    ))}
    <MotiView
      from={{ scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", damping: 12, stiffness: 160, reduceMotion: ReduceMotion.Never }}
      style={{
        width: BELL_SIZE,
        height: BELL_SIZE,
        borderRadius: BELL_SIZE / 2,
        shadowColor: colors.goals.eat,
        shadowOpacity: 0.45,
        shadowRadius: 18,
        shadowOffset: { width: 0, height: 8 },
      }}
    >
      <LinearGradient
        colors={["#3DDC9C", colors.goals.eat, "#0B8F5E"]}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={{ flex: 1, borderRadius: BELL_SIZE / 2, alignItems: "center", justifyContent: "center" }}
      >
        <MotiView
          from={{ rotate: "0deg" }}
          animate={{
            rotate: [
              { value: "0deg", type: "timing", duration: 1, delay: 1400 },
              { value: "-16deg", type: "timing", duration: 90 },
              { value: "14deg", type: "timing", duration: 120 },
              { value: "-10deg", type: "timing", duration: 110 },
              { value: "6deg", type: "timing", duration: 100 },
              { value: "0deg", type: "timing", duration: 90 },
            ],
          }}
          transition={{ loop: true, repeatReverse: false, reduceMotion: ReduceMotion.Never }}
          style={{ transformOrigin: "top" } as any}
        >
          <Ionicons name="notifications" size={46} color={colors.ui.white} />
        </MotiView>
      </LinearGradient>
    </MotiView>
  </View>
);

/** Tidslinjen: en skena som fylls uppifrån, och varje punkt tänds när fyllningen når den */
const ReminderTimeline = ({ items, highlightFirst }: { items: TimelineItem[]; highlightFirst: boolean }) => {
  const [railHeight, setRailHeight] = useState(0);
  const fill = useSharedValue(0);
  const steps = Math.max(1, items.length - 1);

  useEffect(() => {
    if (!railHeight) return;
    fill.value = withDelay(
      TIMELINE_START + 200,
      withTiming(1, { duration: STEP_MS * steps, easing: Easing.inOut(Easing.cubic), reduceMotion: ReduceMotion.Never }),
    );
    const timers = items.map((_, i) =>
      setTimeout(() => haptics.selectionAsync(), TIMELINE_START + STEP_MS * i + (i === 0 ? 0 : 200)),
    );
    return () => timers.forEach(clearTimeout);
  }, [railHeight]);

  const fillStyle = useAnimatedStyle(() => ({ height: fill.value * railHeight }));

  return (
    <View
      style={{ ...onboardingCard, padding: spacing.lg, gap: ROW_GAP }}
      onLayout={(e) => {
        // Skenan går från första till sista punktens mitt
        const inner = e.nativeEvent.layout.height - spacing.lg * 2;
        const rowHeight = (inner - ROW_GAP * (items.length - 1)) / items.length;
        setRailHeight(inner - rowHeight);
      }}
    >
      {railHeight > 0 && (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: spacing.lg + NODE / 2 - 1.5,
            top: spacing.lg + NODE / 2,
            width: 3,
            height: railHeight,
            borderRadius: 2,
            backgroundColor: colors.ui.cardBorder,
            overflow: "hidden",
          }}
        >
          <Animated.View style={[{ width: 3 }, fillStyle]}>
            <LinearGradient colors={[colors.goals.eat, "#3DDC9C"]} style={{ flex: 1 }} />
          </Animated.View>
        </View>
      )}
      {items.map((item, index) => {
        const lit = TIMELINE_START + STEP_MS * index + (index === 0 ? 0 : 200);
        const strong = highlightFirst ? index === 0 : true;
        return (
          <View key={item.title} style={{ flexDirection: "row", gap: spacing.md, alignItems: "center" }}>
            <View style={{ width: NODE, height: NODE, alignItems: "center", justifyContent: "center" }}>
              <View
                style={{
                  position: "absolute",
                  width: NODE,
                  height: NODE,
                  borderRadius: NODE / 2,
                  backgroundColor: colors.ui.white,
                  borderWidth: 1.5,
                  borderColor: colors.ui.cardBorder,
                }}
              />
              <MotiView
                from={{ scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", damping: 11, stiffness: 200, delay: lit, reduceMotion: ReduceMotion.Never }}
                style={{
                  position: "absolute",
                  width: NODE,
                  height: NODE,
                  borderRadius: NODE / 2,
                  backgroundColor: strong ? colors.goals.eat : colors.goals.eatSoft,
                  borderWidth: strong ? 0 : 1.5,
                  borderColor: "#BFE9D4",
                  shadowColor: colors.goals.eat,
                  shadowOpacity: strong ? 0.35 : 0,
                  shadowRadius: 8,
                  shadowOffset: { width: 0, height: 3 },
                }}
              />
              <Ionicons name={item.icon} size={20} color={strong ? colors.ui.white : colors.goals.eat} />
            </View>
            <MotiView
              from={{ opacity: 0, translateX: -8 }}
              animate={{ opacity: 1, translateX: 0 }}
              transition={{ type: "timing", duration: 360, delay: lit, reduceMotion: ReduceMotion.Never }}
              style={{ flex: 1 }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>{item.title}</Text>
                {item.tag ? (
                  <View style={{ backgroundColor: colors.goals.eatSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
                    <Text style={{ ...typography.bodyMedium, fontSize: 12, lineHeight: 16, color: colors.goals.eatSoftText }}>
                      {item.tag}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={{ ...typography.bodyMedium, color: colors.goals.muted }}>{item.body}</Text>
            </MotiView>
          </View>
        );
      })}
    </View>
  );
};

export default TrialReminderScreen;
