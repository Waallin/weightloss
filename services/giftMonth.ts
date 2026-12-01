import { Share } from "react-native";
import { analyticsEvents } from "../constants/analytics";
import { externalLinks } from "../constants/links";
import { trackMixpanelEvent } from "./mixpanel";

/** Var användaren kom in till gåvovyn. */
export type GiftMonthSource = "settings";

export const GIFT_MONTH_CODE = "KUDOOFRIEND";

const buildMessage = () =>
  `I've been using Kudoo to lose weight without counting calories – here's a free month on me 🎁 ${externalLinks.giftMonthRedeem}`;

/**
 * Öppnar iOS delningsmeny med Apple-erbjudandekoden (1 gratis månad).
 * Loggar ett event per tryck: completed = true om något valdes i menyn
 * (iOS säger inte om meddelandet faktiskt skickades), false om den avbröts.
 * Returnerar completed.
 */
export const shareGiftMonth = async (source: GiftMonthSource): Promise<boolean> => {
  try {
    const result = await Share.share({ message: buildMessage() });
    const completed = result.action === Share.sharedAction;
    void trackMixpanelEvent(analyticsEvents.giftMonthShared, {
      source,
      completed,
      ...(completed && result.activityType ? { activity_type: result.activityType } : {}),
    });
    return completed;
  } catch (error) {
    console.log("Error sharing gift month:", error);
    return false;
  }
};
