import React, { useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { NavigationProp, useNavigation } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { MotiView } from "moti";
import { ReduceMotion } from "react-native-reanimated";
import * as haptics from "expo-haptics";
import { colors } from "../../../../constants/colors";
import { spacing } from "../../../../constants/spacing";
import { typography } from "../../../../constants/texts";
import { analyticsEvents } from "../../../../constants/analytics";
import { RootStackParamList } from "../../../navigation/types";
import FriendRing, { FLAME, FLAME_SOFT, StreakChip } from "../../../../components/friends/FriendRing";
import useFriendsStore from "../../../../stores/useFriendsStore";
import { myUid } from "../../../../services/friends";
import { shareFriendCode } from "../../../../services/friendShare";
import { trackMixpanelEvent } from "../../../../services/mixpanel";
import { AVATAR_COLORS, distinctColors } from "../../../../utils/friendCode";
import { STREAK_STEP_GOAL } from "../../../../utils/streak";
import FriendSheet from "../../friends/FriendSheet";
import { bestJoint, buildFriendViews, formatSteps, shortSteps, type FriendView } from "../../friends/friendView";

const CARD_RADIUS = 24;
const cardStyle = {
  backgroundColor: colors.ui.white,
  borderRadius: CARD_RADIUS,
  shadowColor: colors.goals.dark,
  shadowOffset: { width: 0, height: 8 },
  shadowOpacity: 0.06,
  shadowRadius: 24,
  elevation: 4,
};

const TILE_WIDTH = 74;
const INVITE_CARD_DISMISS_KEY = "friends:inviteCardDismissed";
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
const RING = 64;

type Target = "friend" | "invite" | "see_all" | "have_code" | "request";

/** En person i raden: stegring, namn, dagens steg och streak. */
const Tile = ({
  name,
  color,
  steps,
  done,
  connected,
  streak,
  showStreakRow,
}: {
  name: string;
  color?: string;
  steps: number;
  done: boolean;
  connected: boolean;
  streak: number;
  /** Reservera plats för streak-chippet (bara när någon i raden har en streak) */
  showStreakRow: boolean;
}) => (
  <View style={{ width: TILE_WIDTH, alignItems: "center" }}>
    <FriendRing name={name} color={color} steps={steps} done={done} connected={connected} size={RING} />
    <Text
      numberOfLines={1}
      style={{ ...typography.bodySemiBold, fontSize: 13, color: colors.text.primary, marginTop: 8 }}
    >
      {name}
    </Text>
    <Text
      style={{
        ...typography.small,
        fontSize: 12,
        fontVariant: ["tabular-nums"],
        color: done ? colors.goals.move : connected ? colors.goals.muted : "#B5B2C4",
        marginTop: 1,
      }}
    >
      {connected ? `${shortSteps(steps)} steps` : "No steps"}
    </Text>
    {showStreakRow ? (
      <View style={{ height: 22, justifyContent: "center", marginTop: 4 }}>
        <StreakChip days={streak} />
      </View>
    ) : null}
  </View>
);

/** Vännerna på hemskärmen: stegringar och steg-streak, eller ett inbjudningskort utan vänner. */
const FriendsRow = () => {
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const { myProfile, friendships, profiles } = useFriendsStore();
  const [open, setOpen] = useState<FriendView | null>(null);
  const [cardHidden, setCardHidden] = useState(true);
  const me = myUid();

  // Inbjudningskortet kan kryssas bort: första gången i 14 dagar, andra gången för gott.
  useEffect(() => {
    AsyncStorage.getItem(INVITE_CARD_DISMISS_KEY)
      .then((raw) => {
        const state = raw ? (JSON.parse(raw) as { at: number; count: number }) : null;
        if (!state) return setCardHidden(false);
        setCardHidden(state.count >= 2 || Date.now() - state.at < SNOOZE_MS);
      })
      .catch(() => setCardHidden(false));
  }, []);

  const dismissCard = async () => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    setCardHidden(true);
    try {
      const raw = await AsyncStorage.getItem(INVITE_CARD_DISMISS_KEY);
      const count = (raw ? (JSON.parse(raw) as { count: number }).count : 0) + 1;
      await AsyncStorage.setItem(INVITE_CARD_DISMISS_KEY, JSON.stringify({ at: Date.now(), count }));
      void trackMixpanelEvent(analyticsEvents.friendsCardDismissed, { times: count });
    } catch {}
  };

  const views = useMemo(
    () => (me ? buildFriendViews(friendships, profiles, me, myProfile) : []),
    [friendships, profiles, me, myProfile],
  );
  const incoming = me ? friendships.filter((f) => f.status === "pending" && f.requestedBy !== me) : [];
  const outgoing = me ? friendships.filter((f) => f.status === "pending" && f.requestedBy === me) : [];
  const joint = bestJoint(views);
  const showStreakRow = views.some((v) => v.streak > 0);
  const tileColors = useMemo(
    () =>
      distinctColors(views.map((v) => ({ uid: v.uid, color: v.color }))),
    [views],
  );

  if (!me || myProfile === undefined) return null;

  const tapped = (target: Target) => {
    haptics.impactAsync(haptics.ImpactFeedbackStyle.Light);
    void trackMixpanelEvent(analyticsEvents.friendsRowTapped, { target, friends_count: views.length });
  };

  const invite = (source: "home_empty" | "home_row") => {
    tapped("invite");
    if (myProfile) void shareFriendCode(myProfile.friendCode, source);
    else navigation.navigate("FriendsScreen", { action: "invite", source });
  };

  const requestChip = incoming.length > 0 && (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => {
        tapped("request");
        navigation.navigate("FriendsScreen", undefined);
      }}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        backgroundColor: colors.goals.moveSoft,
        borderRadius: 16,
        paddingVertical: 10,
        paddingHorizontal: 12,
      }}
    >
      <View
        style={{
          width: 28,
          height: 28,
          borderRadius: 14,
          backgroundColor: colors.goals.move,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Ionicons name="person-add" size={14} color={colors.ui.white} />
      </View>
      <Text style={{ flex: 1, ...typography.bodySemiBold, fontSize: 14, color: colors.goals.dark }} numberOfLines={1}>
        {incoming.length === 1
          ? `${incoming[0].requesterName} wants to be friends`
          : `${incoming.length} friend requests`}
      </Text>
      <Text style={{ ...typography.bodySemiBold, fontSize: 14, color: colors.goals.move }}>Review</Text>
    </TouchableOpacity>
  );

  // ---------- Inga vänner än ----------
  if (views.length === 0) {
    // Bortkryssat: visas bara igen om någon skickar en förfrågan (vänner finns kvar i Inställningar)
    if (cardHidden && incoming.length === 0) return null;
    return (
      <View style={{ ...cardStyle, padding: spacing.md + 2, gap: 14 }}>
        <TouchableOpacity
          accessibilityLabel="Hide"
          hitSlop={12}
          onPress={dismissCard}
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            zIndex: 2,
            width: 28,
            height: 28,
            borderRadius: 14,
            backgroundColor: "#F2F2F4",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="close" size={16} color={colors.goals.muted} />
        </TouchableOpacity>
        {requestChip}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
          <View style={{ flexDirection: "row", width: 88, height: 44 }}>
            {[AVATAR_COLORS[0], AVATAR_COLORS[1], null].map((c, i) => (
              <View
                key={i}
                style={{
                  position: "absolute",
                  left: i * 22,
                  width: 44,
                  height: 44,
                  borderRadius: 22,
                  borderWidth: 3,
                  borderColor: colors.ui.white,
                  backgroundColor: c ?? colors.goals.moveSoft,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {c ? (
                  <Ionicons name="walk" size={20} color={colors.ui.white} />
                ) : (
                  <Ionicons name="add" size={22} color={colors.goals.move} />
                )}
              </View>
            ))}
          </View>
          <View style={{ flex: 1, paddingRight: 22 }}>
            <Text style={{ ...typography.bodySemiBold, fontSize: 16, color: colors.text.primary }}>
              Follow each other's steps
            </Text>
            <Text style={{ ...typography.body, fontSize: 14, lineHeight: 20, color: colors.goals.muted, marginTop: 2 }}>
              {outgoing.length > 0
                ? `Waiting for ${outgoing[0].recipientName} to accept.`
                : "Invite a friend, see each other's steps every day and push each other to 5,000."}
            </Text>
          </View>
        </View>
        {outgoing.length === 0 ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              backgroundColor: colors.goals.eatSoft,
              borderRadius: 14,
              paddingVertical: 10,
              paddingHorizontal: 12,
            }}
          >
            <Ionicons name="gift" size={18} color={colors.goals.eat} />
            <Text style={{ flex: 1, ...typography.bodyMedium, fontSize: 14, lineHeight: 19, color: colors.goals.eatSoftText }}>
              New to Kudoo? <Text style={{ fontFamily: typography.bodySemiBold.fontFamily }}>Their first month is free</Text>
            </Text>
          </View>
        ) : null}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => invite("home_empty")}
          style={{
            height: 50,
            borderRadius: 16,
            backgroundColor: colors.goals.dark,
            flexDirection: "row",
            gap: 8,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Ionicons name="person-add-outline" size={18} color={colors.ui.white} />
          <Text style={{ ...typography.bodySemiBold, fontSize: 16, color: colors.ui.white }}>Invite a friend</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.7}
          onPress={() => {
            tapped("have_code");
            navigation.navigate("FriendsScreen", { action: "code", source: "home_empty" });
          }}
          style={{ height: 28, alignItems: "center", justifyContent: "center" }}
        >
          <Text style={{ ...typography.bodySemiBold, fontSize: 14, color: colors.goals.muted }}>I have a friend code</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // ---------- Med vänner ----------
  return (
    <View style={{ ...cardStyle, paddingTop: 18, paddingBottom: spacing.md, gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", paddingHorizontal: 20 }}>
        <View>
          <Text style={{ ...typography.cardTitle, color: colors.text.primary }}>Friends</Text>
          <Text style={{ ...typography.small, fontSize: 13, color: colors.goals.muted, marginTop: 1 }}>
            Steps today · goal {formatSteps(STREAK_STEP_GOAL)}
          </Text>
        </View>
        <TouchableOpacity
          hitSlop={10}
          onPress={() => {
            tapped("see_all");
            navigation.navigate("FriendsScreen", undefined);
          }}
          style={{ flexDirection: "row", alignItems: "center", gap: 2, paddingTop: 2 }}
        >
          <Text style={{ ...typography.bodySemiBold, fontSize: 14, color: colors.goals.move }}>See all</Text>
          <Ionicons name="chevron-forward" size={15} color={colors.goals.move} />
        </TouchableOpacity>
      </View>

      {requestChip ? <View style={{ paddingHorizontal: spacing.md }}>{requestChip}</View> : null}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 12, gap: 6 }}
      >
        {views.map((v, i) => (
          <MotiView
            key={v.uid}
            from={{ opacity: 0, translateY: 6 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: "timing", duration: 350, delay: 60 * i, reduceMotion: ReduceMotion.Never }}
          >
            <TouchableOpacity
              activeOpacity={0.75}
              accessibilityLabel={`${v.name}, ${v.stepsToday} steps today, ${v.streak} day step streak`}
              onPress={() => {
                tapped("friend");
                setOpen({ ...v, color: tileColors[v.uid] });
              }}
            >
              <Tile
                name={v.name}
                color={tileColors[v.uid]}
                showStreakRow={showStreakRow}
                steps={v.stepsToday}
                done={v.goalDone}
                connected={v.stepsConnected}
                streak={v.streak}
              />
            </TouchableOpacity>
          </MotiView>
        ))}
        <TouchableOpacity
          activeOpacity={0.75}
          accessibilityLabel="Invite a friend"
          onPress={() => invite("home_row")}
          style={{ width: TILE_WIDTH, alignItems: "center" }}
        >
          <View
            style={{
              width: RING,
              height: RING,
              borderRadius: RING / 2,
              borderWidth: 2,
              borderStyle: "dashed",
              borderColor: colors.goals.moveSoftBorder,
              backgroundColor: "#FAF9FF",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="add" size={26} color={colors.goals.move} />
          </View>
          <Text style={{ ...typography.bodySemiBold, fontSize: 13, color: colors.goals.move, marginTop: 8 }}>Invite</Text>
        </TouchableOpacity>
      </ScrollView>

      {joint ? (
        <View
          style={{
            marginHorizontal: spacing.md,
            flexDirection: "row",
            alignItems: "center",
            gap: 10,
            backgroundColor: FLAME_SOFT,
            borderRadius: 16,
            paddingVertical: 10,
            paddingHorizontal: 12,
          }}
        >
          <Ionicons name="flame" size={18} color={FLAME} />
          <Text style={{ flex: 1, ...typography.bodyMedium, fontSize: 14, lineHeight: 19, color: "#7A3A0A" }}>
            You and {joint.name} have both hit {formatSteps(STREAK_STEP_GOAL)} steps{" "}
            <Text style={{ fontFamily: typography.bodySemiBold.fontFamily }}>{joint.joint} days in a row</Text>
          </Text>
        </View>
      ) : null}

      <FriendSheet friend={open} friendsCount={views.length} onClose={() => setOpen(null)} />
    </View>
  );
};

export default FriendsRow;
