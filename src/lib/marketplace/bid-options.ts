// Owner decision 2026-12-29: bids and turf quote-visit offers use fixed choices only (no text boxes),
// so pros can't add phone numbers or arrange to meet outside HomeHire. The database accepts only these values.
export const BID_WINDOWS = ["morning", "afternoon", "evening", "anytime"] as const;
export type BidWindow = (typeof BID_WINDOWS)[number];
export const BID_WINDOW_LABELS: Record<BidWindow, string> = {
  morning: "Morning (8am–12pm)",
  afternoon: "Afternoon (12–5pm)",
  evening: "Evening (5–8pm)",
  anytime: "Any time that day",
};
/** How far ahead a pro can offer a day. Matches the database check. */
export const BID_MAX_DAYS_AHEAD = 60;
export const VISIT_TIMES = ["Weekday mornings", "Weekday afternoons", "Weekday evenings", "Saturdays", "Sundays"] as const;
