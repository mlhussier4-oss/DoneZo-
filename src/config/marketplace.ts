/** Marketplace wording and optional per-service questions (Blueprint §4: optional, never long forms). */

export const timingOptions = [
  { value: "asap", label: "As soon as possible" },
  { value: "tomorrow", label: "Tomorrow" },
  { value: "within_3_days", label: "Within the next 3 days" },
  { value: "this_week", label: "Later this week" },
  { value: "specific_date", label: "Choose a date" },
] as const;
export type Timing = (typeof timingOptions)[number]["value"];
export const timingLabel = (t: string) => timingOptions.find((o) => o.value === t)?.label ?? t;

/**
 * `short` is how the answer is labelled for providers (e.g. "Bathrooms: 2"); `multiple` allows picking several;
 * `text` makes it a small typed answer instead of bubbles (e.g. lawn dimensions "40 x 60").
 */
export type CategoryQuestion = {
  key: string; label: string; short: string; options: string[]; multiple?: boolean;
  /** Small light-gray explanation under each choice (owner request 2026-11-21: what a standard vs. deep clean includes). */
  optionNotes?: Record<string, string>;
  text?: { placeholder: string; maxLength: number; zip?: boolean };
};

/** One or two optional quick-pick questions per service. Keys are stored in service_requests.details. */
export const categoryQuestions: Record<string, CategoryQuestion[]> = {
  "junk-removal": [{ key: "volume", label: "About how much?", short: "Amount", options: ["A few items", "Pickup-truck load", "Trailer load or more"] }],
  // Landscaping (owner request 2026-12-30; the code name stays "lawn-mowing" so history carries over).
  "lawn-mowing": [
    { key: "services", label: "What do you need? (pick all that apply)", short: "Services", multiple: true,
      options: ["Lawn mowing", "Edging and trimming", "Hedge and shrub trimming", "Leaf cleanup", "Weeding and flower beds", "Mulch or rock", "Tree trimming", "Sod or new grass", "Sprinkler repair", "Planting", "Landscape design"] },
    { key: "yard_size", label: "Yard size (mowed area)", short: "Yard", options: ["Small: under 3,000 sq ft", "Medium: 3,000–8,000 sq ft", "Large: 8,000–15,000 sq ft", "Extra large: over 15,000 sq ft (⅓ acre+)"] },
    { key: "dimensions", label: "Yard dimensions in feet, if you know them", short: "Dimensions", options: [], text: { placeholder: "e.g. 40 x 60", maxLength: 60 } },
    { key: "frequency", label: "How often?", short: "How often", options: ["One time", "Weekly", "Every 2 weeks"] },
  ],
  "pet-waste-pickup": [
    { key: "dogs", label: "How many dogs?", short: "Dogs", options: ["1", "2", "3 or more"] },
    { key: "frequency", label: "How often?", short: "How often", options: ["One time", "Weekly", "Twice a week"] },
  ],
  "pressure-washing": [{ key: "surfaces", label: "What needs washing?", short: "Surfaces", options: ["Driveway", "House siding", "Deck or patio", "Fence"], multiple: true }],
  "house-cleaning": [
    { key: "home_type", label: "Type of home", short: "Home", options: ["House", "Apartment", "Condo or townhome"] },
    { key: "size", label: "Size", short: "Size", options: ["Under 1,000 sq ft", "1,000–1,500 sq ft", "1,500–2,500 sq ft", "2,500–3,500 sq ft", "Over 3,500 sq ft"] },
    { key: "bedrooms", label: "Bedrooms", short: "Bedrooms", options: ["1", "2", "3", "4", "5+"] },
    { key: "bathrooms", label: "Bathrooms", short: "Bathrooms", options: ["1", "2", "3", "4+"] },
    { key: "rooms", label: "What needs cleaning? (pick all that apply)", short: "Clean", options: ["Whole home", "Kitchen", "Living room", "Bathrooms", "Bedrooms"], multiple: true },
    {
      key: "type", label: "Type of clean", short: "Type", options: ["Standard", "Deep clean", "Move-out"],
      optionNotes: {
        Standard: "Routine upkeep: dust, vacuum and mop floors, wipe kitchen counters and appliance fronts, clean sinks, toilets, showers and tubs, and empty the trash.",
        "Deep clean": "Everything in a standard clean, plus a top-to-bottom scrub: baseboards, doors and light switches, cabinet fronts, inside the microwave, and built-up grime and soap scum. Best for a first visit or a seasonal clean.",
        "Move-out": "A deep clean of an empty home, plus inside cabinets, drawers, closets, the fridge and the oven, so it's ready to hand over.",
      },
    },
  ],
  // Owner request 2026-12-05: few, tap-to-answer questions; photos plus size let pros price accurately.
  "turf-installation": [
    { key: "area", label: "About how big is the area?", short: "Area", options: ["Under 300 sq ft", "300–800 sq ft", "800–1,500 sq ft", "Over 1,500 sq ft"] },
    { key: "dimensions", label: "Measurements in feet, if you know them", short: "Dimensions", options: [], text: { placeholder: "e.g. 20 x 30", maxLength: 60 } },
    { key: "surface", label: "What's there now?", short: "Now", options: ["Grass", "Dirt or rock", "Old turf to remove"] },
    { key: "use", label: "What's it for? (pick all that apply)", short: "For", options: ["Yard", "Pets", "Putting green", "Play area"], multiple: true },
  ],
  // Owner request 2026-12-29: the usual painting questions, all optional and tap-to-answer.
  painting: [
    { key: "paint_where", label: "Inside or outside?", short: "Where", options: ["Interior", "Exterior", "Both"] },
    { key: "paint_surfaces", label: "What needs painting? (pick all that apply)", short: "Paint", multiple: true,
      options: ["Walls", "Ceilings", "Trim/baseboards", "Doors", "Cabinets", "Siding", "Fence or deck"] },
    // Owner request 2026-12-29: which rooms, so pros know how much interior there is.
    { key: "paint_rooms", label: "Which rooms? (inside, pick all that apply)", short: "Rooms", multiple: true,
      options: ["Whole home", "Living room", "Kitchen", "Dining room", "Bedrooms", "Bathrooms", "Hallways", "Office"] },
    { key: "paint_bedrooms", label: "How many bedrooms to paint?", short: "Bedrooms to paint", options: ["1", "2", "3", "4", "5+"] },
    { key: "paint_bathrooms", label: "How many bathrooms to paint?", short: "Bathrooms to paint", options: ["1", "2", "3", "4+"] },
    { key: "size", label: "Home size", short: "Home size", options: ["Under 1,000 sq ft", "1,000–1,500 sq ft", "1,500–2,500 sq ft", "2,500–3,500 sq ft", "Over 3,500 sq ft"] },
    { key: "paint_stories", label: "Stories (outside)", short: "Stories", options: ["1 story", "2 stories", "3+ stories"] },
    { key: "paint_supply", label: "Paint", short: "Paint supply", options: ["Painter supplies paint", "I have the paint", "Not sure yet"] },
  ],
  moving: [
    { key: "items", label: "About how many items?", short: "Items", options: ["1–5 items", "6–15 items", "16–30 items", "Whole home (30+ items)"] },
    { key: "pickup_stairs", label: "Stairs at pickup", short: "Pickup stairs", options: ["Ground floor or elevator", "1 flight", "2 flights", "3+ flights"] },
    { key: "pickup_zip", label: "Pickup ZIP code", short: "Pickup ZIP", options: [], text: { placeholder: "e.g. 78704", maxLength: 5, zip: true } },
    { key: "delivery_stairs", label: "Stairs at delivery", short: "Delivery stairs", options: ["Ground floor or elevator", "1 flight", "2 flights", "3+ flights"] },
    { key: "delivery_zip", label: "Delivery ZIP code", short: "Delivery ZIP", options: [], text: { placeholder: "e.g. 78745", maxLength: 5, zip: true } },
  ],
  "car-detailing": [
    { key: "vehicle", label: "Type of vehicle", short: "Vehicle", options: ["Car", "SUV or crossover", "Pickup truck", "Minivan or van"] },
    { key: "vehicles", label: "How many vehicles?", short: "Vehicles", options: ["1", "2", "3 or more"] },
    { key: "package", label: "What do you need?", short: "Service", options: ["Interior detail", "Exterior detail", "Both"] },
    { key: "condition", label: "How dirty is it?", short: "Condition", options: ["Light", "Average", "Very dirty (pet hair, stains)"] },
    { key: "hookups", label: "At your place, is there…", short: "At home", options: ["Water and power", "Power only", "Neither"] },
  ],
};

/** "Bathrooms: 2" style labels for a job's answers (older jobs may use keys no longer asked; those show the answer alone). */
/** Small grey example text shown under a service tile (owner request: show what "Misc / other" covers). */
export const categoryExamples: Record<string, string> = {
  "lawn-mowing": "Mowing, hedges, mulch, leaf cleanup, flower beds, sod, tree trimming and more",
  "turf-installation": "Backyards, pet areas, putting greens and replacing old grass",
  painting: "Rooms, ceilings, trim, cabinets, exterior, fences and decks",
  misc: "Snow removal, window cleaning, gutter cleaning, furniture assembly, TV mounting, holiday lights and more",
};

export function detailLines(details: Record<string, string> | null | undefined): string[] {
  const shortOf = new Map(Object.values(categoryQuestions).flat().map((q) => [q.key, q.short]));
  return Object.entries(details ?? {}).map(([k, v]) => {
    const area = k === "dimensions" ? areaFromDimensions(v) : null;
    const value = area ? `${v} (≈ ${area.toLocaleString("en-US")} sq ft)` : v;
    return shortOf.has(k) ? `${shortOf.get(k)}: ${value}` : value;
  });
}

/** "15 x 25", "15x25 ft", "15 by 25" → 375 (square feet), or null if it isn't width × length. */
export function areaFromDimensions(text: string): number | null {
  const m = text.toLowerCase().replace(/,/g, "").match(/^\s*(\d+(?:\.\d+)?)\s*(?:'|ft|feet)?\s*(?:x|×|\*|by)\s*(\d+(?:\.\d+)?)\s*(?:'|ft|feet)?\s*$/);
  if (!m) return null;
  const sq = Number(m[1]) * Number(m[2]);
  return sq > 0 && sq < 1_000_000 ? Math.round(sq) : null;
}

/** Repeat visits with the same provider (owner decision 2026-11-12). */
export const REPEAT_FREQUENCIES = [
  { value: "weekly", label: "Weekly" },
  { value: "biweekly", label: "Every 2 weeks" },
  { value: "monthly", label: "Monthly" },
] as const;
export const frequencyLabel = (f: string) => REPEAT_FREQUENCIES.find((x) => x.value === f)?.label ?? f;

export const launchAreaName = "Austin, TX";

export const paymentMethodOptions = [
  { value: "card", label: "Card (through HomeHire)" },
  { value: "cash", label: "Cash" },
  { value: "venmo", label: "Venmo" },
  { value: "cash_app", label: "Cash App" },
  { value: "check", label: "Check" },
] as const;
export const paymentMethodName = (m: string) => paymentMethodOptions.find((o) => o.value === m)?.label.replace(" (through HomeHire)", "") ?? m;

/** Save my home (owner request 2026-11-15): answers about the home itself that carry over to the next post. */
export const HOME_DETAIL_KEYS = ["home_type", "size", "bedrooms", "bathrooms", "yard_size", "dimensions"] as const;

/** Saved home answers that apply to this service's questions. */
export function homePrefill(slug: string | undefined, saved: Record<string, string> | undefined): Record<string, string> {
  if (!slug || !saved) return {};
  const keys = new Set((categoryQuestions[slug] ?? []).map((q) => q.key));
  return Object.fromEntries(Object.entries(saved).filter(([k]) => keys.has(k) && (HOME_DETAIL_KEYS as readonly string[]).includes(k)));
}
