import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { RouteProp, useRoute } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import * as haptics from "expo-haptics";
import { globalStyles } from "../../../constants/globalStyles";
import { colors } from "../../../constants/colors";
import { spacing } from "../../../constants/spacing";
import { typography } from "../../../constants/texts";
import { analyticsEvents } from "../../../constants/analytics";
import GoBackHeaderComponent from "../../../components/GoBackHeaderComponent";
import FriendAvatar from "../../../components/friends/FriendAvatar";
import FriendRing, { StreakChip } from "../../../components/friends/FriendRing";
import { Ionicons } from "@expo/vector-icons";
import { RootStackParamList } from "../../navigation/types";
import useFriendsStore from "../../../stores/useFriendsStore";
import useUserStore from "../../../stores/useUserStore";
import { getDailySteps, useTodaySteps } from "../../../services/healthkit";
import useHealthConnected from "../../../hooks/useHealthConnected";
import useToastStore from "../../../stores/useToastStore";
import {
  MAX_FRIENDS,
  acceptFriendRequest,
  buildStats,
  createFriendIdentity,
  lookupFriendCode,
  myUid,
  removeFriendship,
  sendFriendRequest,
  updateMyName,
  type Friendship,
} from "../../../services/friends";
import { getDays } from "../../../services/firebase";
import { ensureFirebaseSession } from "../../../services/accounts";
import { shareFriendCode } from "../../../services/friendShare";
import { trackMixpanelEvent } from "../../../services/mixpanel";
import { markFriendAddedTracked } from "../../../hooks/useFriendsSync";
import { NAME_MAX, cleanName, normalizeFriendCode } from "../../../utils/friendCode";
import { toMillis } from "../../../utils/toMillis";
import FriendSheet from "./FriendSheet";
import { buildFriendViews, formatSteps, type FriendView } from "./friendView";

const CARD = {
  backgroundColor: colors.ui.white,
  borderRadius: 24,
  padding: spacing.md,
  shadowColor: colors.goals.dark,
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.06,
  shadowRadius: 24,
  elevation: 4,
} as const;

const INPUT = {
  height: 50,
  borderRadius: 14,
  borderWidth: 1,
  borderColor: colors.ui.cardBorder,
  backgroundColor: "#FAFAFB",
  paddingHorizontal: 14,
  ...typography.bodySemiBold,
  fontSize: 17,
  color: colors.text.primary,
} as const;

const PRIVACY = "Friends see your name, today's steps and your step streak. Never your weight, food or points.";

const PrimaryButton = ({ title, onPress, busy, disabled }: { title: string; onPress: () => void; busy?: boolean; disabled?: boolean }) => (
  <TouchableOpacity
    activeOpacity={0.85}
    disabled={busy || disabled}
    onPress={onPress}
    style={{
      height: 48,
      borderRadius: 14,
      backgroundColor: disabled ? "#C9C7D6" : colors.goals.dark,
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    {busy ? (
      <ActivityIndicator color={colors.ui.white} />
    ) : (
      <Text style={{ ...typography.bodySemiBold, fontSize: 16, color: colors.ui.white }}>{title}</Text>
    )}
  </TouchableOpacity>
);

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <Text style={{ ...typography.headline, color: colors.text.primary, marginTop: spacing.sm }}>{children}</Text>
);

const daysSince = (value: any) => {
  const ms = toMillis(value);
  return ms != null ? Math.floor((Date.now() - ms) / 86_400_000) : undefined;
};

const FriendsScreen = () => {
  const route = useRoute<RouteProp<RootStackParamList, "FriendsScreen">>();
  const action = route.params?.action;
  const source = route.params?.source ?? "friends_screen";
  const { myProfile, friendships, profiles } = useFriendsStore();
  const { user } = useUserStore();
  const todaySteps = useTodaySteps();
  const { connected: healthConnected } = useHealthConnected(todaySteps);
  const { showToast } = useToastStore();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<FriendView | null>(null);
  const codeInputRef = useRef<TextInput>(null);
  const me = myUid();

  const views = useMemo(
    () => (me ? buildFriendViews(friendships, profiles, me, myProfile) : []),
    [friendships, profiles, me, myProfile],
  );
  const incoming = me ? friendships.filter((f) => f.status === "pending" && f.requestedBy !== me) : [];
  const outgoing = me ? friendships.filter((f) => f.status === "pending" && f.requestedBy === me) : [];
  const daysSinceSignup = daysSince(user?.createdAt);

  useEffect(() => {
    if (action === "code" && myProfile) setTimeout(() => codeInputRef.current?.focus(), 350);
  }, [action, !!myProfile]);

  const handleCreate = async () => {
    const clean = cleanName(name);
    if (!clean) return;
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    setBusy("create");
    try {
      await ensureFirebaseSession();
      const [days, healthDays] = await Promise.all([
        user?.email ? (getDays(user.email) as Promise<any[]>) : Promise.resolve([]),
        getDailySteps(),
      ]);
      const profile = await createFriendIdentity(
        clean,
        buildStats({ days, healthDays, stepsToday: todaySteps, stepsConnected: healthConnected }),
      );
      useFriendsStore.getState().setMyProfile(profile);
      if (action === "code") {
        setTimeout(() => codeInputRef.current?.focus(), 350);
      } else {
        // "Continue and share 🎁": dela inbjudan med gratis månad direkt
        await shareFriendCode(profile.friendCode, source);
      }
    } catch (error) {
      console.log("Could not create friend code:", error);
      Alert.alert("Couldn't create your code", "Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const handleEditName = () => {
    if (!myProfile) return;
    Alert.prompt(
      "Your name",
      "This is what friends see.",
      async (value) => {
        const clean = cleanName(value ?? "");
        if (!clean) return;
        try {
          await updateMyName(myProfile, clean);
        } catch {
          Alert.alert("Couldn't change your name", "Check your connection and try again.");
        }
      },
      "plain-text",
      myProfile.name,
    );
  };

  const handleAdd = async () => {
    if (!myProfile) return;
    const normalized = normalizeFriendCode(code);
    if (!normalized) {
      Alert.alert("Check the code", "A friend code looks like EMMA-7K3.");
      return;
    }
    if (views.length >= MAX_FRIENDS) {
      Alert.alert("That's a lot of friends", `You can have up to ${MAX_FRIENDS} friends on Kudoo.`);
      return;
    }
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    setBusy("add");
    try {
      const found = await lookupFriendCode(normalized);
      if (!found.ok) {
        Alert.alert(
          found.reason === "own_code" ? "That's your own code" : "No one has that code",
          found.reason === "own_code" ? "Share it with a friend, and ask for theirs." : "Check the code with your friend and try again.",
        );
        return;
      }
      const result = await sendFriendRequest(found, myProfile.name);
      setCode("");
      if (result === "sent") {
        void trackMixpanelEvent(analyticsEvents.friendRequestSent, { source, friends_count: views.length });
        showToast(`Request sent to ${found.name}`);
      } else if (result === "accepted") {
        await markFriendAddedTracked([me!, found.uid].sort().join("_"));
        void trackMixpanelEvent(analyticsEvents.friendAdded, {
          role: "accepter",
          friends_count: views.length + 1,
          ...(daysSinceSignup != null ? { days_since_signup: daysSinceSignup } : {}),
        });
        showToast(`You and ${found.name} are now friends`);
      } else if (result === "already_friends") {
        Alert.alert("Already friends", `You and ${found.name} are already friends.`);
      } else {
        Alert.alert("Request already sent", `Waiting for ${found.name} to accept.`);
      }
    } catch (error) {
      console.log("Could not add friend:", error);
      Alert.alert("Couldn't send the request", "Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const handleAccept = async (f: Friendship) => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    setBusy(f.id);
    try {
      await acceptFriendRequest(f.id);
      await markFriendAddedTracked(f.id);
      void trackMixpanelEvent(analyticsEvents.friendAdded, {
        role: "accepter",
        friends_count: views.length + 1,
        ...(daysSinceSignup != null ? { days_since_signup: daysSinceSignup } : {}),
      });
      showToast(`You and ${f.requesterName} are now friends`);
    } catch {
      Alert.alert("Couldn't accept", "Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const handleDecline = async (f: Friendship, label: string) => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    setBusy(f.id);
    try {
      await removeFriendship(f.id);
      showToast(label);
    } catch {
      Alert.alert("Something went wrong", "Check your connection and try again.");
    } finally {
      setBusy(null);
    }
  };

  const giftHeader = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      <View
        style={{
          width: 52,
          height: 52,
          borderRadius: 18,
          backgroundColor: "rgba(255,255,255,0.18)",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name="gift" size={26} color={colors.ui.white} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ ...typography.headline, fontSize: 20, lineHeight: 26, color: colors.ui.white }}>
          Give a friend a free month
        </Text>
        <Text style={{ ...typography.body, fontSize: 14, lineHeight: 20, color: "rgba(255,255,255,0.85)", marginTop: 2 }}>
          Their first month of Kudoo is free. Then you follow each other's steps.
        </Text>
      </View>
    </View>
  );

  const giftFinePrint = (
    <Text style={{ ...typography.small, fontSize: 12, color: "rgba(255,255,255,0.7)", textAlign: "center" }}>
      For new Kudoo users · 1 month free on the annual plan
    </Text>
  );

  const renderSetup = () => (
    <>
      <LinearGradient
        colors={[colors.ui.dietHeroGradientStart, colors.ui.dietHeroGradientEnd]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ borderRadius: 24, padding: spacing.md + 4, gap: 14 }}
      >
        {giftHeader}
      </LinearGradient>
      <View style={{ ...CARD, gap: 12 }}>
        <Text style={{ ...typography.bodySemiBold, fontSize: 16, color: colors.text.primary }}>
          What should friends call you?
        </Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Your first name"
          placeholderTextColor="#A9A6B8"
          autoFocus
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={NAME_MAX}
          returnKeyType="done"
          onSubmitEditing={handleCreate}
          style={INPUT}
        />
        <PrimaryButton
          title={action === "code" ? "Continue" : "Continue and share 🎁"}
          onPress={handleCreate}
          busy={busy === "create"}
          disabled={!cleanName(name)}
        />
        <Text style={{ ...typography.small, fontSize: 12, color: colors.goals.muted, textAlign: "center" }}>
          {PRIVACY}
        </Text>
      </View>
    </>
  );

  const renderMyCode = () => (
    <LinearGradient
      colors={[colors.ui.dietHeroGradientStart, colors.ui.dietHeroGradientEnd]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ borderRadius: 24, padding: spacing.md + 4, gap: 14 }}
    >
      {giftHeader}
      <View
        style={{
          backgroundColor: "rgba(255,255,255,0.16)",
          borderRadius: 16,
          paddingVertical: 12,
          paddingHorizontal: 14,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <View>
          <Text style={{ ...typography.captionSemiBold, letterSpacing: 0.6, textTransform: "uppercase", color: "rgba(255,255,255,0.75)" }}>
            Your friend code
          </Text>
          <Text selectable style={{ ...typography.headline, fontSize: 22, letterSpacing: 2, color: colors.ui.white }}>
            {myProfile!.friendCode}
          </Text>
        </View>
        <TouchableOpacity onPress={handleEditName} hitSlop={8} style={{ alignItems: "flex-end" }}>
          <Text style={{ ...typography.small, fontSize: 12, color: "rgba(255,255,255,0.75)" }}>Friends see you as</Text>
          <Text style={{ ...typography.bodySemiBold, fontSize: 14, color: colors.ui.white }}>
            {myProfile!.name} <Ionicons name="pencil" size={12} color={colors.ui.white} />
          </Text>
        </TouchableOpacity>
      </View>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => {
          haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
          void shareFriendCode(myProfile!.friendCode, source);
        }}
        style={{
          height: 50,
          borderRadius: 16,
          backgroundColor: colors.ui.white,
          flexDirection: "row",
          gap: 8,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name="share-outline" size={18} color={colors.ui.dietHeroGradientEnd} />
        <Text style={{ ...typography.bodySemiBold, fontSize: 16, color: colors.ui.dietHeroGradientEnd }}>
          Share invite & free month
        </Text>
      </TouchableOpacity>
      {giftFinePrint}
    </LinearGradient>
  );

  const renderAdd = () => (
    <View style={{ ...CARD, gap: 12 }}>
      <Text style={{ ...typography.bodySemiBold, fontSize: 16, color: colors.text.primary }}>Add a friend</Text>
      <TextInput
        ref={codeInputRef}
        value={code}
        onChangeText={setCode}
        placeholder="Friend code, e.g. EMMA-7K3"
        placeholderTextColor="#A9A6B8"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={12}
        returnKeyType="send"
        onSubmitEditing={handleAdd}
        style={{ ...INPUT, letterSpacing: 1 }}
      />
      <PrimaryButton title="Send request" onPress={handleAdd} busy={busy === "add"} disabled={!code.trim()} />
    </View>
  );

  const rowButton = (label: string, onPress: () => void, primary: boolean, disabled: boolean) => (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={disabled}
      onPress={onPress}
      style={{
        height: 36,
        paddingHorizontal: 14,
        borderRadius: 12,
        backgroundColor: primary ? colors.goals.eat : "#F2F2F4",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ ...typography.bodySemiBold, color: primary ? colors.ui.white : colors.text.primary }}>{label}</Text>
    </TouchableOpacity>
  );

  const renderRequests = () =>
    incoming.length + outgoing.length === 0 ? null : (
      <>
        <SectionTitle>Requests</SectionTitle>
        <View style={{ ...CARD, paddingVertical: spacing.xs }}>
          {incoming.map((f) => (
            <View key={f.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64 }}>
              <FriendAvatar name={f.requesterName} size={40} />
              <Text style={{ flex: 1, ...typography.bodySemiBold, color: colors.text.primary }} numberOfLines={1}>
                {f.requesterName}
              </Text>
              {rowButton("Decline", () => handleDecline(f, "Request declined"), false, busy === f.id)}
              {rowButton("Accept", () => handleAccept(f), true, busy === f.id)}
            </View>
          ))}
          {outgoing.map((f) => (
            <View key={f.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64 }}>
              <FriendAvatar name={f.recipientName} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={{ ...typography.bodySemiBold, color: colors.text.primary }} numberOfLines={1}>
                  {f.recipientName}
                </Text>
                <Text style={{ ...typography.small, color: colors.goals.muted }}>Waiting to accept</Text>
              </View>
              {rowButton("Cancel", () => handleDecline(f, "Request cancelled"), false, busy === f.id)}
            </View>
          ))}
        </View>
      </>
    );

  const renderFriends = () =>
    views.length === 0 ? null : (
      <>
        <SectionTitle>Friends</SectionTitle>
        <View style={{ ...CARD, paddingVertical: spacing.xs }}>
          {views.map((v, i) => (
            <TouchableOpacity
              key={v.uid}
              activeOpacity={0.7}
              onPress={() => setOpen(v)}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                minHeight: 68,
                borderBottomWidth: i === views.length - 1 ? 0 : 1,
                borderBottomColor: "#F2F2F4",
              }}
            >
              <FriendRing
                name={v.name}
                color={v.color}
                steps={v.stepsToday}
                done={v.goalDone}
                connected={v.stepsConnected}
                size={50}
                ringWidth={4}
              />
              <View style={{ flex: 1 }}>
                <Text style={{ ...typography.bodySemiBold, color: colors.text.primary }} numberOfLines={1}>
                  {v.name}
                </Text>
                <Text
                  style={{
                    ...typography.small,
                    fontSize: 13,
                    fontVariant: ["tabular-nums"],
                    color: v.goalDone ? colors.goals.move : colors.goals.muted,
                  }}
                >
                  {v.stepsConnected
                    ? `${formatSteps(v.stepsToday)} steps today${v.goalDone ? " · goal reached" : ""}`
                    : "No step tracking"}
                </Text>
              </View>
              <StreakChip days={v.streak} size="md" />
              <Ionicons name="chevron-forward" size={16} color="#C5C3D1" />
            </TouchableOpacity>
          ))}
        </View>
      </>
    );

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ ...globalStyles.scrollContainer, gap: 12 }}
        style={globalStyles.container}
      >
        <GoBackHeaderComponent title="Friends" />
        {myProfile === undefined ? (
          <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.goals.dark} />
        ) : myProfile === null ? (
          renderSetup()
        ) : (
          <>
            {renderMyCode()}
            {renderAdd()}
            {renderRequests()}
            {renderFriends()}
            <Text style={{ ...typography.small, color: colors.goals.muted, textAlign: "center", marginTop: spacing.sm }}>
              {PRIVACY}
            </Text>
          </>
        )}
      </ScrollView>
      <FriendSheet friend={open} friendsCount={views.length} onClose={() => setOpen(null)} />
    </KeyboardAvoidingView>
  );
};

export default FriendsScreen;
