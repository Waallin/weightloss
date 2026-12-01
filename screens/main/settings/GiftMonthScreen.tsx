import { Image, ScrollView, Text, View, useWindowDimensions } from "react-native";
import React, { useEffect, useState } from "react";
import { MotiView } from "moti";
import { ReduceMotion } from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import * as Haptics from "expo-haptics";
import { RouteProp, useRoute } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import GoBackHeaderComponent from "../../../components/GoBackHeaderComponent";
import PrimaryButtonComponent from "../../../components/PrimaryButtonComponent";
import SettingsSection, {
  SETTINGS_CARD_RADIUS,
  SETTINGS_ICON_SIZE,
  settingsCardShadow,
  settingsRowStyle,
} from "./components/SettingsSection";
import { globalStyles } from "../../../constants/globalStyles";
import { spacing } from "../../../constants/spacing";
import { colors } from "../../../constants/colors";
import { typography } from "../../../constants/texts";
import { analyticsEvents } from "../../../constants/analytics";
import { trackMixpanelEvent } from "../../../services/mixpanel";
import { GIFT_MONTH_CODE, shareGiftMonth } from "../../../services/giftMonth";
import { RootStackParamList } from "../../navigation/types";

type MaterialIconName = React.ComponentProps<
  typeof MaterialCommunityIcons
>["name"];

const STEPS: { icon: MaterialIconName; title: string; description: string }[] = [
  {
    icon: "share-variant-outline",
    title: "Share your link",
    description: "Send it by text, WhatsApp or anywhere",
  },
  {
    icon: "gift-outline",
    title: "Your friend taps it",
    description: "The App Store opens with the offer ready",
  },
  {
    icon: "calendar-check-outline",
    title: "First month on you",
    description: "Then the yearly plan, cancel anytime",
  },
];

const NOTCH_SIZE = 22;

const fadeIn = (delay: number) => ({
  from: { opacity: 0, translateY: 10 },
  animate: { opacity: 1, translateY: 0 },
  transition: {
    type: "timing" as const,
    duration: 450,
    delay,
    reduceMotion: ReduceMotion.Never,
  },
});

const GiftMonthScreen = () => {
  const route = useRoute<RouteProp<RootStackParamList, "GiftMonthScreen">>();
  const source = route.params?.source ?? "settings";
  const [sharing, setSharing] = useState(false);
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const heroWidth = Math.min(windowWidth * 0.72, 320);

  useEffect(() => {
    trackMixpanelEvent(analyticsEvents.giftMonthViewed, { source });
  }, [source]);

  const handleShare = async () => {
    if (sharing) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSharing(true);
    const completed = await shareGiftMonth(source);
    setSharing(false);
    if (completed) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const renderHero = () => (
    <MotiView {...fadeIn(0)} style={{ alignItems: "center", gap: spacing.sm }}>
      <Image
        source={require("../../../assets/mascot/allSet.png")}
        resizeMode="contain"
        style={{ width: heroWidth, height: heroWidth * (1100 / 1200), marginTop: -heroWidth * 0.1, marginBottom: -heroWidth * 0.18 }}
      />
      <Text
        style={{
          ...typography.screenTitle,
          fontSize: 28,
          lineHeight: 34,
          color: colors.text.primary,
          textAlign: "center",
        }}
      >
        Give a friend{"\n"}a free month
      </Text>
      <Text
        style={{
          ...typography.body,
          lineHeight: 22,
          color: colors.goals.muted,
          textAlign: "center",
          paddingHorizontal: spacing.md,
        }}
      >
        Losing weight is more fun with someone you care about. Bring them along,
        their first month of Kudoo Premium is on you.
      </Text>
    </MotiView>
  );

  const renderTicket = () => (
    <MotiView {...fadeIn(120)}>
      <LinearGradient
        colors={[colors.ui.dietHeroGradientStart, colors.ui.dietHeroGradientEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{
          borderRadius: SETTINGS_CARD_RADIUS,
          paddingVertical: spacing.lg,
          paddingHorizontal: spacing.lg,
          alignItems: "center",
          gap: 6,
          overflow: "hidden",
          ...settingsCardShadow,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            backgroundColor: "rgba(255,255,255,0.22)",
            paddingHorizontal: 12,
            paddingVertical: 5,
            borderRadius: 999,
          }}
        >
          <MaterialCommunityIcons name="gift" size={15} color={colors.ui.white} />
          <Text
            style={{
              ...typography.captionSemiBold,
              fontSize: 12,
              letterSpacing: 0.8,
              color: colors.ui.white,
            }}
          >
            1 MONTH FREE
          </Text>
        </View>
        <Text
          style={{
            ...typography.screenTitle,
            fontSize: 30,
            letterSpacing: 2,
            color: colors.ui.white,
            marginTop: 4,
          }}
        >
          {GIFT_MONTH_CODE}
        </Text>
        <Text style={{ ...typography.bodyMedium, color: colors.ui.progressCompleteTextMuted }}>
          Kudoo Premium · yearly plan
        </Text>
        {/* Biljett-hack: urklippta halvcirklar på sidorna */}
        {(["left", "right"] as const).map((side) => (
          <View
            key={side}
            style={{
              position: "absolute",
              top: "50%",
              [side]: -NOTCH_SIZE / 2,
              marginTop: -NOTCH_SIZE / 2,
              width: NOTCH_SIZE,
              height: NOTCH_SIZE,
              borderRadius: NOTCH_SIZE / 2,
              backgroundColor: colors.ui.background,
            }}
          />
        ))}
      </LinearGradient>
    </MotiView>
  );

  const renderSteps = () => (
    <SettingsSection label="How it works" delay={220}>
      {STEPS.map((step, index) => (
        <View key={step.title} style={settingsRowStyle(index === STEPS.length - 1)}>
          <View
            style={{
              width: SETTINGS_ICON_SIZE,
              height: SETTINGS_ICON_SIZE,
              borderRadius: 14,
              backgroundColor: colors.goals.eatSoft,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MaterialCommunityIcons name={step.icon} size={22} color={colors.goals.eat} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>
              {step.title}
            </Text>
            <Text style={{ ...typography.small, color: colors.goals.muted, marginTop: 2 }}>
              {step.description}
            </Text>
          </View>
        </View>
      ))}
    </SettingsSection>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.ui.background }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          ...globalStyles.scrollContainer,
          gap: spacing.lg,
          paddingBottom: spacing.lg,
        }}
        style={{ ...globalStyles.container }}
      >
        <GoBackHeaderComponent title="Gift a month" />
        {renderHero()}
        {renderTicket()}
        {renderSteps()}
        <Text
          style={{
            ...typography.small,
            color: colors.goals.muted,
            textAlign: "center",
          }}
        >
          For new Kudoo Premium subscribers. One per Apple ID.
        </Text>
      </ScrollView>
      {/* Knappen ligger fast i botten så att den alltid syns */}
      <MotiView
        {...fadeIn(320)}
        style={{
          paddingHorizontal: spacing.md,
          paddingTop: spacing.sm,
          paddingBottom: Math.max(insets.bottom, spacing.md),
          backgroundColor: colors.ui.background,
        }}
      >
        <PrimaryButtonComponent title="Share the gift 🎁" onPress={handleShare} loading={sharing} />
      </MotiView>
    </View>
  );
};

export default GiftMonthScreen;
