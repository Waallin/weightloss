/** Firestore Timestamp, { seconds }, Date, ISO-sträng eller ms → ms. Null om okänt. */
export const toMillis = (value: any): number | null => {
  if (!value) return null;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (typeof value.seconds === "number") return value.seconds * 1000;
  const ms = new Date(value).getTime();
  return Number.isNaN(ms) ? null : ms;
};
