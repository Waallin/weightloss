import React, { useEffect, useState } from "react";
import { Alert, Text, TouchableOpacity, View } from "react-native";
import { globalStyles } from "../../constants/globalStyles";
import { colors } from "../../constants/colors";
import { spacing } from "../../constants/spacing";
import { typography } from "../../constants/texts";
import { useNavigation } from "@react-navigation/native";
import * as haptics from "expo-haptics";
import * as AppleAuthentication from "expo-apple-authentication";
import useUserStore from "../../stores/useUserStore";
import { getDocuments } from "../../services/firebase";
import { signOut } from "firebase/auth";
import { auth } from "../../services/firebaseConfig";
import { refreshSuperProperties } from "../../services/tracking";
import PrimaryButtonComponent from "../../components/PrimaryButtonComponent";
import { restoreFromApple } from "../../services/accounts";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { identifyMixpanel, trackMixpanelEvent } from "../../services/mixpanel";
import { linkRevenueCatToAccount } from "../../services/premiumSync";
import { analyticsEvents } from "../../constants/analytics";
import { FIRST_DAY_GUIDE_STEP_KEY } from "../main/home/FirstDayGuideScreen";
import { getDateKey } from "../../utils/dateUtils";
import useTodayDietStore from "../../stores/useTodayDietStore";

/**
 * "Already have an account? Sign in" från välkomstskärmen: återställer ett konto med Apple-ID
 * efter ominstallation eller ny telefon. Nya konton skapas i onboardingen (services/createAccount.ts).
 */
const AuthScreen = () => {
  const [busy, setBusy] = useState(false);
  const navigation = useNavigation<any>();
  const { setUser } = useUserStore();
  const { setTodayDiet } = useTodayDietStore();

  useEffect(() => {
    trackMixpanelEvent(analyticsEvents.authViewed);
  }, []);

  const handleRestore = async () => {
    if (busy) return;
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    trackMixpanelEvent(analyticsEvents.appleLoginTapped);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
      });
      if (!credential.identityToken) {
        trackMixpanelEvent(analyticsEvents.appleLoginFailed);
        return;
      }
      setBusy(true);
      const restored = await restoreFromApple(credential.identityToken);
      if (!restored) {
        await signOut(auth); // Annars återanvänds Apple-sessionen när ett nytt konto skapas
        Alert.alert("No account found", "We couldn't find an account for this Apple ID. Go back to create a new one.");
        return;
      }
      await AsyncStorage.setItem("user", restored.docId);
      await AsyncStorage.setItem(FIRST_DAY_GUIDE_STEP_KEY, "done");
      setUser(restored.user);
      setTodayDiet(
        await getDocuments(`users/${restored.docId}/days/${getDateKey()}/foodEntries`),
      );
      await identifyMixpanel(restored.docId);
      await linkRevenueCatToAccount(restored.docId);
      await refreshSuperProperties(restored.user);
      navigation.reset({ index: 0, routes: [{ name: "MainStack" }] });
    } catch (e: any) {
      if (e?.code === "ERR_REQUEST_CANCELED") {
        trackMixpanelEvent(analyticsEvents.appleLoginCanceled);
      } else {
        trackMixpanelEvent(analyticsEvents.appleLoginFailed);
        Alert.alert("Sign in failed", "Couldn't verify your Apple ID. Try again.");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={globalStyles.container}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: spacing.sm }}>
        <Text style={{ ...typography.screenTitle, color: colors.text.primary, textAlign: "center" }}>
          Welcome back
        </Text>
        <Text style={{ ...typography.bodyMedium, color: colors.text.secondary, textAlign: "center" }}>
          Sign in with the Apple ID you used before.
        </Text>
      </View>
      <View style={{ paddingBottom: spacing.ctaButtonBottomPadding, gap: spacing.sm }}>
        <PrimaryButtonComponent title="Sign in with Apple" onPress={handleRestore} loading={busy} />
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => navigation.goBack()}
          style={{ height: 44, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={{ ...typography.cardTitle, color: colors.text.secondary }}>Back</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default AuthScreen;
