import { Share } from "react-native";
import { analyticsEvents } from "../constants/analytics";
import { externalLinks } from "../constants/links";
import { trackMixpanelEvent } from "./mixpanel";

/** Var användaren kom in till vänflödet. */
export type FriendShareSource = "home_empty" | "home_row" | "friends_screen" | "settings" | "notification";

export const friendInviteMessage = (code: string) =>
  `Let's do Kudoo together 🔥 Add me with my friend code ${code}. ` +
  `New to Kudoo? Your first month is free: ${externalLinks.giftMonthRedeem}`;

/**
 * Öppnar iOS delningsmeny med vänkoden och länken till en gratis månad (KUDOOFRIEND).
 * completed = något valdes i menyn (iOS säger inte om meddelandet faktiskt skickades).
 */
export const shareFriendCode = async (code: string, source: FriendShareSource): Promise<boolean> => {
  try {
    const result = await Share.share({ message: friendInviteMessage(code) });
    const completed = result.action === Share.sharedAction;
    void trackMixpanelEvent(analyticsEvents.friendCodeShared, {
      source,
      completed,
      ...(completed && result.activityType ? { activity_type: result.activityType } : {}),
    });
    return completed;
  } catch (error) {
    console.log("Error sharing friend code:", error);
    return false;
  }
};
