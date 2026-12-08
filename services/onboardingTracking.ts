import { trackMixpanelEvent } from "./mixpanel";
import { analyticsEvents } from "../constants/analytics";

/** Hela onboardingen 1.4 i ordning, fram till betalväggen. Index i listan skickas som step_index. */
export const ONBOARDING_STEPS = [
  "welcome",
  "age",
  "gender",
  "main_goal",
  "height",
  "weight",
  "goal_weight",
  "goal_confirm",
  "target_date",
  "obstacles",
  "obstacle_mirror",
  "current_steps",
  "acquisition",
  "building_plan",
  "plan_ready",
  "first_meal",
  "meal_result",
  "steps_points",
  "reminder",
] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];

let lastStepAt: number | null = null;

/** onboarding_step_viewed {step, step_index, total_steps, ms_since_previous_step}: en per skärm. */
export function trackOnboardingStep(step: OnboardingStep, extra?: Record<string, unknown>) {
  const now = Date.now();
  void trackMixpanelEvent(analyticsEvents.onboardingStepViewed, {
    step,
    step_index: ONBOARDING_STEPS.indexOf(step) + 1,
    total_steps: ONBOARDING_STEPS.length,
    ms_since_previous_step: lastStepAt ? now - lastStepAt : undefined,
    ...extra,
  });
  lastStepAt = now;
}
