import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from "react-native";
import {
  useNavigation,
  useRoute,
  type NavigationProp,
  type ParamListBase,
  type RouteProp,
} from "@react-navigation/native";
import Purchases, { type CustomerInfo, type PurchasesOffering } from "react-native-purchases";
import RevenueCatUI, { CustomVariableValue, type CustomVariables } from "react-native-purchases-ui";
import { TikTokEventName } from "react-native-tiktok-business-sdk";
import { colors } from "../../constants/colors";
import { analyticsEvents } from "../../constants/analytics";
import { flushMixpanel, trackMixpanelEvent } from "../../services/mixpanel";
import { logMetaEvent } from "../../services/metasdk";
import { logTikTokCheckoutOnce, logTikTokEvent, logTikTokPurchase } from "../../services/tiktoksdk";
import { updateDocument } from "../../services/firebase";
import { customerHasPremium, PREMIUM_ENTITLEMENT } from "../../services/revenuecat";
import { resetToMain, resetToProfileRest } from "../../services/paywallNavigation";
import usePremiumStore from "../../stores/usePremiumStore";
import useUserStore from "../../stores/useUserStore";
import useTodayDietStore from "../../stores/useTodayDietStore";
import { schedulePaywallNudgesOnce, scheduleTrialEndingReminder } from "../../services/notifications";
import { pickFirstMeal } from "../../services/paywallNudges";
import type { RootStackParamList } from "../navigation/types";
import useUnitsStore from "../../stores/useUnitsStore";
import { estimateGoalDate, formatShortDate, MOTIVATIONS, planHeadline } from "../../utils/onboardingPlan";
import { kgToLb } from "../../utils/units";

// Hård paywall byggd i RevenueCat (paywallen "Kudoo Premium v1", kopplad till offeringen "default").
// Inget stäng-alternativ: vägen vidare är köp eller restore.
const PAYWALL_VARIANT = "rc_v1";

type LoadState = "loading" | "ready" | "error";

/**
 * Variabler till RevenueCat-betalväggen, från svaren i onboardingen. Används i dashboarden som
 * {{ custom.plan_headline }} osv. Betalväggen ändras inte förrän experimentet är slut (~20/12);
 * tills dess skickas de bara med och syns inte. plan_headline: "Your plan to reach 80 kg and feel confident by 14 March".
 */
function paywallVariables(user: any, weightUnit: string): CustomVariables {
  const start = Number(user?.startWeight ?? user?.currentWeight ?? 0);
  const goal = Number(user?.goalWeight ?? 0);
  if (!start || !goal) return {};
  const goalLabel = weightUnit === "lb" ? `${kgToLb(goal)} lb` : `${Math.round(goal)} kg`;
  const date = estimateGoalDate(start, goal);
  const dateLabel = date ? formatShortDate(date) : null;
  const phrase = MOTIVATIONS.find((m) => m.id === user?.motivation)?.phrase ?? "";
  return {
    plan_headline: CustomVariableValue.string(planHeadline(goalLabel, user?.motivation, dateLabel)),
    goal_weight: CustomVariableValue.string(goalLabel),
    goal_date: CustomVariableValue.string(dateLabel ?? ""),
    motivation: CustomVariableValue.string(phrase),
  };
}

const PaywallScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const route = useRoute<RouteProp<RootStackParamList, "Paywall">>();
  const placement = route.params?.placement ?? "app_open";
  const { user } = useUserStore();
  const setPremium = usePremiumStore((s) => s.setPremium);

  const weightUnit = useUnitsStore((st) => st.weightUnit);
  const customVariables = paywallVariables(user, weightUnit);

  const [offering, setOffering] = useState<PurchasesOffering | null>(null);
  const [loadState, setLoadState] = useState<LoadState>("loading");
  const viewedTracked = useRef(false);
  const leaving = useRef(false);

  const loadOffering = useCallback(async () => {
    setLoadState("loading");
    try {
      const offerings = await Purchases.getOfferings();
      if (!offerings.current) throw new Error("No current offering");
      setOffering(offerings.current);
      setLoadState("ready");
    } catch (e) {
      console.log("Could not load offerings:", e);
      void trackMixpanelEvent(analyticsEvents.paywallPurchaseFailed, {
        variant: PAYWALL_VARIANT,
        placement,
        cancelled: false,
        error_code: "OFFERINGS_NOT_LOADED",
      });
      setLoadState("error");
    }
  }, [placement]);

  useEffect(() => {
    void loadOffering();
  }, [loadOffering]);

  useEffect(() => {
    if (loadState !== "ready" || viewedTracked.current) return;
    viewedTracked.current = true;
    void trackMixpanelEvent(analyticsEvents.paywallViewed, {
      variant: PAYWALL_VARIANT,
      placement,
      offering_id: offering?.identifier,
    });
    void logMetaEvent("ViewContent", { content_type: "paywall", variant: PAYWALL_VARIANT });
    void logTikTokCheckoutOnce();
    // Påminnelse dag 1 och erbjudande dag 4 om användaren inte köper nu. Tas bort vid köp (App.tsx).
    if (!usePremiumStore.getState().isPremium) {
      schedulePaywallNudgesOnce(pickFirstMeal(useTodayDietStore.getState().todayDiet)).catch(
        (error) => console.log("Could not schedule paywall nudges:", error),
      );
    }
  }, [loadState, offering, placement]);

  const goIn = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    setPremium(true);
    // Nya konton har bara svarat på åldern; resten av profilen tas efter paywallen
    if (useUserStore.getState().user?.profilePending) resetToProfileRest(navigation);
    else resetToMain(navigation);
  }, [navigation, setPremium]);

  // Köp som pågår i paywallen (onPurchaseStarted -> completed/cancelled/error), och om köpet redan rapporterats
  const purchaseInFlight = useRef(false);
  const purchaseReported = useRef(false);

  // Rapporterar ett lyckat köp en gång, oavsett om RevenueCatUI:s callback eller kundinfo-lyssnaren kommer först
  const reportPurchaseSucceeded = useCallback(
    (customerInfo: CustomerInfo, source: "paywall_callback" | "customer_info_listener") => {
      if (purchaseReported.current || !customerHasPremium(customerInfo)) return;
      purchaseReported.current = true;
      purchaseInFlight.current = false;
      const entitlement = customerInfo.entitlements.active[PREMIUM_ENTITLEMENT];
      const isTrial = entitlement?.periodType === "TRIAL";
      const props: Record<string, string | number | boolean> = {
        variant: PAYWALL_VARIANT,
        placement,
        product_id: entitlement?.productIdentifier ?? "unknown",
        offering_id: offering?.identifier ?? "unknown",
        is_trial: isTrial,
        source,
      };

      void trackMixpanelEvent(analyticsEvents.paywallPurchaseSucceeded, props).then(() => flushMixpanel());
      void logMetaEvent("Subscribe", props);
      if (isTrial) {
        void logTikTokEvent(TikTokEventName.START_TRIAL, undefined, props);
        // Påminnelseskärmen i onboardingen lovar en notis innan provperioden tar slut
        void scheduleTrialEndingReminder(entitlement?.expirationDate);
      } else {
        const pkg = offering?.availablePackages.find(
          (p) => p.product.identifier === entitlement?.productIdentifier,
        );
        void logTikTokPurchase({
          value: pkg?.product.price,
          currency: pkg?.product.currencyCode,
          productId: entitlement?.productIdentifier,
        });
      }
      if (user?.email) {
        updateDocument("users", user.email, { revenuecat: customerInfo });
      }
    },
    [offering, placement, user?.email],
  );

  // Premium kan bli aktivt utanför den här skärmen (kundinfo-lyssnaren i App.tsx). Då ska vi inte sitta kvar.
  // Lyssnaren hinner ofta före onPurchaseCompleted. Navigerar vi bort då avmonteras RevenueCatUI-vyn och
  // dess onPurchaseCompleted kommer aldrig, så ett pågående köp rapporteras här innan vi går vidare.
  const isPremium = usePremiumStore((s) => s.isPremium);
  useEffect(() => {
    if (!isPremium) return;
    if (!purchaseInFlight.current || purchaseReported.current) {
      goIn();
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const customerInfo = await Purchases.getCustomerInfo();
        if (!cancelled) reportPurchaseSucceeded(customerInfo, "customer_info_listener");
      } catch (e) {
        console.log("Could not read customer info after purchase:", e);
      } finally {
        if (!cancelled) goIn();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isPremium, goIn, reportPurchaseSucceeded]);

  const handlePurchaseCompleted = useCallback(
    ({ customerInfo }: { customerInfo: CustomerInfo }) => {
      if (!customerHasPremium(customerInfo)) return;
      reportPurchaseSucceeded(customerInfo, "paywall_callback");
      goIn();
    },
    [goIn, reportPurchaseSucceeded],
  );

  const handleRestoreCompleted = useCallback(
    ({ customerInfo }: { customerInfo: CustomerInfo }) => {
      if (customerHasPremium(customerInfo)) {
        if (user?.email) updateDocument("users", user.email, { revenuecat: customerInfo });
        goIn();
      } else {
        Alert.alert(
          "No active subscription found",
          "We couldn't find a Kudoo Premium subscription on this Apple ID.",
        );
      }
    },
    [goIn, user?.email],
  );

  if (loadState !== "ready" || !offering) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          padding: 32,
          gap: 16,
          backgroundColor: colors.ui.background,
        }}
      >
        {loadState === "loading" ? (
          <ActivityIndicator size="large" color={colors.ui.primary} />
        ) : (
          <>
            <Text style={{ fontSize: 18, textAlign: "center", color: colors.text.primary }}>
              We couldn't load the subscription options. Check your connection and try again.
            </Text>
            <TouchableOpacity
              onPress={loadOffering}
              style={{
                backgroundColor: colors.ui.primary,
                borderRadius: 14,
                paddingVertical: 14,
                paddingHorizontal: 28,
              }}
            >
              <Text style={{ color: colors.ui.white, fontSize: 17, fontWeight: "600" }}>
                Try again
              </Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <RevenueCatUI.Paywall
        options={{ offering, displayCloseButton: false, customVariables }}
        onPurchaseStarted={({ packageBeingPurchased }) => {
          purchaseInFlight.current = true;
          void trackMixpanelEvent(analyticsEvents.paywallCtaTapped, {
            variant: PAYWALL_VARIANT,
            placement,
            package_id: packageBeingPurchased.identifier,
            product_id: packageBeingPurchased.product.identifier,
          });
        }}
        onPurchaseCompleted={handlePurchaseCompleted}
        onPurchaseCancelled={() => {
          purchaseInFlight.current = false;
          void trackMixpanelEvent(analyticsEvents.paywallPurchaseCancelled, {
            variant: PAYWALL_VARIANT,
            placement,
            cancelled: true,
          });
        }}
        onPurchaseError={({ error }) => {
          purchaseInFlight.current = false;
          void trackMixpanelEvent(analyticsEvents.paywallPurchaseFailed, {
            variant: PAYWALL_VARIANT,
            placement,
            cancelled: false,
            error_code: String(error?.code ?? "UNKNOWN"),
            error_message: String(error?.message ?? ""),
          });
        }}
        onRestoreStarted={() => {
          void trackMixpanelEvent(analyticsEvents.paywallRestoreTapped, {
            variant: PAYWALL_VARIANT,
            placement,
          });
        }}
        onRestoreCompleted={handleRestoreCompleted}
        onDismiss={() => {
          // Hård paywall: att stänga ger ingen åtkomst. Går bara vidare om användaren redan är premium.
          if (usePremiumStore.getState().isPremium) goIn();
        }}
      />
    </View>
  );
};

export default PaywallScreen;
