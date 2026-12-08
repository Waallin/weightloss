import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Dimensions, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import type { StackNavigationProp } from "@react-navigation/stack";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MotiView } from "moti";
import { ReduceMotion } from "react-native-reanimated";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import * as haptics from "expo-haptics";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { textStyles, typography } from "../../../constants/texts";
import { analyticsEvents } from "../../../constants/analytics";
import { ACQUISITION_SOURCES, type AcquisitionSource } from "../../../constants/acquisition";
import WheelPicker from "../../../components/WheelPicker";
import UnitToggle from "../../../components/UnitToggle";
import ProfileStepSection from "../components/ProfileStepSection";
import OptionCard from "../components/OptionCard";
import ScanDemo from "../components/ScanDemo";
import UnderageBlockedScreen, { UNDERAGE_BLOCKED_KEY } from "../UnderageBlockedScreen";
import GoalGraph from "./GoalGraph";
import GoalJourney, { CountUp, JOURNEY_DONE_AT, type JourneyMilestone } from "./GoalJourney";
import PlanChecklist from "./PlanChecklist";
import HoldToCommit from "./HoldToCommit";
import PointsDemo from "./PointsDemo";
import { ONBOARDING_HERO_SIZE, ONBOARDING_PADDING, OnboardingButton, OnboardingFooter, onboardingCard } from "./onboardingUI";
import useUnitsStore from "../../../stores/useUnitsStore";
import { setMixpanelPeopleProperties, trackMixpanelEvent } from "../../../services/mixpanel";
import { goalFromWeights } from "../../../services/tracking";
import { calculatePoints } from "../../../services/dietPoints";
import { createAnonymousAccount } from "../../../services/createAccount";
import { trackOnboardingStep, type OnboardingStep } from "../../../services/onboardingTracking";
import { askForStoreReviewInOnboarding } from "../../../services/storeReview";
import { formatNumber } from "../../../utils/goals";
import {
  cmToFeetInches,
  feetInchesToCm,
  HEIGHT_MAX_CM,
  HEIGHT_MIN_CM,
  kgToLb,
  lbToKg,
} from "../../../utils/units";
import {
  MAIN_GOALS,
  MOTIVATIONS,
  OBSTACLES,
  TRIED_BEFORE,
  confidenceFeedback,
  STEP_BANDS,
  TARGET_EVENTS,
  birthYearForAgeGroup,
  estimateGoalDate,
  formatShortDate,
  isHealthyGoal,
  minHealthyWeightKg,
  projectedWeightAt,
  STEADY_KG_PER_WEEK,
  stepGoalForBand,
  targetEventDate,
  upcomingMonths,
  type MainGoalId,
  type MotivationId,
  type ObstacleId,
  type TriedBeforeId,
  type StepBandId,
  type TargetEventId,
} from "../../../utils/onboardingPlan";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const DEMO_SIZE = ONBOARDING_HERO_SIZE;
const GRAPH_WIDTH = SCREEN_WIDTH - ONBOARDING_PADDING * 2 - spacing.md * 2;
const currentYear = new Date().getFullYear();

/** Skärmarna i den här vyn, i ordning. Resten (måltid, steg, påminnelse) ligger i MainStack. */
const STEPS = [
  "welcome",
  "age",
  "motivation",
  "gender",
  "main_goal",
  "height",
  "weight",
  "goal_weight",
  "goal_confirm",
  "target_date",
  "tried_before",
  "stop_reason",
  "obstacle_mirror",
  "points_explainer",
  "current_steps",
  "acquisition",
  "confidence",
  "commitment",
  "building_plan",
  "plan_ready",
] as const satisfies readonly OnboardingStep[];
type Step = (typeof STEPS)[number];
const QUESTION_COUNT = STEPS.indexOf("commitment"); // stegen med progressbar

// Exempel i poängförklaringen: en promenad på 5 000 steg (samma formel som appen: 0,04 kcal/steg, 100 kcal/poäng)
const DEMO_STEPS = 5000;

const AGE_GROUPS = [
  { id: "18-29", label: "18–29" },
  { id: "30-44", label: "30–44" },
  { id: "45-59", label: "45–59" },
  { id: "60+", label: "60+" },
  { id: "under-18", label: "Under 18" },
] as const;
type AgeGroupId = (typeof AGE_GROUPS)[number]["id"];

const GENDERS = [
  { id: "Female", label: "Female" },
  { id: "Male", label: "Male" },
  { id: "Other", label: "Prefer not to say" },
] as const;
type GenderId = (typeof GENDERS)[number]["id"];

const WEIGHT_KG = Array.from({ length: 200 - 40 + 1 }, (_, i) => 40 + i);
const WEIGHT_LB = Array.from({ length: kgToLb(200) - kgToLb(40) + 1 }, (_, i) => kgToLb(40) + i);
const HEIGHT_CM = Array.from({ length: HEIGHT_MAX_CM - HEIGHT_MIN_CM + 1 }, (_, i) => HEIGHT_MIN_CM + i);
const FEET = [4, 5, 6, 7];
const INCHES = Array.from({ length: 12 }, (_, i) => i);

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(v)));

const OnboardingFlowScreen: React.FC = () => {
  const navigation = useNavigation<StackNavigationProp<any>>();
  const { heightUnit, weightUnit, setHeightUnit, setWeightUnit } = useUnitsStore();

  const [step, setStep] = useState<Step>("welcome");
  const [blocked, setBlocked] = useState(false);
  const [ageGroup, setAgeGroup] = useState<AgeGroupId | null>(null);
  const [motivation, setMotivation] = useState<MotivationId | null>(null);
  const [gender, setGender] = useState<GenderId | null>(null);
  const [mainGoal, setMainGoal] = useState<MainGoalId | null>(null);
  const [height, setHeight] = useState(170);
  const [startWeight, setStartWeight] = useState(85);
  const [goalWeight, setGoalWeight] = useState(80);
  const [goalTouched, setGoalTouched] = useState(false);
  const [targetEvent, setTargetEvent] = useState<TargetEventId | null>(null);
  const [eventMonth, setEventMonth] = useState<number>(3);
  const [triedBefore, setTriedBefore] = useState<TriedBeforeId[]>([]);
  const [obstacles, setObstacles] = useState<ObstacleId[]>([]);
  const [stepsBand, setStepsBand] = useState<StepBandId | null>(null);
  const [acquisition, setAcquisition] = useState<AcquisitionSource | null>(null);
  const [confidence, setConfidence] = useState<number | null>(null);
  const [accountState, setAccountState] = useState<"idle" | "creating" | "done" | "failed">("idle");
  const [checklistDone, setChecklistDone] = useState(false);
  const advancingRef = useRef(false);

  const stepIndex = STEPS.indexOf(step);
  const isLb = weightUnit === "lb";
  const minHealthy = minHealthyWeightKg(height);
  const goalBlocked = goalWeight < startWeight && !isHealthyGoal(goalWeight, height);
  const lossKg = Math.max(0, startWeight - goalWeight);
  const stepGoal = stepGoalForBand(stepsBand);
  const birthYear = birthYearForAgeGroup(ageGroup ?? "");
  const dailyPoints = calculatePoints(startWeight, height, currentYear - birthYear, gender ?? "Other", 0).total;
  const demoStepPoints = Math.max(1, Math.round((DEMO_STEPS * 0.04) / 100));
  const demoMealPoints = Math.max(2, Math.round(dailyPoints * 0.3));
  // "Nothing yet" ensamt: inga skäl att fråga om, hoppa förbi "What made you stop?" och spegeln
  const noPastAttempts = triedBefore.length > 0 && triedBefore.every((t) => t === "nothing");
  const reportedObstacles = noPastAttempts ? [] : obstacles;
  const goalDate = useMemo(() => estimateGoalDate(startWeight, goalWeight), [startWeight, goalWeight]);
  const eventDate = useMemo(
    () => targetEventDate(targetEvent, eventMonth),
    [targetEvent, eventMonth],
  );
  const months = useMemo(() => upcomingMonths(), []);

  const fmtWeight = (kg: number) => (isLb ? `${kgToLb(kg)} lb` : `${Math.round(kg)} kg`);
  const fmtLoss = (kg: number) => (isLb ? `${kgToLb(kg)} lb` : `${Math.round(kg * 10) / 10} kg`);
  const paceText = isLb ? "about 2 lb a week" : "about 1 kg a week";

  // Målvikten följer dagens vikt (5 kg mindre, aldrig under ett hälsosamt BMI) tills användaren väljer själv
  useEffect(() => {
    if (goalTouched) return;
    const suggested = Math.max(minHealthy, startWeight - 5);
    setGoalWeight(Math.min(startWeight, suggested));
  }, [startWeight, minHealthy, goalTouched]);

  useEffect(() => {
    trackMixpanelEvent(analyticsEvents.onboardingViewed);
  }, []);

  useEffect(() => {
    if (blocked) return;
    trackOnboardingStep(step);
    if (step === "plan_ready") trackMixpanelEvent(analyticsEvents.planReadyViewed, { version: "1.4" });
  }, [step, blocked]);

  // App Store-recension när planen är klar, en gång per onboarding (som förut på betalväggen)
  const reviewAskedRef = useRef(false);
  useEffect(() => {
    if (step !== "plan_ready" || blocked || reviewAskedRef.current) return;
    reviewAskedRef.current = true;
    void askForStoreReviewInOnboarding();
  }, [step, blocked]);

  const goTo = (next: Step) => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    setStep(next);
  };
  const next = () => {
    if (step === "tried_before" && noPastAttempts) return goTo("points_explainer");
    goTo(STEPS[Math.min(stepIndex + 1, STEPS.length - 1)]);
  };

  const canGoBack = stepIndex > 0 && step !== "building_plan" && step !== "plan_ready";
  const back = useCallback(() => {
    if (!canGoBack) return true;
    setStep(step === "points_explainer" && noPastAttempts ? "tried_before" : STEPS[stepIndex - 1]);
    return true;
  }, [canGoBack, stepIndex, step, noPastAttempts]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", back);
    return () => sub.remove();
  }, [back]);

  /** Val med ett tryck: valet syns en kort stund, sedan nästa skärm */
  const chooseAndAdvance = (apply: () => void, then?: () => void) => {
    if (advancingRef.current) return;
    advancingRef.current = true;
    apply();
    setTimeout(() => {
      advancingRef.current = false;
      if (then) then();
      else next();
    }, 250);
  };

  const chooseAge = (group: AgeGroupId) =>
    chooseAndAdvance(
      () => setAgeGroup(group),
      () => {
        if (group !== "under-18") {
          next();
          return;
        }
        // Under 18: spärren sparas så att den gäller även efter omstart (App.tsx läser nyckeln)
        trackMixpanelEvent(analyticsEvents.underageBlocked);
        AsyncStorage.setItem(UNDERAGE_BLOCKED_KEY, "true").catch(() => {});
        setBlocked(true);
      },
    );

  const profile = () => ({
    birthYear,
    ageGroup,
    gender: gender ?? "Other",
    height,
    startWeight,
    goalWeight,
    currentWeight: startWeight,
    mainGoal,
    motivation,
    targetEvent: targetEvent ?? "none",
    targetDate: eventDate ? eventDate.toISOString() : null,
    triedBefore,
    obstacles: reportedObstacles,
    confidence,
    stepsBand,
    stepGoal,
    acquisitionSource: acquisition ?? "skipped",
    onboardingVersion: "1.4",
  });

  const createAccount = async () => {
    setAccountState("creating");
    try {
      await createAnonymousAccount(profile());
      setAccountState("done");
    } catch (error) {
      console.log("Could not create account:", error);
      setAccountState("failed");
    }
  };

  /** Löftet är gjort: spara svaren i Mixpanel och bygg planen (kontot skapas under tiden) */
  const finishQuestions = () => {
    const source: AcquisitionSource = acquisition ?? "skipped";
    const { goal_type, weight_goal_band } = goalFromWeights(startWeight, goalWeight);
    const props = {
      age_group: ageGroup,
      gender: gender ?? "Other",
      goal_type,
      weight_goal_band,
      main_goal: mainGoal,
      motivation,
      target_event: targetEvent ?? "none",
      tried_before: triedBefore,
      obstacles: reportedObstacles,
      confidence,
      steps_band: stepsBand,
      step_goal: stepGoal,
    };
    trackMixpanelEvent(analyticsEvents.acquisitionSourceAnswered, { source, skipped: source === "skipped" });
    trackMixpanelEvent(analyticsEvents.profileDetailsCompleted, { ...props, phase: "pre_paywall" });
    trackMixpanelEvent(analyticsEvents.onboardingCompleted, { version: "1.4" });
    setMixpanelPeopleProperties({ ...props, acquisition_source: source });
    setStep("building_plan");
  };

  // Kontot skapas när laddaren startar.
  useEffect(() => {
    if (step === "building_plan" && accountState === "idle") void createAccount();
  }, [step, accountState]);

  useEffect(() => {
    if (step === "building_plan" && checklistDone && accountState === "done") {
      haptics.notificationAsync(haptics.NotificationFeedbackType.Success);
      setStep("plan_ready");
    }
  }, [step, checklistDone, accountState]);

  const startFirstMeal = () => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Medium);
    navigation.reset({
      index: 0,
      routes: [{ name: "MainStack", state: { routes: [{ name: "FirstDayGuide" }] } }],
    });
  };

  if (blocked) return <UnderageBlockedScreen />;

  // --- Skärmarna ---------------------------------------------------------------------------

  const weightWheel = (valueKg: number, onChange: (kg: number) => void, maxKg = 200) =>
    // Egen nyckel per enhet: annars återanvänds hjulet och visar kvar de gamla etiketterna
    isLb ? (
      <WheelPicker<number>
        key="lb"
        data={WEIGHT_LB.filter((lb) => lb <= kgToLb(maxKg))}
        value={clamp(kgToLb(valueKg), kgToLb(40), kgToLb(maxKg))}
        onChange={(lb) => onChange(lbToKg(lb))}
        getLabel={(lb) => `${lb} lb`}
      />
    ) : (
      <WheelPicker<number>
        key="kg"
        data={WEIGHT_KG.filter((kg) => kg <= Math.ceil(maxKg))}
        value={clamp(valueKg, 40, Math.ceil(maxKg))}
        onChange={onChange}
        getLabel={(kg) => `${kg} kg`}
      />
    );

  const weightToggle = (
    <View style={{ marginBottom: spacing.md, alignItems: "center" }}>
      <UnitToggle options={["lb", "kg"] as const} value={weightUnit} onChange={setWeightUnit} />
    </View>
  );

  const renderWelcome = () => (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <View style={{ width: DEMO_SIZE, height: DEMO_SIZE, marginBottom: spacing.lg }}>
        <ScanDemo width={DEMO_SIZE} />
      </View>
      <Text style={{ ...textStyles.onboardingTitle, textAlign: "center", marginBottom: spacing.sm }}>
        Lose weight without counting calories
      </Text>
      <Text style={{ ...textStyles.onboardingBody, textAlign: "center" }}>
        Snap a photo of your food and get your points. Answer a few questions and we’ll build your plan.
      </Text>
    </View>
  );

  const renderAge = () => (
    <ProfileStepSection title="How old are you?" description="Kudoo is made for adults, and age changes your daily points.">
      <View style={{ width: "100%", gap: spacing.sm }}>
        {AGE_GROUPS.map((g, i) => (
          <OptionCard key={g.id} index={i} label={g.label} active={ageGroup === g.id} onPress={() => chooseAge(g.id)} />
        ))}
      </View>
    </ProfileStepSection>
  );

  const renderMotivation = () => (
    <ProfileStepSection title="Why do you want to lose weight?" description="Pick the one that matters most to you.">
      <View style={{ width: "100%", gap: spacing.sm }}>
        {MOTIVATIONS.map((m, i) => (
          <OptionCard
            key={m.id}
            index={i}
            label={m.label}
            active={motivation === m.id}
            onPress={() => chooseAndAdvance(() => setMotivation(m.id))}
          />
        ))}
      </View>
    </ProfileStepSection>
  );

  const renderGender = () => (
    <ProfileStepSection title="What’s your sex?" description="We use this to set your daily points.">
      <View style={{ width: "100%", gap: spacing.sm }}>
        {GENDERS.map((g, i) => (
          <OptionCard
            key={g.id}
            index={i}
            label={g.label}
            active={gender === g.id}
            onPress={() => chooseAndAdvance(() => setGender(g.id))}
          />
        ))}
      </View>
    </ProfileStepSection>
  );

  const renderMainGoal = () => (
    <ProfileStepSection title="What’s your main goal?" description="Pick the one that matters most right now.">
      <View style={{ width: "100%", gap: spacing.sm }}>
        {MAIN_GOALS.map((g, i) => (
          <OptionCard
            key={g.id}
            index={i}
            label={g.label}
            active={mainGoal === g.id}
            onPress={() => chooseAndAdvance(() => setMainGoal(g.id))}
          />
        ))}
      </View>
    </ProfileStepSection>
  );

  const renderHeight = () => {
    const { feet, inches } = cmToFeetInches(height);
    return (
      <ProfileStepSection title="How tall are you?" centerContent description="Helps us set your daily points.">
        <View style={{ width: "100%", alignItems: "center" }}>
          <View style={{ marginBottom: spacing.md }}>
            <UnitToggle options={["ft", "cm"] as const} value={heightUnit} onChange={setHeightUnit} />
          </View>
          {heightUnit === "ft" ? (
            <View style={{ flexDirection: "row", width: "100%", gap: spacing.md }}>
              <View style={{ flex: 1 }}>
                <WheelPicker<number>
                  data={FEET}
                  value={clamp(feet, 4, 7)}
                  onChange={(ft) => setHeight(feetInchesToCm(ft, inches))}
                  getLabel={(ft) => `${ft} ft`}
                />
              </View>
              <View style={{ flex: 1 }}>
                <WheelPicker<number>
                  data={INCHES}
                  value={inches}
                  onChange={(inch) => setHeight(feetInchesToCm(feet, inch))}
                  getLabel={(inch) => `${inch} in`}
                />
              </View>
            </View>
          ) : (
            <WheelPicker<number>
              data={HEIGHT_CM}
              value={clamp(height, HEIGHT_MIN_CM, HEIGHT_MAX_CM)}
              onChange={setHeight}
              getLabel={(cm) => `${cm} cm`}
            />
          )}
        </View>
      </ProfileStepSection>
    );
  };

  const renderWeight = () => (
    <ProfileStepSection title="What do you weigh today?" centerContent description="No pressure. It’s just a starting point.">
      <View style={{ width: "100%", alignItems: "center" }}>
        {weightToggle}
        {weightWheel(startWeight, setStartWeight)}
        {/* Samma plats som målviktens återkoppling, så att hjulet inte hoppar mellan stegen */}
        <View style={{ minHeight: 70, marginTop: spacing.md }} />
      </View>
    </ProfileStepSection>
  );

  const renderGoalWeight = () => (
    <ProfileStepSection title="What’s your goal weight?" centerContent description="You can change it anytime.">
      <View style={{ width: "100%", alignItems: "center" }}>
        {weightToggle}
        {weightWheel(
          goalWeight,
          (kg) => {
            setGoalTouched(true);
            setGoalWeight(kg);
          },
          startWeight,
        )}
        <View style={{ minHeight: 70, marginTop: spacing.md, width: "100%" }}>
          {goalBlocked ? (
            <View
              style={{
                backgroundColor: colors.ui.accentSoft,
                borderRadius: 16,
                padding: spacing.md,
                gap: 4,
              }}
            >
              <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>Let’s pick a healthier goal</Text>
              <Text style={{ ...typography.bodyMedium, color: colors.goals.muted, lineHeight: 20 }}>
                For your height, a healthy weight starts at about {fmtWeight(minHealthy)}.
              </Text>
            </View>
          ) : (
            <Text style={{ ...typography.cardTitle, color: colors.goals.eat, textAlign: "center" }}>
              {lossKg > 0 ? `That’s ${fmtLoss(lossKg)} to go.` : "Keep your weight where it is."}
            </Text>
          )}
        </View>
      </View>
    </ProfileStepSection>
  );

  const renderGoalConfirm = () => {
    if (lossKg <= 0) {
      return (
        <ProfileStepSection
          centerContent
          title="Staying steady is a great goal"
          description="Kudoo helps you keep it steady with better food choices and more steps."
        >
          {null}
        </ProfileStepSection>
      );
    }
    // Siffran i rubriken räknas upp; samma avrundning som fmtLoss
    const lossShown = isLb ? kgToLb(lossKg) : Math.round(lossKg * 10) / 10;
    const lossDecimals = !isLb && lossShown % 1 !== 0 ? 1 : 0;
    const unit = isLb ? "lb" : "kg";
    // Två delmål på vägen (en tredjedel och två tredjedelar), bara när målet är så stort att de betyder något
    const milestones: JourneyMilestone[] = [];
    if (lossKg >= 3) {
      for (const f of [1 / 3, 2 / 3]) {
        const amount = Math.round(lossShown * f);
        const amountKg = isLb ? lbToKg(amount) : amount;
        if (amount <= 0 || milestones.some((m) => m.title === `−${amount} ${unit}`)) continue;
        milestones.push({
          fraction: amount / lossShown,
          title: `−${amount} ${unit}`,
          caption: `Week ${Math.max(1, Math.ceil(amountKg / STEADY_KG_PER_WEEK))}`,
        });
      }
    }
    const howRows: { icon: React.ComponentProps<typeof Ionicons>["name"]; title: string; body: string; tint: string; bg: string }[] = [
      { icon: "camera", title: "Snap your meals", body: "Kudoo counts the points for you.", tint: colors.goals.eat, bg: colors.goals.eatSoft },
      {
        icon: "leaf",
        title: `Stay within ${dailyPoints} points a day`,
        body: "No foods are off limits.",
        tint: colors.goals.eat,
        bg: colors.goals.eatSoft,
      },
      { icon: "walk", title: "Walk a little more", body: "Steps earn you extra points.", tint: colors.goals.move, bg: colors.goals.moveSoft },
    ];
    return (
      <ProfileStepSection
        title={
          <>
            <CountUp to={lossShown} decimals={lossDecimals} suffix={` ${unit}`} delay={350} /> is a realistic goal
          </>
        }
        description={`A steady pace of ${paceText} is what lasts. No crash diets.`}
      >
        <ScrollView
          style={{ marginHorizontal: -ONBOARDING_PADDING }}
          contentContainerStyle={{ paddingHorizontal: ONBOARDING_PADDING, paddingBottom: spacing.md, gap: spacing.md }}
          showsVerticalScrollIndicator={false}
        >
          <View style={{ ...onboardingCard, paddingTop: spacing.lg }}>
            <GoalJourney
              width={GRAPH_WIDTH}
              startLabel={fmtWeight(startWeight)}
              goalLabel={fmtWeight(goalWeight)}
              goalCaption={goalDate ? `around ${formatShortDate(goalDate)}` : "Your goal"}
              milestones={milestones}
            />
          </View>
          <View style={{ gap: spacing.sm }}>
            {howRows.map((r, i) => (
              <MotiView
                key={r.title}
                from={{ opacity: 0, translateY: 14 }}
                animate={{ opacity: 1, translateY: 0 }}
                transition={{ type: "timing", duration: 380, delay: JOURNEY_DONE_AT + 250 + i * 140, reduceMotion: ReduceMotion.System }}
                style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    backgroundColor: r.bg,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name={r.icon} size={20} color={r.tint} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ ...typography.bodySemiBold, color: colors.text.primary }}>{r.title}</Text>
                  <Text style={{ ...typography.caption, color: colors.goals.muted }}>{r.body}</Text>
                </View>
              </MotiView>
            ))}
          </View>
          <MotiView
            from={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ type: "timing", duration: 400, delay: JOURNEY_DONE_AT + 700, reduceMotion: ReduceMotion.System }}
          >
            <Text style={{ ...typography.caption, color: colors.goals.muted, textAlign: "center" }}>
              An estimate at a steady pace. Results vary.
            </Text>
          </MotiView>
        </ScrollView>
      </ProfileStepSection>
    );
  };

  const renderTargetDate = () => {
    const needsMonth = targetEvent === "holiday" || targetEvent === "event";
    return (
      <ProfileStepSection title="Anything you’re working towards?" description="We’ll mark it on your plan.">
        <ScrollView
          style={{ marginHorizontal: -ONBOARDING_PADDING }}
          contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.md, paddingHorizontal: ONBOARDING_PADDING }}
          showsVerticalScrollIndicator={false}
        >
          {TARGET_EVENTS.map((e, i) => (
            <OptionCard
              key={e.id}
              index={i}
              label={e.label}
              active={targetEvent === e.id}
              onPress={() => {
                if (e.id === "holiday" || e.id === "event") {
                  setTargetEvent(e.id);
                  return;
                }
                chooseAndAdvance(() => setTargetEvent(e.id));
              }}
            />
          ))}
          {needsMonth ? (
            <View style={{ marginTop: spacing.sm, gap: spacing.sm }}>
              <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>When is it?</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginHorizontal: -ONBOARDING_PADDING }}
                contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: ONBOARDING_PADDING }}
              >
                {months.map((m) => {
                  const active = eventMonth === m.offset;
                  return (
                    <TouchableOpacity
                      key={m.offset}
                      activeOpacity={0.85}
                      onPress={() => {
                        if (!active) haptics.selectionAsync();
                        setEventMonth(m.offset);
                      }}
                      style={{
                        height: 44,
                        paddingHorizontal: spacing.md,
                        borderRadius: 22,
                        justifyContent: "center",
                        backgroundColor: active ? colors.ui.primary : colors.ui.white,
                        borderWidth: 1,
                        borderColor: active ? colors.ui.primary : colors.ui.cardBorder,
                      }}
                    >
                      <Text style={{ ...typography.cardTitle, color: active ? colors.ui.white : colors.text.primary }}>
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
        </ScrollView>
      </ProfileStepSection>
    );
  };

  const renderTriedBefore = () => (
    <ProfileStepSection title="What have you tried before?" description="Pick as many as you like.">
      <View style={{ width: "100%", gap: spacing.sm }}>
        {TRIED_BEFORE.map((t, i) => {
          const active = triedBefore.includes(t.id);
          return (
            <OptionCard
              key={t.id}
              index={i}
              label={t.label}
              active={active}
              onPress={() =>
                setTriedBefore((prev) => {
                  if (active) return prev.filter((x) => x !== t.id);
                  // "Nothing yet" går inte ihop med de andra valen
                  if (t.id === "nothing") return ["nothing"];
                  return [...prev.filter((x) => x !== "nothing"), t.id];
                })
              }
            />
          );
        })}
      </View>
    </ProfileStepSection>
  );

  const renderObstacles = () => (
    <ProfileStepSection title="What made you stop?" description="Pick as many as you like.">
      <View style={{ width: "100%", gap: spacing.sm }}>
        {OBSTACLES.map((o, i) => {
          const active = obstacles.includes(o.id);
          return (
            <OptionCard
              key={o.id}
              index={i}
              label={o.label}
              active={active}
              onPress={() =>
                setObstacles((prev) => (active ? prev.filter((x) => x !== o.id) : [...prev, o.id]))
              }
            />
          );
        })}
      </View>
    </ProfileStepSection>
  );

  const renderMirror = () => {
    const chosen = OBSTACLES.filter((o) => obstacles.includes(o.id));
    return (
      <ProfileStepSection title="Here’s how Kudoo helps" description="Built around what’s got in your way.">
        <ScrollView style={{ width: "100%" }} contentContainerStyle={{ gap: spacing.sm }} showsVerticalScrollIndicator={false}>
          {chosen.map((o, i) => (
            <MotiView
              key={o.id}
              from={{ opacity: 0, translateY: 12 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{ type: "timing", duration: 380, delay: i * 120, reduceMotion: ReduceMotion.Never }}
              style={{ ...onboardingCard, flexDirection: "row", gap: spacing.md }}
            >
              <View
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 14,
                  backgroundColor: colors.goals.eatSoft,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="checkmark" size={18} color={colors.goals.eat} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ ...typography.bodyMedium, color: colors.goals.muted }}>{o.label}</Text>
                <Text style={{ ...typography.cardTitle, color: colors.text.primary, lineHeight: 22 }}>{o.mirror}</Text>
              </View>
            </MotiView>
          ))}
        </ScrollView>
      </ProfileStepSection>
    );
  };

  const renderPointsExplainer = () => (
    <ProfileStepSection title="Here’s how points work" description="No calories to count. Just one number a day.">
      <View style={{ width: "100%", gap: spacing.lg }}>
        <PointsDemo budget={dailyPoints} mealPoints={demoMealPoints} steps={DEMO_STEPS} stepPoints={demoStepPoints} />
        <View style={{ gap: spacing.md }}>
          {[
            { icon: "camera-outline" as const, text: "Every food has points." },
            { icon: "pie-chart-outline" as const, text: "You get a daily budget." },
            { icon: "footsteps-outline" as const, text: "Your steps add points." },
          ].map((r, i) => (
            <MotiView
              key={r.text}
              from={{ opacity: 0, translateY: 8 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{ type: "timing", duration: 350, delay: 150 + i * 120, reduceMotion: ReduceMotion.Never }}
              style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}
            >
              <Ionicons name={r.icon} size={22} color={colors.ui.primary} />
              <Text style={{ ...typography.cardTitle, fontSize: 17, color: colors.text.primary }}>{r.text}</Text>
            </MotiView>
          ))}
        </View>
      </View>
    </ProfileStepSection>
  );

  const renderCurrentSteps = () => (
    <ProfileStepSection
      title="How much do you walk on a normal day?"
      description="We’ll set your step goal close to where you are today."
    >
      <View style={{ width: "100%", gap: spacing.sm }}>
        {STEP_BANDS.map((b, i) => (
          <OptionCard
            key={b.id}
            index={i}
            label={`${b.label} steps`}
            active={stepsBand === b.id}
            onPress={() => chooseAndAdvance(() => setStepsBand(b.id))}
          />
        ))}
      </View>
    </ProfileStepSection>
  );

  const renderAcquisition = () => (
    <ProfileStepSection title="Where did you hear about Kudoo?" description="Pick one.">
      <View style={{ width: "100%", gap: spacing.sm }}>
        {ACQUISITION_SOURCES.map((s, i) => (
          <OptionCard
            key={s.id}
            index={i}
            label={s.label}
            active={acquisition === s.id}
            onPress={() => chooseAndAdvance(() => setAcquisition(s.id))}
          />
        ))}
      </View>
    </ProfileStepSection>
  );

  const renderConfidence = () => (
    <ProfileStepSection
      title="How confident are you that you’ll reach your goal this time?"
      description="Be honest. There’s no wrong answer."
    >
      <View style={{ width: "100%", gap: spacing.md }}>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          {[1, 2, 3, 4, 5].map((n) => {
            const active = confidence === n;
            return (
              <TouchableOpacity
                key={n}
                activeOpacity={0.85}
                accessibilityLabel={`${n} of 5`}
                onPress={() => {
                  if (!active) haptics.selectionAsync();
                  setConfidence(n);
                }}
                style={{
                  flex: 1,
                  height: 64,
                  borderRadius: 16,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: active ? colors.ui.primary : colors.ui.white,
                  borderWidth: 1,
                  borderColor: active ? colors.ui.primary : colors.ui.cardBorder,
                }}
              >
                <Text style={{ ...typography.displayNumeric, fontSize: 24, lineHeight: 30, color: active ? colors.ui.white : colors.text.primary }}>
                  {n}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ ...typography.bodyMedium, color: colors.goals.muted }}>Not at all</Text>
          <Text style={{ ...typography.bodyMedium, color: colors.goals.muted }}>Very confident</Text>
        </View>
        {confidence ? (
          <MotiView
            key={confidence <= 2 ? "low" : confidence === 3 ? "mid" : "high"}
            from={{ opacity: 0, translateY: 8 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: "timing", duration: 320, reduceMotion: ReduceMotion.Never }}
            style={{ ...onboardingCard, marginTop: spacing.sm, flexDirection: "row", gap: spacing.md, alignItems: "center" }}
          >
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                backgroundColor: colors.goals.eatSoft,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ionicons name="heart" size={18} color={colors.goals.eat} />
            </View>
            <Text style={{ ...typography.cardTitle, color: colors.text.primary, lineHeight: 22, flex: 1 }}>
              {confidenceFeedback(confidence)}
            </Text>
          </MotiView>
        ) : null}
      </View>
    </ProfileStepSection>
  );

  const renderCommitment = () => (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Text style={{ ...textStyles.onboardingTitle, textAlign: "center" }}>
        {goalDate
          ? `I’m ready to reach ${fmtWeight(goalWeight)} by ${formatShortDate(goalDate).replace(" ", "\u00A0")}`
          : "I’m ready to start my plan"}
      </Text>
      {goalDate ? (
        <Text style={{ ...typography.caption, fontSize: 13, lineHeight: 18, color: colors.goals.muted, marginTop: spacing.sm }}>
          Estimate. Results vary.
        </Text>
      ) : null}
      <View style={{ marginTop: spacing.xl }}>
        <HoldToCommit onComplete={finishQuestions} />
      </View>
    </View>
  );

  const renderBuilding = () =>
    accountState === "failed" ? (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.md }}>
        <Text style={{ ...textStyles.onboardingBody, textAlign: "center" }}>
          We couldn’t save your plan. Check your connection and try again.
        </Text>
      </View>
    ) : (
      <PlanChecklist onDone={() => setChecklistDone(true)} />
    );

  const renderPlanReady = () => {
    const motivationLine = MOTIVATIONS.find((m) => m.id === motivation)?.planLine;
    const eventLabel = TARGET_EVENTS.find((e) => e.id === targetEvent)?.label;
    const now = Date.now();
    let marker: { at: number; label: string } | null = null;
    let eventNote: string | null = null;
    if (goalDate && eventDate && eventLabel) {
      const span = goalDate.getTime() - now;
      const at = (eventDate.getTime() - now) / span;
      if (at > 0 && at < 1) {
        marker = { at, label: `${eventLabel}: ~${fmtWeight(projectedWeightAt(startWeight, goalWeight, eventDate))}` };
      } else if (at >= 1) {
        eventNote = `Estimated to reach your goal before ${eventLabel.replace(/^A /, "your ")}.`;
      }
    }
    return (
      <ScrollView contentContainerStyle={{ paddingBottom: spacing.lg, gap: spacing.md }} showsVerticalScrollIndicator={false}>
        <MotiView
          from={{ opacity: 0, translateY: 10 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{ type: "timing", duration: 420, reduceMotion: ReduceMotion.Never }}
        >
          <Text style={textStyles.onboardingTitle}>Your plan is ready</Text>
          {motivationLine ? (
            <Text style={{ ...textStyles.onboardingBody, marginTop: spacing.xs }}>{motivationLine}</Text>
          ) : null}
        </MotiView>

        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <StatTile
            icon="food-apple-outline"
            color={colors.goals.eat}
            soft={colors.goals.eatSoft}
            value={formatNumber(dailyPoints)}
            unit="points a day"
            delay={150}
          />
          <StatTile
            icon="walk"
            color={colors.goals.move}
            soft={colors.goals.moveSoft}
            value={formatNumber(stepGoal)}
            unit="steps a day"
            delay={260}
          />
        </View>

        <MotiView
          from={{ opacity: 0, translateY: 14 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{ type: "timing", duration: 450, delay: 380, reduceMotion: ReduceMotion.Never }}
          style={{ ...onboardingCard, gap: spacing.md }}
        >
          <Text style={{ ...typography.cardTitle, fontSize: 18, lineHeight: 24, color: colors.text.primary }}>
            {goalDate
              ? `Estimated to reach ${fmtWeight(goalWeight)} around ${formatShortDate(goalDate).replace(" ", "\u00A0")}`
              : "Keep your weight steady while you build better habits"}
          </Text>
          {goalDate ? (
            <GoalGraph
              width={GRAPH_WIDTH}
              startLabel={fmtWeight(startWeight)}
              goalLabel={fmtWeight(goalWeight)}
              startCaption="Today"
              goalCaption={formatShortDate(goalDate)}
              marker={marker}
            />
          ) : null}
          {eventNote ? (
            <Text style={{ ...typography.bodyMedium, color: colors.goals.move }}>{eventNote}</Text>
          ) : null}
          <Text style={{ ...typography.caption, fontSize: 13, lineHeight: 18, color: colors.goals.muted }}>
            Estimate based on a steady pace of {paceText}. Results vary.
          </Text>
        </MotiView>
      </ScrollView>
    );
  };

  const content: Record<Step, () => React.ReactNode> = {
    welcome: renderWelcome,
    age: renderAge,
    motivation: renderMotivation,
    gender: renderGender,
    main_goal: renderMainGoal,
    height: renderHeight,
    weight: renderWeight,
    goal_weight: renderGoalWeight,
    goal_confirm: renderGoalConfirm,
    target_date: renderTargetDate,
    tried_before: renderTriedBefore,
    stop_reason: renderObstacles,
    obstacle_mirror: renderMirror,
    points_explainer: renderPointsExplainer,
    current_steps: renderCurrentSteps,
    acquisition: renderAcquisition,
    confidence: renderConfidence,
    commitment: renderCommitment,
    building_plan: renderBuilding,
    plan_ready: renderPlanReady,
  };

  // Knappen längst ner. Steg som besvaras med ett tryck har ingen.
  const footer = (): { title: string; onPress: () => void; disabled?: boolean } | null => {
    switch (step) {
      case "welcome":
        return { title: "Get my plan", onPress: next };
      case "height":
      case "weight":
      case "goal_confirm":
      case "obstacle_mirror":
      case "points_explainer":
        return { title: "Continue", onPress: next };
      case "tried_before":
        return { title: "Continue", onPress: next, disabled: triedBefore.length === 0 };
      case "confidence":
        return { title: "Continue", onPress: next, disabled: confidence === null };
      case "goal_weight":
        return { title: "Continue", onPress: next, disabled: goalBlocked };
      case "target_date":
        return targetEvent === "holiday" || targetEvent === "event"
          ? { title: "Continue", onPress: next }
          : null;
      case "stop_reason":
        return { title: "Continue", onPress: next, disabled: obstacles.length === 0 };
      case "building_plan":
        return accountState === "failed" ? { title: "Try again", onPress: () => void createAccount() } : null;
      case "plan_ready":
        return { title: "Let’s try it", onPress: startFirstMeal };
      default:
        return null;
    }
  };
  const cta = footer();
  const footerLink =
    step === "welcome"
      ? { title: "Already have an account? Sign in", onPress: () => navigation.navigate("Auth", { mode: "restore" }) }
      : step === "acquisition"
        ? {
            title: "Skip",
            onPress: () => {
              setAcquisition("skipped");
              next();
            },
          }
        : null;
  const showHeader = stepIndex > 0 && stepIndex <= QUESTION_COUNT;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.ui.background }} edges={["top", "bottom"]}>
      <View style={{ flex: 1, paddingHorizontal: ONBOARDING_PADDING }}>
        {showHeader ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, height: 44, marginBottom: spacing.lg }}>
            <TouchableOpacity
              onPress={back}
              hitSlop={12}
              accessibilityLabel="Back"
              style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}
            >
              <Ionicons name="chevron-back" size={26} color={colors.text.primary} />
            </TouchableOpacity>
            <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: "#E8E8EE", overflow: "hidden" }}>
              <MotiView
                animate={{ width: `${(stepIndex / QUESTION_COUNT) * 100}%` }}
                transition={{ type: "timing", duration: 300, reduceMotion: ReduceMotion.Never }}
                style={{ height: "100%", backgroundColor: colors.ui.primary, borderRadius: 4 }}
              />
            </View>
            <View style={{ width: 36 }} />
          </View>
        ) : (
          // Samma höjd som rubrikraden, så att rubrikerna ligger på samma plats på alla steg
          <View style={{ height: 44 + spacing.lg }} />
        )}

        <View key={step} style={{ flex: 1 }}>
          {content[step]()}
        </View>

        {cta || footerLink ? (
          <OnboardingFooter link={footerLink}>
            {cta ? <OnboardingButton title={cta.title} onPress={cta.onPress} disabled={cta.disabled} /> : null}
          </OnboardingFooter>
        ) : null}
      </View>
    </SafeAreaView>
  );
};

const StatTile: React.FC<{
  icon: React.ComponentProps<typeof MaterialCommunityIcons>["name"];
  color: string;
  soft: string;
  value: string;
  unit: string;
  delay: number;
}> = ({ icon, color, soft, value, unit, delay }) => (
  <MotiView
    from={{ opacity: 0, translateY: 14 }}
    animate={{ opacity: 1, translateY: 0 }}
    transition={{ type: "timing", duration: 420, delay, reduceMotion: ReduceMotion.Never }}
    style={{ ...onboardingCard, flex: 1, gap: 6 }}
  >
    <View
      style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: soft, alignItems: "center", justifyContent: "center" }}
    >
      <MaterialCommunityIcons name={icon} size={22} color={color} />
    </View>
    <Text style={{ ...typography.displayNumeric, fontSize: 30, lineHeight: 36, color }}>{value}</Text>
    <Text style={{ ...typography.bodyMedium, color: colors.goals.muted }}>{unit}</Text>
  </MotiView>
);

export default OnboardingFlowScreen;
