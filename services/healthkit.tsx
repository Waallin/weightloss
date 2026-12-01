import {
  PermissionStatus,
  useHealthKitStatistics,
  usePermissions,
} from "apple-health/hooks";
import { HealthKitQuery } from "apple-health";
import { getDebugStepsOverride } from "../utils/debugScanImage";
import { localDateKey } from "../utils/streak";

export { PermissionStatus };

export const useHealthKitPermissions = () => {
  const [status, requestPermission] = usePermissions({
    read: ["stepCount"],
  });
  return { status, requestPermission };
};

export const useTodaySteps = () => {
  const { data } = useHealthKitStatistics({
    type: "stepCount",
    aggregations: ["cumulativeSum"],
    startDate: new Date(new Date().setHours(0, 0, 0, 0)),
    endDate: new Date()
  });

  const debugSteps = getDebugStepsOverride();
  if (debugSteps != null) return debugSteps;

  if (data == null || Array.isArray(data)) {
    return 0;
  }

  return data.sumQuantity ?? 0;
};
/**
 * Steg per dag bakåt i tiden från HealthKit (för vänstreaken). Ger rätt värden även för dagar
 * då appen inte öppnades. Tom lista om HealthKit inte är tillgängligt eller inte tillåtet.
 */
export const getDailySteps = async (days = 120): Promise<{ dateKey: string; steps: number }[]> => {
  try {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (days - 1));
    const result = await new HealthKitQuery()
      .type("stepCount", "statistics")
      .dateRange(start, new Date())
      .aggregations(["cumulativeSum"])
      .interval("day")
      .executeStatistics();
    const list = Array.isArray(result) ? result : [result];
    return list
      .filter((r) => r?.startDate)
      .map((r) => ({ dateKey: localDateKey(new Date(r.startDate)), steps: Math.round(r.sumQuantity ?? 0) }));
  } catch (error) {
    console.log("Could not read daily steps:", error);
    return [];
  }
};
