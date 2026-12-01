import React, { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import * as haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { NavigationProp, useNavigation } from "@react-navigation/native";
import { colors } from "../../../../constants/colors";
import { spacing } from "../../../../constants/spacing";
import { typography } from "../../../../constants/texts";
import { analyticsEvents } from "../../../../constants/analytics";
import { trackMixpanelEvent } from "../../../../services/mixpanel";
import { GIFT_MONTH_SHARED_KEY } from "../../../../services/giftMonth";
import PrimaryButtonComponent from "../../../../components/PrimaryButtonComponent";
import { RootStackParamList } from "../../../navigation/types";

const DISMISSED_KEY = "giftMonth:homeCardDismissedAt";

/**
 * Ingång till gåvovyn på hemskärmen, i samma stil som "Save your progress".
 * Visas när användaren kommit igång (eligible) och försvinner för gott när
 * den stängs eller när användaren har delat gåvan.
 */
const GiftMonthCard = ({ eligible }: { eligible: boolean }) => {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const [hidden, setHidden] = useState(true);

  const show = eligible && !hidden;

  useEffect(() => {
    Promise.all([AsyncStorage.getItem(DISMISSED_KEY), AsyncStorage.getItem(GIFT_MONTH_SHARED_KEY)])
      .then(([dismissedAt, sharedAt]) => setHidden(!!dismissedAt || !!sharedAt))
      .catch(() => setHidden(false));
  }, []);

  useEffect(() => {
    if (show) trackMixpanelEvent(analyticsEvents.giftMonthCardViewed);
  }, [show]);

  if (!show) return null;

  const handleDismiss = async () => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    trackMixpanelEvent(analyticsEvents.giftMonthCardDismissed);
    setHidden(true);
    await AsyncStorage.setItem(DISMISSED_KEY, String(Date.now())).catch(() => {});
  };

  const handleOpen = () => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    navigation.navigate("GiftMonthScreen", { source: "home" });
  };

  return (
    <View
      style={{
        backgroundColor: colors.ui.white,
        borderRadius: 24,
        padding: spacing.md,
        gap: 12,
        shadowColor: colors.goals.dark,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.06,
        shadowRadius: 24,
        elevation: 4,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: colors.goals.eatSoft,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="gift-outline" size={22} color={colors.goals.eat} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ ...typography.bodySemiBold, fontSize: 16, color: colors.text.primary }}>
            Give a free month 🎁
          </Text>
          <Text style={{ ...typography.body, fontSize: 14, color: colors.goals.muted, marginTop: 2 }}>
            Losing weight is more fun together. Give a friend their first month free.
          </Text>
        </View>
      </View>
      <PrimaryButtonComponent title="Share the gift" onPress={handleOpen} />
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={handleDismiss}
        style={{ height: 36, alignItems: "center", justifyContent: "center" }}
      >
        <Text style={{ ...typography.cardTitle, color: colors.goals.muted }}>Not now</Text>
      </TouchableOpacity>
    </View>
  );
};

export default GiftMonthCard;
