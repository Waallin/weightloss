import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import React, { useEffect, useState } from "react";
import { MotiView } from "moti";
import { ReduceMotion } from "react-native-reanimated";
import MaterialCommunityIcons from "@expo/vector-icons/MaterialCommunityIcons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useNavigation } from "@react-navigation/native";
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
import {
  FEEDBACK_EMAIL_MAX_LENGTH,
  FEEDBACK_MAX_LENGTH,
  FEEDBACK_MIN_LENGTH,
  type FeedbackType,
  isValidEmail,
  submitFeedback,
} from "../../../services/feedback";
import useUserStore from "../../../stores/useUserStore";
import usePremiumStore from "../../../stores/usePremiumStore";

type MaterialIconName = React.ComponentProps<
  typeof MaterialCommunityIcons
>["name"];

const TYPES: { key: FeedbackType; label: string; icon: MaterialIconName; placeholder: string }[] = [
  {
    key: "bug",
    label: "Bug",
    icon: "bug-outline",
    placeholder: "What happened? What did you expect to happen?",
  },
  {
    key: "idea",
    label: "Idea",
    icon: "lightbulb-on-outline",
    placeholder: "What would make Kudoo better for you?",
  },
  {
    key: "other",
    label: "Other",
    icon: "dots-horizontal",
    placeholder: "Tell us what's on your mind",
  },
];

const FeedbackScreen = () => {
  const navigation = useNavigation();
  const { user } = useUserStore();
  const [type, setType] = useState<FeedbackType | null>(null);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState<string>(user?.appleEmail ?? "");
  const [screenshotUri, setScreenshotUri] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    trackMixpanelEvent(analyticsEvents.feedbackViewed);
  }, []);

  const trimmedLength = message.trim().length;
  const emailOk = email.trim() === "" || isValidEmail(email);
  const canSend =
    !!type && trimmedLength >= FEEDBACK_MIN_LENGTH && emailOk && !sending;

  const placeholder =
    TYPES.find((t) => t.key === type)?.placeholder ??
    "Pick a type above, then tell us more";

  const pickScreenshot = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.6,
        allowsEditing: false,
        // Ger en JPEG i stället för HEIC/originalformat, det vi laddar upp som image/jpeg
        preferredAssetRepresentationMode:
          ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
      });
      if (!result.canceled && result.assets?.[0]?.uri) {
        setScreenshotUri(result.assets[0].uri);
      }
    } catch (error) {
      console.log("Image picker failed:", error);
      Alert.alert("Couldn't open your photos", "Check that Kudoo has access to Photos in Settings.");
    }
  };

  const handleSend = async () => {
    if (!canSend || !type) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setSending(true);
    try {
      const result = await submitFeedback({
        type,
        message,
        email,
        userId: user?.email ?? null,
        screenshotUri,
      });
      trackMixpanelEvent(analyticsEvents.feedbackSubmitted, {
        type,
        has_screenshot: result.hasScreenshot,
        screenshot_failed: result.screenshotFailed,
        has_email: email.trim() !== "",
        message_length: trimmedLength,
        is_premium: usePremiumStore.getState().isPremium,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSent(true);
    } catch (error) {
      console.log("Feedback submit failed:", error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("Couldn't send", "Check your connection and try again.");
    } finally {
      setSending(false);
    }
  };

  const renderTypePicker = () => (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      {TYPES.map((t) => {
        const selected = t.key === type;
        return (
          <TouchableOpacity
            key={t.key}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => {
              Haptics.selectionAsync();
              setType(t.key);
            }}
            style={{
              flex: 1,
              alignItems: "center",
              gap: 6,
              paddingVertical: 14,
              borderRadius: 18,
              backgroundColor: selected ? colors.goals.eatSoft : colors.ui.white,
              borderWidth: 1.5,
              borderColor: selected ? colors.goals.eat : colors.ui.cardBorder,
            }}
          >
            <MaterialCommunityIcons
              name={t.icon}
              size={24}
              color={selected ? colors.goals.eat : colors.goals.muted}
            />
            <Text
              style={{
                ...typography.cardTitle,
                fontSize: 15,
                color: selected ? colors.goals.eatSoftText : colors.text.primary,
              }}
            >
              {t.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const renderMessage = () => (
    <View
      style={{
        backgroundColor: colors.ui.white,
        borderRadius: SETTINGS_CARD_RADIUS,
        padding: spacing.md,
        ...settingsCardShadow,
      }}
    >
      <TextInput
        value={message}
        onChangeText={setMessage}
        placeholder={placeholder}
        placeholderTextColor={colors.goals.dotEmpty}
        multiline
        maxLength={FEEDBACK_MAX_LENGTH}
        textAlignVertical="top"
        accessibilityLabel="Message"
        style={{
          ...typography.body,
          minHeight: 140,
          color: colors.text.primary,
          padding: 0,
        }}
      />
      <Text
        style={{
          ...typography.small,
          color:
            trimmedLength > 0 && trimmedLength < FEEDBACK_MIN_LENGTH
              ? colors.goals.over
              : colors.goals.muted,
          textAlign: "right",
          marginTop: spacing.sm,
        }}
      >
        {trimmedLength > 0 && trimmedLength < FEEDBACK_MIN_LENGTH
          ? `At least ${FEEDBACK_MIN_LENGTH} characters · `
          : ""}
        {message.length}/{FEEDBACK_MAX_LENGTH}
      </Text>
    </View>
  );

  const renderIcon = (icon: MaterialIconName) => (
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
      <MaterialCommunityIcons name={icon} size={22} color={colors.goals.eat} />
    </View>
  );

  const renderExtras = () => (
    <SettingsSection label="Optional" delay={60}>
      <TouchableOpacity
        activeOpacity={0.7}
        onPress={pickScreenshot}
        style={settingsRowStyle(false)}
      >
        {renderIcon("image-outline")}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>
            {screenshotUri ? "Screenshot attached" : "Attach screenshot"}
          </Text>
          <Text style={{ ...typography.small, color: colors.goals.muted, marginTop: 2 }}>
            {screenshotUri ? "Tap to choose another" : "Helps us see what you see"}
          </Text>
        </View>
        {screenshotUri ? (
          <View>
            <Image
              source={{ uri: screenshotUri }}
              style={{ width: 44, height: 44, borderRadius: 10 }}
            />
            <TouchableOpacity
              accessibilityLabel="Remove screenshot"
              hitSlop={10}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setScreenshotUri(null);
              }}
              style={{
                position: "absolute",
                top: -6,
                right: -6,
                width: 20,
                height: 20,
                borderRadius: 10,
                backgroundColor: colors.text.primary,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <MaterialCommunityIcons name="close" size={13} color={colors.ui.white} />
            </TouchableOpacity>
          </View>
        ) : (
          <MaterialCommunityIcons name="plus" size={22} color={colors.goals.dotEmpty} />
        )}
      </TouchableOpacity>
      <View style={settingsRowStyle(true)}>
        {renderIcon("email-outline")}
        <View style={{ flex: 1, minWidth: 0 }}>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email, if you want a reply"
            placeholderTextColor={colors.goals.dotEmpty}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            maxLength={FEEDBACK_EMAIL_MAX_LENGTH}
            accessibilityLabel="Email"
            style={{
              ...typography.cardTitle,
              color: colors.text.primary,
              padding: 0,
            }}
          />
          {!emailOk ? (
            <Text style={{ ...typography.small, color: colors.goals.over, marginTop: 2 }}>
              That doesn't look like an email address
            </Text>
          ) : null}
        </View>
      </View>
    </SettingsSection>
  );

  const renderThanks = () => (
    <MotiView
      from={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "timing", duration: 380, reduceMotion: ReduceMotion.Never }}
      style={{
        alignItems: "center",
        gap: spacing.md,
        backgroundColor: colors.ui.white,
        borderRadius: SETTINGS_CARD_RADIUS,
        padding: spacing.lg,
        ...settingsCardShadow,
      }}
    >
      <View
        style={{
          width: 72,
          height: 72,
          borderRadius: 36,
          backgroundColor: colors.goals.eatSoft,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <MaterialCommunityIcons name="check" size={40} color={colors.goals.eat} />
      </View>
      <Text style={{ ...typography.sectionTitle, color: colors.text.primary, textAlign: "center" }}>
        Thanks!
      </Text>
      <Text style={{ ...typography.body, color: colors.goals.muted, textAlign: "center" }}>
        We read every message.
        {email.trim() ? " We'll get back to you by email if we need more details." : ""}
      </Text>
      <PrimaryButtonComponent title="Done" onPress={() => navigation.goBack()} />
    </MotiView>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.ui.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          ...globalStyles.scrollContainer,
          gap: spacing.lg,
        }}
        style={{ ...globalStyles.container }}
      >
        <GoBackHeaderComponent title="Feedback" />
        {sent ? (
          renderThanks()
        ) : (
          <>
            <View style={{ gap: spacing.md }}>
              <Text style={{ ...typography.body, color: colors.goals.muted, textAlign: "center" }}>
                Found a bug or have an idea? Tell us, we read everything.
              </Text>
              {renderTypePicker()}
              {renderMessage()}
            </View>
            {renderExtras()}
            <PrimaryButtonComponent
              title="Send"
              onPress={handleSend}
              loading={sending}
              disabled={!canSend}
              backgroundColor={canSend || sending ? colors.ui.primary : colors.goals.dotEmpty}
            />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export default FeedbackScreen;
