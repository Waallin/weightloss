import { SafeAreaView, View, Text, TouchableOpacity, AppState, Platform } from "react-native";
import { AuthNavigator } from "./screens/navigation/AuthNavigator";
import { useCallback, useEffect, useRef, useState } from "react";
import useToastStore from "./stores/useToastStore";
import AsyncStorage from "@react-native-async-storage/async-storage";
import useUserStore from "./stores/useUserStore";
import { MainStack } from "./screens/navigation/MainStack";
import { NavigationContainer, createNavigationContainerRef } from "@react-navigation/native";
import CustomSplashScreen from "./CustomSplashScreen";
import "react-native-reanimated";
import "react-native-gesture-handler";
import { colors } from "./constants/colors";
import { fetchDocument, getDocument, getDocuments, updateDocument } from "./services/firebase";
import useConfigStore from "./stores/useConfigStore";
import ConfettiOverlay from "./components/ConfettiOverlay";
import useConfettiStore from "./stores/useConfettiStore";
import { increment } from "firebase/firestore";
import { auth } from "./services/firebaseConfig";
import { refreshSuperProperties, trackReturnIfNeeded } from "./services/tracking";
import { claimAccountOwner, ensureFirebaseSession } from "./services/accounts";
import { calculatePoints } from "./services/dietPoints";
import { syncToday } from "./services/firebase";
import useTodayProgressStore from "./stores/useTodayProgressStore";
import { useTodaySteps } from "./services/healthkit";
import { getDateKey } from "./utils/dateUtils";
import useTodayDietStore from "./stores/useTodayDietStore";
import Toast from "./components/Toast";
import { getDebugScanImage, getDebugSteps, seedDebugProfile } from "./utils/debugScanImage";
const currentYear = new Date().getFullYear()
import { identifyMixpanel, initializeMixpanel, trackMixpanelEvent } from "./services/mixpanel";
import { analyticsEvents } from "./constants/analytics";
import useUnitsStore from "./stores/useUnitsStore";
import useDisplayStore from "./stores/useDisplayStore";
import * as Notifications from "expo-notifications";
import {
  cancelPaywallNudges,
  handlePaywallNudgeTap,
  scheduleActiveUserNotifications,
} from "./services/notifications";
import { PAYWALL_NUDGE_GROUP } from "./services/paywallNudges";
import {
  FRIEND_INVITE_NOTIFICATION_TARGET,
  scheduleFriendInviteNotificationIfDue,
} from "./services/friendInviteNudge";
import { initializeMetaTracking } from "./services/metasdk";
import { initializeTikTokTracking } from "./services/tiktoksdk";
import { initRevenueCat, subscribeToPremium } from "./services/revenuecat";
import { linkRevenueCatToAccount, syncPremium, withTimeout } from "./services/premiumSync";
import { getPaywallGate } from "./services/paywallGate";
import usePremiumStore from "./stores/usePremiumStore";
import { FIRST_DAY_GUIDE_STEP_KEY } from "./screens/main/home/FirstDayGuideScreen";
import UnderageBlockedScreen, {
  UNDERAGE_BLOCKED_KEY,
} from "./screens/auth/UnderageBlockedScreen";

const navigationRef = createNavigationContainerRef<any>();

export default function App(props: { scanImage?: string; debugSteps?: string; scanHold?: string }) {
  const debugScanImage = getDebugScanImage(props);
  const debugSteps = getDebugSteps(props);
  if (!debugScanImage && debugSteps != null) {
    return <DebugDashboardApp steps={debugSteps} />;
  }
  if (debugScanImage) {
    // Debug-only: skip onboarding, login, paywall and all service init
    // (Firebase, RevenueCat, analytics) and go straight to the real scan.
    return <DebugScanApp debugScanImage={debugScanImage} hold={!!props.scanHold} />;
  }
  return <AppContent />;
}

function DebugDashboardApp({ steps }: { steps: number }) {
  useState(() => seedDebugProfile(steps));
  useEffect(() => {
    useDisplayStore.getState().hydrateDisplay();
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: colors.ui.background }}>
      <SafeAreaView />
      <NavigationContainer>
        <MainStack initialRouteName="MainNavigator" />
      </NavigationContainer>
    </View>
  );
}

function DebugScanApp({ debugScanImage, hold }: { debugScanImage: string; hold: boolean }) {
  useState(seedDebugProfile); // runs once, before the first render of the scan
  useEffect(() => {
    useDisplayStore.getState().hydrateDisplay();
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: colors.ui.background }}>
      <SafeAreaView />
      <NavigationContainer>
        <MainStack
          initialRouteName="ScanFoodScreen"
          debugScanImage={debugScanImage}
          debugScanHold={hold}
        />
      </NavigationContainer>
    </View>
  );
}

function AppContent() {

  const { isVisible, message } = useToastStore();
  const { user, setUser } = useUserStore();
  const {  setTodayProgress } = useTodayProgressStore();
  const steps = useTodaySteps();
  // HealthKit läser stegen asynkront, så checkInUser (som körs vid start) behöver senaste värdet via en ref
  const stepsRef = useRef(steps);
  stepsRef.current = steps;
  const {  setTodayDiet } = useTodayDietStore();
  const { setConfig } = useConfigStore();
  // "loading" tills checkInUser vet om det finns ett konto. Annars visas onboardingen
  // en kort stund för inloggade användare, och hinner de trycka Start skapas ett nytt konto.
  const [authState, setAuthState] = useState("loading");
  const [navReady, setNavReady] = useState(false);
  const { visibleConfetti, confettiNonce, setVisibleConfetti } =
    useConfettiStore();
  const [showSplash, setShowSplash] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [resumeFirstDayGuide, setResumeFirstDayGuide] = useState(false);
  const [startOnPaywall, setStartOnPaywall] = useState(false);
  // Nya konton har bara svarat på åldern; resten av profilen tas efter paywallen
  const [profilePending, setProfilePending] = useState(false);
  const unsubscribePremium = useRef<(() => void) | null>(null);
  const isPremium = usePremiumStore((s) => s.isPremium);
  const premiumLoaded = usePremiumStore((s) => s.loaded);
  const config = useConfigStore((s) => s.config);
  const hydrateUnits = useUnitsStore((s) => s.hydrateUnits);
  const hydrateDisplay = useDisplayStore((s) => s.hydrateDisplay);
  const startRevenueCat = async () => {
    if (Platform.OS !== "ios") {
      // Kudoo säljs bara på iOS. Andra plattformar får aldrig paywallen.
      usePremiumStore.getState().setPremium(true);
      return;
    }
    try {
      await initRevenueCat();
      unsubscribePremium.current?.();
      unsubscribePremium.current = subscribeToPremium((premium) =>
        usePremiumStore.getState().setPremium(premium),
      );
      // Inloggade användare synkas i checkInUser; här får det inte fördröja starten
      syncPremium().catch(() => {});
    } catch (error) {
      console.log("RevenueCat start failed:", error);
    }
  };

  const initializeApp = async () => {
    // Mixpanel måste vara initierat innan checkInUser skickar app_opened och super properties
    await initializeMixpanel();
    await startRevenueCat();
    let authStatus;
    try {
      authStatus = await checkInUser();
    } catch (error) {
      // Får inte fastna på startskärmen; visa "försök igen" i stället
      console.log("Startup check failed:", error);
      setAuthState("offline");
      return;
    }
    if (authStatus === "blocked" || authStatus === "offline") return;
    const config = await handleConfig();
    await identifyUser();
    const trackMixpanelInstall = await handleTrackMixpanelInstall();
    await scheduleFriendInviteNotificationIfDue();
    await hydrateUnits();
    await hydrateDisplay();
  };

  useEffect(() => {
    initializeApp();
    setTimeout(() => {
      setShowSplash(false);
    }, 3000);
    return () => unsubscribePremium.current?.();
  }, []);

  // ATT-frågan ställs inte vid första starten: först i andra sessionen, när onboardingen är klar
  // (se checkInUser). Meta och TikTok startas ändå direkt, utan IDFA tills användaren svarat.
  const askForTrackingRef = useRef(false);
  const trackingStartedRef = useRef(false);
  useEffect(() => {
    if (showSplash || authState === "loading" || trackingStartedRef.current) return;
    trackingStartedRef.current = true;
    const initTracking = async () => {
      await initializeMetaTracking({ askForTracking: askForTrackingRef.current });
      await initializeTikTokTracking();
    };
    initTracking();
  }, [showSplash, authState]);

  const handleSplashFinish = () => {
    setShowSplash(false);
  };




  // Dagliga påminnelser bara till den som släpps förbi paywall-spärren (provperiod, Premium,
  // grandfathered eller spärren av). Körs om när premiumstatus ändras: startad provperiod
  // schemalägger, utgången Premium tar bort.
  const notificationsAllowed =
    authState === "loggedIn" && premiumLoaded && user
      ? getPaywallGate({ config, user, isPremium, premiumLoaded }) === "allow"
      : null;
  useEffect(() => {
    if (notificationsAllowed === null) return;
    scheduleActiveUserNotifications({ allowed: notificationsAllowed }).catch((error) =>
      console.log("Could not schedule notifications:", error)
    );
    // Förbi betalväggen (t.ex. startad provperiod): inga fler påminnelser eller erbjudanden därifrån
    if (notificationsAllowed) {
      cancelPaywallNudges().catch((error) => console.log("Could not cancel paywall nudges:", error));
    }
  }, [notificationsAllowed]);

  // Tryck på en notis från betalväggen. Väntar tills inloggning och config är klara.
  const lastNotificationResponse = Notifications.useLastNotificationResponse();
  const handledNotificationId = useRef<string | null>(null);
  useEffect(() => {
    const request = lastNotificationResponse?.notification.request;
    if (!request || handledNotificationId.current === request.identifier) return;
    const data = request.content.data as any;

    // "Ge en vän en gratis månad" öppnar Friends. Den som hålls kvar på paywallen skickas inte förbi den.
    if (data?.target === FRIEND_INVITE_NOTIFICATION_TARGET) {
      if (authState !== "loggedIn" || !navReady) return;
      const gate = getPaywallGate({ config, user, isPremium, premiumLoaded });
      if (gate === "unknown") return;
      handledNotificationId.current = request.identifier;
      Notifications.clearLastNotificationResponse();
      if (gate === "paywall" || navigationRef.getCurrentRoute()?.name === "Paywall") return;
      navigationRef.navigate("FriendsScreen", { source: "notification" });
      return;
    }

    if (data?.group !== PAYWALL_NUDGE_GROUP) return;
    if (authState !== "loggedIn" || !premiumLoaded) return;
    handledNotificationId.current = request.identifier;
    Notifications.clearLastNotificationResponse();
    handlePaywallNudgeTap(data, config, isPremium);
  }, [lastNotificationResponse, authState, premiumLoaded, config, isPremium, user, navReady]);

  // Hård paywall: när spärren är på och användaren inte är premium visas bara paywallen.
  // Täcker appstart, förfallen prenumeration och försök att nå scanningen. Nya användare
  // får gå igenom första dagens guide först; guiden skickar själv vidare till paywallen.
  useEffect(() => {
    if (authState !== "loggedIn" || !navigationRef.isReady()) return;
    const gate = getPaywallGate({ config, user, isPremium, premiumLoaded });
    if (gate === "allow") return;
    let cancelled = false;
    (async () => {
      const guideStep = await AsyncStorage.getItem(FIRST_DAY_GUIDE_STEP_KEY);
      if (cancelled || guideStep === "pending") return;
      if (navigationRef.getCurrentRoute()?.name === "Paywall") return;
      navigationRef.reset({
        index: 0,
        routes: [{ name: "Paywall", params: { placement: "expired" } }],
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [authState, config, user, isPremium, premiumLoaded]);

  const handleSyncToday = useCallback(async () => {
    if (!user?.email) return;
    const points = calculatePoints(
      user?.currentWeight ?? user?.startWeight,
      user?.height ?? 0,
      currentYear - user?.birthYear,
      user?.gender ?? "Male",
      steps,
    );

    const syncedDay = await syncToday(user.email as string, steps, points);
    if (syncedDay != null) {
      setTodayProgress(syncedDay);
    }
  }, [
    user?.email,
    user?.currentWeight,
    user?.startWeight,
    user?.height,
    user?.birthYear,
    user?.gender,
    steps,
    setTodayProgress,
  ]);

  useEffect(() => {
    if (!user?.email) return;
    handleSyncToday();
  }, [user?.email, steps, handleSyncToday]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" && user?.email) {  
        handleSyncToday();
      }
    });

    return () => sub.remove();
  }, [user?.email, handleSyncToday]);
 

  const handleConfig = async () => {
    const config = await getDocument("config", "app");
    if (config) setConfig(config);
  };

  const identifyUser = async () => {
    const user = await AsyncStorage.getItem("user");
    if (!user) return;
    await identifyMixpanel(user);
  };
  

  const handleTrackMixpanelInstall = async () => {
    const mixpanelInstalled = await AsyncStorage.getItem("mixpanel_installed");
    if (mixpanelInstalled) return;
    const trackMixPanelInstall = await trackMixpanelEvent(analyticsEvents.appInstalled);
    await AsyncStorage.setItem("mixpanel_installed", "true");
  };

  const checkInUser = async () => {
    // Sparad Firebase-session (anonyma konton) läses in asynkront vid start
    await auth.authStateReady().catch(() => {});
    const underageBlocked = await AsyncStorage.getItem(UNDERAGE_BLOCKED_KEY);
    if (underageBlocked === "true") {
      setAuthState("underageBlocked");
      return "blocked";
    }

    const user = await AsyncStorage.getItem("user");

    if (!user) {
      setAuthState("unauthenticated");
      return false;
    }

    // Gamla konton saknar ofta Firebase-session; reglerna kräver inloggning
    await ensureFirebaseSession();

    // Ett nätverksfel får inte tolkas som att kontot saknas, då loggas användaren ut för gott
    const dietRef = "users/" + user + "/days/" + getDateKey() + "/foodEntries";
    let userData;
    let todayDiet;
    try {
      [userData, todayDiet] = await Promise.all([
        fetchDocument("users", user),
        getDocuments(dietRef),
      ]);
    } catch (error) {
      console.log("Could not read user document:", error);
      setAuthState("offline");
      return "offline";
    }

    if (userData) {
      userData = await claimAccountOwner(user, userData);

      // Behöver inte vänta in skrivningen innan appen visas
      updateDocument("users", user, {
        totalAppsOpen: increment(1),
        lastActiveAt: new Date(),
      }).catch((error) => console.log("Could not update app opens:", error));
      setTodayDiet(todayDiet);
      setUser(userData);
      await refreshSuperProperties(userData);
      // Skickas utan att blockera starten. Vi väntar upp till 1,5 s på att HealthKit ger stegen,
      // annars hade app_opened nästan alltid fått steps = 0 vid kallstart.
      (async () => {
        const deadline = Date.now() + 1500;
        while (stepsRef.current <= 0 && Date.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        trackMixpanelEvent(analyticsEvents.appOpened, { steps: stepsRef.current });
      })();
      trackReturnIfNeeded(userData);
      // Bara konton som skapats efter att guiden infördes har "pending"; äldre konton hoppar över den
      const guidePending =
        (await AsyncStorage.getItem(FIRST_DAY_GUIDE_STEP_KEY)) === "pending";
      setResumeFirstDayGuide(guidePending);
      setProfilePending(userData?.profilePending === true);

      // Prenumeration och config måste vara kända innan vi bestämmer startskärm,
      // annars blinkar appen upp innan paywallen
      // Med tidsgräns: ett långsamt RevenueCat får inte hålla kvar startskärmen.
      // Okänd prenumerationsstatus ger paywallen, och den släpper in när statusen kommer.
      await Promise.all([
        withTimeout(linkRevenueCatToAccount(user), 5000),
        handleConfig(),
      ]);
      const gate = getPaywallGate({
        config: useConfigStore.getState().config,
        user: userData,
        isPremium: usePremiumStore.getState().isPremium,
        premiumLoaded: usePremiumStore.getState().loaded,
      });
      setStartOnPaywall(gate !== "allow" && !guidePending);
      // ATT: andra sessionen eller senare (dokumentet läses innan totalAppsOpen räknas upp), onboardingen
      // klar och användaren släpps in i appen. Aldrig ovanpå onboardingen eller betalväggen.
      askForTrackingRef.current =
        !guidePending && gate === "allow" && Number(userData?.totalAppsOpen ?? 0) >= 1;
      setAuthState("loggedIn");
      return true;
    } else {

      await AsyncStorage.removeItem("user");
      setIsAuthenticated(false);
      setAuthState("unauthenticated");

      return false;
    }
  };

  // Visa splash screen tills auth är kollad (minst splashens egen tid)
  if (showSplash || authState === "loading") {
    return <CustomSplashScreen onFinish={handleSplashFinish} />;
  }

  // Navigera direkt till rätt destination
  return (
    <View style={{ flex: 1 }}>
      {isVisible && <Toast title={message} />}
      <ConfettiOverlay
        visible={visibleConfetti}
        burstNonce={confettiNonce}
        onComplete={() => setVisibleConfetti(false)}
      />
      <View style={{ flex: 1, backgroundColor: colors.ui.background }}>
        <SafeAreaView />
        {authState === "underageBlocked" ? (
          <UnderageBlockedScreen />
        ) : (
          <NavigationContainer ref={navigationRef} onReady={() => setNavReady(true)}>
            {authState === "loggedIn" && (
              <MainStack
                initialRouteName={
                  startOnPaywall
                    ? "Paywall"
                    : resumeFirstDayGuide
                      ? "FirstDayGuide"
                      : profilePending
                        ? "ProfileDetails"
                        : "MainNavigator"
                }
              />
            )}
            {authState === "unauthenticated" && <AuthNavigator />}
            {authState === "offline" && (
              <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 16 }}>
                <Text style={{ fontSize: 18, textAlign: "center", color: colors.text.primary }}>
                  Can't reach Kudoo right now. Check your connection.
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setAuthState("loading");
                    initializeApp();
                  }}
                  style={{ backgroundColor: colors.ui.primary, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 28 }}
                >
                  <Text style={{ color: colors.ui.white, fontSize: 17, fontWeight: "600" }}>Try again</Text>
                </TouchableOpacity>
              </View>
            )}
          </NavigationContainer>
        )}
      </View>
    </View>
  );
}
