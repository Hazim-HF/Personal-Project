import { type Transaction, type TaxClaim } from "@/lib/api";

// Malaysian income tax reliefs, rebates and the resident tax bands.
//
// Limits for YA 2026 come from HASiL's e-Newsletter Edition 3/2026 ("Make the
// most of your tax reliefs for year of assessment 2026"); eligibility and
// documents follow Public Ruling No. 5/2026. The resident tax bands have been
// the same since YA 2024. When LHDN publishes a later year's list, add it to
// RELIEFS_BY_YEAR; until then later years show the latest known limits.

export type ReliefGroup = "family" | "health" | "lifestyle" | "savings" | "rebates";

export const GROUPS: { id: ReliefGroup; label: string }[] = [
  { id: "family", label: "You & family" },
  { id: "health", label: "Health" },
  { id: "lifestyle", label: "Learning & lifestyle" },
  { id: "savings", label: "Savings, insurance & home" },
  { id: "rebates", label: "Rebates & donations" },
];

export type ReliefPart = { key: string; label: string; cap?: number };

export type Relief = {
  key: string;
  label: string;
  group: ReliefGroup;
  // Most that counts for the year; null when there's no fixed limit.
  cap: number | null;
  // The limit applies to each claim (one claim per child).
  perPerson?: boolean;
  // Given to everyone, no claim needed.
  automatic?: boolean;
  // relief: taken off income. rebate: taken off the tax itself.
  // deduction: taken off income, limited to 10% of it.
  kind: "relief" | "rebate" | "deduction";
  who: string;
  covers: string;
  parts?: ReliefPart[];
  // Shown even with nothing claimed; the rest sit behind "more reliefs".
  common?: boolean;
  isNew?: boolean;
};

const RELIEFS_2026: Relief[] = [
  {
    key: "SELF",
    label: "Self and dependant relatives",
    group: "family",
    cap: 9000,
    automatic: true,
    kind: "relief",
    who: "You",
    covers: "Every resident individual gets this; nothing to claim.",
    common: true,
  },
  {
    key: "PARENTS",
    label: "Parents and grandparents",
    group: "family",
    cap: 8000,
    kind: "relief",
    who: "Your parents or grandparents",
    covers: "Medical treatment, dental treatment, special needs and caregiver costs. A complete medical check-up, including vaccination, counts up to RM 1,000.",
    parts: [
      { key: "TREATMENT", label: "Medical, dental, special needs or carer" },
      { key: "CHECKUP", label: "Complete check-up incl. vaccination", cap: 1000 },
    ],
    common: true,
  },
  {
    key: "SPOUSE",
    label: "Spouse or alimony",
    group: "family",
    cap: 4000,
    kind: "relief",
    who: "Your wife or husband",
    covers: "A spouse with no income or who files jointly, or alimony paid to a former wife.",
  },
  {
    key: "DISABLED_SPOUSE",
    label: "Disabled spouse",
    group: "family",
    cap: 6000,
    kind: "relief",
    who: "Your wife or husband",
    covers: "On top of the spouse relief, for a spouse registered as disabled.",
  },
  {
    key: "CHILD_UNDER_18",
    label: "Child under 18",
    group: "family",
    cap: 2000,
    perPerson: true,
    kind: "relief",
    who: "Each unmarried child",
    covers: "RM 2,000 for each child under 18. Add one claim per child.",
  },
  {
    key: "CHILD_STUDYING",
    label: "Child 18+ in full-time study",
    group: "family",
    cap: 8000,
    perPerson: true,
    kind: "relief",
    who: "Each child aged 18 or over",
    covers: "Full-time study in Malaysia (diploma or higher) or a degree abroad, or articles or indentures for a trade or profession.",
  },
  {
    key: "CHILD_DISABLED",
    label: "Disabled child",
    group: "family",
    cap: 8000,
    perPerson: true,
    kind: "relief",
    who: "Each disabled child",
    covers: "RM 8,000 for each disabled child; RM 16,000 if they're also in full-time study (claim that under the next relief instead).",
  },
  {
    key: "CHILD_DISABLED_STUDYING",
    label: "Disabled child in full-time study",
    group: "family",
    cap: 16000,
    perPerson: true,
    kind: "relief",
    who: "Each disabled child studying",
    covers: "A disabled child in full-time study in or outside Malaysia.",
  },
  {
    key: "CHILDCARE",
    label: "Childcare and kindergarten fees",
    group: "family",
    cap: 3000,
    kind: "relief",
    who: "Your children",
    covers: "Registered childcare centres and kindergartens, including day care and transit care. Either parent can claim.",
  },
  {
    key: "BREASTFEEDING",
    label: "Breastfeeding equipment",
    group: "family",
    cap: 1000,
    kind: "relief",
    who: "Working mothers",
    covers: "For working women who are still breastfeeding their child.",
  },
  {
    key: "DISABLED_SELF",
    label: "Disabled person",
    group: "family",
    cap: 7000,
    kind: "relief",
    who: "You",
    covers: "If you're registered as disabled.",
  },
  {
    key: "DISABLED_EQUIPMENT",
    label: "Equipment for a disabled person",
    group: "family",
    cap: 6000,
    kind: "relief",
    who: "You, spouse, child or parent",
    covers: "Basic supporting equipment for a disabled family member.",
  },
  {
    key: "MEDICAL",
    label: "Medical expenses",
    group: "health",
    cap: 10000,
    kind: "relief",
    who: "You, spouse or child",
    covers:
      "Serious illness and fertility treatment; vaccination and dental work up to RM 1,000 each; complete check-ups, mental health care, screening tests and self-monitoring devices up to RM 1,000; and early intervention or rehabilitation for a child with learning disabilities. All share one RM 10,000 limit.",
    parts: [
      { key: "SERIOUS_ILLNESS", label: "Serious illness" },
      { key: "FERTILITY", label: "Fertility treatment" },
      { key: "VACCINATION", label: "Vaccination", cap: 1000 },
      { key: "DENTAL", label: "Dental check-up or treatment", cap: 1000 },
      { key: "CHECKUP", label: "Check-up, mental health, screening", cap: 1000 },
      { key: "LEARNING_DISABILITY", label: "Child with learning disabilities" },
    ],
    common: true,
  },
  {
    key: "EDU_MED_INSURANCE",
    label: "Education or medical insurance",
    group: "health",
    cap: 4000,
    kind: "relief",
    who: "You, spouse or child",
    covers: "Premiums or takaful contributions for education or medical cover.",
    common: true,
  },
  {
    key: "EDUCATION",
    label: "Your education fees",
    group: "lifestyle",
    cap: 7000,
    kind: "relief",
    who: "You",
    covers:
      "Fees at a recognised institution for law, accounting, Islamic finance, technical, vocational, industrial, scientific or technology courses up to degree level, or any master's or doctorate. Upskilling and self-enhancement courses count up to RM 2,000.",
    parts: [
      { key: "COURSE", label: "Degree, master's, PhD or professional" },
      { key: "UPSKILLING", label: "Upskilling course", cap: 2000 },
    ],
    common: true,
  },
  {
    key: "LIFESTYLE",
    label: "Lifestyle",
    group: "lifestyle",
    cap: 2500,
    kind: "relief",
    who: "You, spouse or child",
    covers:
      "Books, journals, magazines and newspapers; a personal computer, smartphone or tablet; monthly internet bills; and self-enrichment courses.",
    parts: [
      { key: "BOOKS", label: "Books and publications" },
      { key: "DEVICE", label: "Computer, smartphone or tablet" },
      { key: "INTERNET", label: "Internet subscription" },
      { key: "COURSE", label: "Self-enrichment course" },
    ],
    common: true,
  },
  {
    key: "SPORTS",
    label: "Sports",
    group: "lifestyle",
    cap: 1000,
    kind: "relief",
    who: "You, spouse, children or parents",
    covers: "Sports equipment, court and facility rental, competition entry fees, gym memberships and sports training.",
    common: true,
  },
  {
    key: "TOURISM",
    label: "Tourism and cultural entrance fees",
    group: "lifestyle",
    cap: 1000,
    kind: "relief",
    who: "You",
    covers: "Entrance fees to tourism attractions and cultural programmes.",
    common: true,
    isNew: true,
  },
  {
    key: "EV_GREEN",
    label: "EV charging and home appliances",
    group: "lifestyle",
    cap: 2500,
    kind: "relief",
    who: "You",
    covers:
      "Electric vehicle charging; a food waste composting machine (once every three years); a food waste grinder or CCTV, bought and installed (once every two years).",
    parts: [
      { key: "EV_CHARGING", label: "EV charging" },
      { key: "COMPOSTER", label: "Food waste composting machine" },
      { key: "GRINDER_CCTV", label: "Food waste grinder or CCTV" },
    ],
  },
  {
    key: "LIFE_EPF",
    label: "EPF and life insurance",
    group: "savings",
    cap: 7000,
    kind: "relief",
    who: "You",
    covers:
      "Your EPF contributions up to RM 4,000, and life insurance or family takaful (or extra voluntary EPF) up to RM 3,000.",
    parts: [
      { key: "EPF", label: "EPF contributions", cap: 4000 },
      { key: "LIFE", label: "Life insurance or family takaful", cap: 3000 },
    ],
    common: true,
  },
  {
    key: "PRS",
    label: "PRS or deferred annuity",
    group: "savings",
    cap: 3000,
    kind: "relief",
    who: "You",
    covers: "Contributions to a Private Retirement Scheme or premiums for a deferred annuity.",
    common: true,
  },
  {
    key: "SSPN",
    label: "SSPN savings",
    group: "savings",
    cap: 8000,
    kind: "relief",
    who: "You",
    covers: "Net deposits into SSPN for your children's education (deposits less withdrawals).",
    common: true,
  },
  {
    key: "SOCSO",
    label: "SOCSO and EIS",
    group: "savings",
    cap: 350,
    kind: "relief",
    who: "You",
    covers: "Your PERKESO contributions, shown on your payslip or EA form.",
    common: true,
  },
  {
    key: "HOME_LOAN",
    label: "First home loan interest",
    group: "savings",
    cap: 7000,
    kind: "relief",
    who: "You",
    covers:
      "Interest on the loan for your first home: up to RM 7,000 for a home up to RM 500,000, or RM 5,000 up to RM 750,000. For three years in a row from the first year you pay interest.",
    parts: [
      { key: "UP_TO_500K", label: "Home up to RM 500,000", cap: 7000 },
      { key: "UP_TO_750K", label: "Home RM 500,001 to RM 750,000", cap: 5000 },
    ],
  },
  {
    key: "ZAKAT",
    label: "Zakat and fitrah",
    group: "rebates",
    cap: null,
    kind: "rebate",
    who: "You",
    covers: "Comes off your tax itself, ringgit for ringgit, up to the tax you owe. Keep the receipt from the zakat body.",
    common: true,
  },
  {
    key: "DONATION",
    label: "Donations to approved bodies",
    group: "rebates",
    cap: null,
    kind: "deduction",
    who: "You",
    covers: "Gifts to LHDN-approved institutions with an official receipt, up to 10% of your income.",
    common: true,
  },
];

const RELIEFS_BY_YEAR: Record<number, Relief[]> = { 2026: RELIEFS_2026 };
const KNOWN_YEARS = Object.keys(RELIEFS_BY_YEAR).map(Number).sort((a, b) => a - b);

// The relief list for a year of assessment, and the year it really belongs to
// (a later year falls back to the newest list LHDN has published).
export function reliefsFor(year: number): { reliefs: Relief[]; listYear: number } {
  const listYear = KNOWN_YEARS.filter((y) => y <= year).pop() ?? KNOWN_YEARS[0];
  return { reliefs: RELIEFS_BY_YEAR[listYear], listYear };
}

export function findRelief(reliefs: Relief[], key: string) {
  return reliefs.find((r) => r.key === key) ?? null;
}

export function partLabel(relief: Relief | null, part: string | null) {
  if (!relief || !part) return null;
  return relief.parts?.find((p) => p.key === part)?.label ?? null;
}

export type PartTotal = { part: ReliefPart; spent: number; counted: number };

export type ReliefTotal = {
  relief: Relief;
  claims: TaxClaim[];
  spent: number;
  // What LHDN would count after every limit.
  counted: number;
  // Limit for this year: the cap, per-person cap x claims, or 10% of income.
  limit: number | null;
  parts: PartTotal[];
};

// Adds up one relief's claims and applies its limits: each part's own limit
// first, then the relief's.
export function totalRelief(relief: Relief, claims: TaxClaim[], income: number | null): ReliefTotal {
  const spent = claims.reduce((s, c) => s + c.amount, 0);
  if (relief.automatic) {
    return { relief, claims, spent, counted: relief.cap ?? 0, limit: relief.cap, parts: [] };
  }
  if (relief.perPerson && relief.cap !== null) {
    const cap = relief.cap;
    const counted = claims.reduce((s, c) => s + Math.min(c.amount, cap), 0);
    return { relief, claims, spent, counted, limit: claims.length ? cap * claims.length : cap, parts: [] };
  }

  const parts: PartTotal[] = (relief.parts ?? []).map((part) => {
    const partSpent = claims.filter((c) => c.part === part.key).reduce((s, c) => s + c.amount, 0);
    return { part, spent: partSpent, counted: part.cap === undefined ? partSpent : Math.min(partSpent, part.cap) };
  });
  const known = new Set(parts.map((p) => p.part.key));
  const loose = claims.filter((c) => !c.part || !known.has(c.part)).reduce((s, c) => s + c.amount, 0);
  const beforeCap = parts.reduce((s, p) => s + p.counted, 0) + loose;

  let limit = relief.cap;
  if (relief.kind === "deduction") limit = income !== null ? income * 0.1 : null;
  const counted = limit === null ? beforeCap : Math.min(beforeCap, limit);
  return { relief, claims, spent, counted, limit, parts };
}

// ---- Tax estimate --------------------------------------------------------

// Resident individual rates, YA 2024 onwards: [upper bound of band, rate].
const BANDS: [number, number][] = [
  [5_000, 0],
  [20_000, 0.01],
  [35_000, 0.03],
  [50_000, 0.06],
  [70_000, 0.11],
  [100_000, 0.19],
  [400_000, 0.25],
  [600_000, 0.26],
  [2_000_000, 0.28],
  [Infinity, 0.3],
];

export function taxOn(chargeable: number) {
  let tax = 0;
  let lower = 0;
  for (const [upper, rate] of BANDS) {
    if (chargeable <= lower) break;
    tax += (Math.min(chargeable, upper) - lower) * rate;
    lower = upper;
  }
  return tax;
}

export function topRate(chargeable: number) {
  return bandOf(chargeable).rate;
}

// The band chargeable income ends in: tax on everything below `lower` is
// taxOn(lower), and the rest is taxed at `rate`.
export function bandOf(chargeable: number): { lower: number; rate: number } {
  let lower = 0;
  for (const [upper, rate] of BANDS) {
    if (chargeable <= upper) return chargeable > lower ? { lower, rate } : { lower: 0, rate: 0 };
    lower = upper;
  }
  return { lower, rate: BANDS[BANDS.length - 1][1] };
}

// Reliefs and donations come off income; zakat comes off the tax.
export function sumReliefs(totals: ReliefTotal[]) {
  let reliefs = 0;
  let donations = 0;
  let zakat = 0;
  for (const t of totals) {
    if (t.relief.kind === "rebate") zakat += t.counted;
    else if (t.relief.kind === "deduction") donations += t.counted;
    else reliefs += t.counted;
  }
  return { reliefs, donations, zakat, offIncome: reliefs + donations };
}

// RM 400 off the tax when chargeable income is RM 35,000 or less.
const SMALL_INCOME_REBATE = 400;
const SMALL_INCOME_LIMIT = 35_000;

export type TaxEstimate = {
  chargeable: number;
  tax: number;
  rebates: number;
  payable: number;
  // Payable if only the automatic relief were claimed.
  payableWithoutClaims: number;
  saved: number;
  rate: number;
};

export function estimateTax(income: number, reliefs: number, zakat: number, automatic: number): TaxEstimate {
  const payableFor = (chargeable: number, zakatPaid: number) => {
    const tax = taxOn(chargeable);
    const rebates = (chargeable <= SMALL_INCOME_LIMIT ? SMALL_INCOME_REBATE : 0) + zakatPaid;
    return { tax, rebates, payable: Math.max(0, tax - rebates) };
  };
  const chargeable = Math.max(0, income - reliefs);
  const withClaims = payableFor(chargeable, zakat);
  const without = payableFor(Math.max(0, income - automatic), 0);
  return {
    chargeable,
    tax: withClaims.tax,
    rebates: Math.min(withClaims.rebates, withClaims.tax),
    payable: withClaims.payable,
    payableWithoutClaims: without.payable,
    saved: Math.max(0, without.payable - withClaims.payable),
    rate: topRate(chargeable),
  };
}

// ---- Suggestions from bank transactions ----------------------------------

export type Suggestion = {
  // A transaction id, or "epf-<year>" for the EPF total.
  key: string;
  relief: string;
  part: string | null;
  amount: number;
  date: string;
  description: string;
  account: string | null;
  transactionId: string | null;
  hint?: string;
  // Set when this would update an existing claim rather than add one.
  updates?: TaxClaim;
};

type Rule = {
  relief: string;
  part?: string;
  hint?: string;
  test: (text: string, category: string) => boolean;
};

const NOT_FOOD = (category: string) => category !== "Food & Dining" && category !== "Groceries";
const PHARMACY = /watson|guardian|caring pharm|big pharm|aa pharm|alpro|farmasi|pharmacy/i;

// First match wins, so the narrower rules come first.
const RULES: Rule[] = [
  { relief: "ZAKAT", test: (t) => /\bzakat|fitrah|baitulmal|\bmaiwp\b/i.test(t) },
  { relief: "SSPN", test: (t) => /\bsspn/i.test(t) },
  { relief: "PRS", test: (t) => /\bprs\b|private retirement/i.test(t) },
  {
    relief: "EDU_MED_INSURANCE",
    hint: "Check the policy: medical or education cover goes here, life cover under EPF and life insurance. Car and travel insurance don't count.",
    test: (t, c) =>
      c !== "Transport" &&
      !/motor|kereta|\bcar\b|vehicle|road ?tax|travel/i.test(t) &&
      /takaful|insuran|assurance|\bins\b|prudential|prubsn|great eastern|\baia\b|allianz|etiqa|zurich|tokio marine|\bfwd\b|manulife|sun life|generali|\bmsig\b|chubb/i.test(t),
  },
  {
    relief: "MEDICAL",
    part: "DENTAL",
    test: (t, c) => /dental|pergigian|orthodont/i.test(t) || (c === "Healthcare" && /\bgigi\b/i.test(t)),
  },
  { relief: "MEDICAL", part: "VACCINATION", test: (t) => /vaccin|vaksin|immuni[sz]/i.test(t) },
  {
    relief: "MEDICAL",
    part: "CHECKUP",
    test: (t) => /screening|health ?check|medical ?check|pathlab|bp healthcare|premier diagnostic|qualitas|psychiatr|psycholog|counsel/i.test(t),
  },
  {
    relief: "MEDICAL",
    part: "SERIOUS_ILLNESS",
    hint: "Only serious illness, fertility treatment or a full check-up counts; an ordinary clinic visit doesn't.",
    test: (t, c) => c === "Healthcare" && !PHARMACY.test(t) && /hospital|klinik|clinic|medical cent|specialist|pakar/i.test(t),
  },
  { relief: "CHILDCARE", test: (t) => /\btaska\b|\btadika\b|childcare|child care|daycare|day care|kindergarten|nursery|pusat jagaan/i.test(t) },
  {
    relief: "EDUCATION",
    part: "COURSE",
    hint: "Counts for law, accounting, Islamic finance, technical or science courses up to degree level, or any master's or PhD.",
    test: (t, c) =>
      NOT_FOOD(c) &&
      (c === "Education" || /universiti|university|\buitm\b|\bukm\b|\bupm\b|\busm\b|\butm\b|open university|kolej|college|politeknik|yuran|tuition fee|pusat pengajian/i.test(t)),
  },
  {
    relief: "LIFESTYLE",
    part: "INTERNET",
    hint: "Only the internet part of a bill in your name counts.",
    test: (t) => /unifi|telekom|\btm net|time dotcom|time internet|maxis|celcom|\bdigi\b|u ?mobile|yes ?4g|yes ?5g|hotlink|redone|\bxox\b|tune ?talk|viewqwest|astro fibre/i.test(t),
  },
  {
    relief: "LIFESTYLE",
    part: "BOOKS",
    test: (t, c) => NOT_FOOD(c) && /bookstore|book store|bookxcess|kinokuniya|\bmph\b|popular book|times book|borders|kedai buku|\bbuku\b|\bkindle\b|magazine|majalah/i.test(t),
  },
  {
    relief: "LIFESTYLE",
    part: "COURSE",
    test: (t) => /udemy|coursera|skillshare|\bedx\b|linkedin learning|masterclass|kursus|bengkel/i.test(t),
  },
  {
    relief: "LIFESTYLE",
    part: "DEVICE",
    hint: "Only computers, smartphones and tablets count, not other gadgets or accessories.",
    test: (t, c) =>
      NOT_FOOD(c) &&
      !/apple\.com\/bill|itunes|icloud/i.test(t) &&
      /\bapple\b|iphone|ipad|macbook|samsung|xiaomi|redmi|huawei|\bhonor\b|\boppo\b|\bvivo\b|realme|lenovo|\basus\b|\bacer\b|\bdell\b|\bhp\b|microsoft|machines|switch|senheng|harvey norman|all it hyper/i.test(t),
  },
  {
    relief: "SPORTS",
    test: (t, c) =>
      NOT_FOOD(c) &&
      /badminton|futsal|pickleball|tennis|squash|swim|renang|\bgym\b|fitness|yoga|pilates|crossfit|decathlon|al-ikhsan|\bsports?\b|sukan|stadium|marathon|bowling|\bgolf\b|climbing|archery|memanah|taekwondo|karate|muay|boxing/i.test(t),
  },
  {
    relief: "EV_GREEN",
    part: "EV_CHARGING",
    test: (t) => /chargev|gentari|shell recharge|jomcharge|dc handal|tnb electron|ev ?charg|chargesini/i.test(t),
  },
  {
    relief: "TOURISM",
    hint: "Entrance fees only, at tourism attractions and cultural programmes.",
    test: (t, c) =>
      NOT_FOOD(c) &&
      /\bzoo\b|aquaria|aquarium|museum|muzium|petrosains|planetarium|bird park|taman burung|taman negara|national park|botanical|skybridge|menara kl|kl tower|cable car|skycab|theme park|sunway lagoon|legoland|skyworlds|cultural|kebudayaan|istana budaya|filharmonik|islamic arts/i.test(t),
  },
  {
    relief: "DONATION",
    hint: "Only gifts to LHDN-approved bodies, with an official receipt, count.",
    test: (t, c) => /\bnkf\b|mercy malaysia|unicef|yayasan|wakaf|derma|donation|sumbangan/i.test(t) || c === "Charity & Zakat",
  },
];

// Suggestions the user skipped are remembered on this device only.
export const SKIPPED_KEY = "finance:tax-skipped";

export function readSkippedSuggestions(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const value = JSON.parse(localStorage.getItem(SKIPPED_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

// Donations below this are left out of suggestions (spare change at a mosque
// box rarely comes with an approved-body receipt).
const MIN_DONATION = 20;
const INSTALMENT = /^(.*?)\s*:\s*(\d{1,2})\/(\d{1,2})\s*$/;
const EPF_SHARE = /employee\s+([\d,]+(?:\.\d+)?)/i;

const textOf = (tx: Transaction) => [tx.description, tx.merchant].filter(Boolean).join(" ");
const yearOf = (date: string) => new Date(date).getFullYear();
const monthName = (date: string) => new Date(date).toLocaleDateString("en-MY", { month: "short" });

// The employee's share of the year's EPF contributions, from the KWSP
// statement ("EPF contribution (employer X + employee Y)").
export function epfContributions(transactions: Transaction[], year: number) {
  const epf = transactions
    .filter((tx) => yearOf(tx.date) === year && tx.type === "INCOME" && EPF_SHARE.test(textOf(tx)))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!epf.length) return null;
  const share = epf.reduce((s, tx) => s + Number(EPF_SHARE.exec(textOf(tx))![1].replace(/,/g, "")), 0);
  const first = epf[0].date;
  const last = epf[epf.length - 1].date;
  const months = new Set(epf.map((tx) => tx.date.slice(0, 7))).size;
  const span = monthName(first) === monthName(last) ? monthName(first) : `${monthName(first)}–${monthName(last)}`;
  return { share: Math.round(share * 100) / 100, first, last, months, span, account: epf[0].account.name };
}

// Figures from the EA form that are claims of their own.
export type EaClaims = { epf: number; socso: number; zakat: number };

// A claim with no bank record behind it (typed in, or from the EA form or
// KWSP statement) that the suggestion would add to or replace.
const standalone = (claims: TaxClaim[], relief: string, part: string | null, match?: RegExp) =>
  claims.find((c) => c.relief === relief && c.part === part && !c.transaction && (!match || match.test(c.description)));

// Spending in `year` that looks claimable and isn't claimed yet, newest first,
// plus suggestions for the year's EPF, SOCSO and salary zakat from the EA form
// (or EPF from the KWSP statement until the EA form is in).
export function suggestClaims(
  transactions: Transaction[],
  claims: TaxClaim[],
  year: number,
  ea?: EaClaims | null,
): Suggestion[] {
  const claimed = new Set(claims.map((c) => c.transaction?.id).filter(Boolean));
  const inYear = transactions.filter((tx) => yearOf(tx.date) === year);
  const out: Suggestion[] = [];

  // Card instalment plans ("SHOP : 03/12") are skipped when the full purchase
  // is also in the statement, so the same phone isn't suggested twice. Card
  // statements put the shop in `merchant`, bank transfers in `description`.
  const fullPurchases = inYear.filter((tx) => tx.type === "EXPENSE" && !INSTALMENT.test(textOf(tx)));
  const isRepeatInstalment = (m: RegExpExecArray, amount: number) => {
    const planTotal = amount * Number(m[3]);
    return fullPurchases.some((p) => textOf(p).startsWith(m[1]) && Math.abs(Number(p.amount) - planTotal) <= Number(m[3]));
  };

  for (const tx of inYear) {
    if (tx.type !== "EXPENSE" || claimed.has(tx.id)) continue;
    const text = textOf(tx);
    const amount = Number(tx.amount);
    const instalment = INSTALMENT.exec(text);
    if (instalment && isRepeatInstalment(instalment, amount)) continue;
    const category = tx.category?.name ?? "";
    const rule = RULES.find((r) => r.test(text, category));
    if (!rule) continue;
    if (rule.relief === "DONATION" && amount < MIN_DONATION) continue;
    const instalmentHint = instalment
      ? `Instalment ${Number(instalment[2])} of ${Number(instalment[3])} on a card plan; check which year the purchase belongs to.`
      : undefined;
    out.push({
      key: tx.id,
      relief: rule.relief,
      part: rule.part ?? null,
      amount,
      date: tx.date,
      description: text,
      account: tx.account.name,
      transactionId: tx.id,
      hint: [instalmentHint, rule.hint].filter(Boolean).join(" ") || undefined,
    });
  }
  out.sort((a, b) => b.date.localeCompare(a.date));

  const yearClaims = claims.filter((c) => c.year === year);
  const top: Suggestion[] = [];
  // Suggest a yearly figure unless a claim already covers it; offer to raise
  // a claim that's lower.
  const offer = (s: Omit<Suggestion, "transactionId" | "updates">, existing: TaxClaim | undefined, source: string) => {
    if (s.amount <= 0 || (existing && existing.amount + 0.005 >= s.amount)) return;
    top.push({
      ...s,
      amount: Math.round(s.amount * 100) / 100,
      transactionId: null,
      updates: existing,
      hint: existing ? `Your claim says RM ${existing.amount.toFixed(2)}; ${source} shows more.` : s.hint,
    });
  };

  // Dated today for this year (claims can't be in the future), else 31 Dec.
  const today = new Date();
  const yearEnd = yearOf(today.toISOString()) === year ? today.toISOString() : `${year}-12-31T12:00:00+08:00`;

  if (ea && ea.epf > 0) {
    offer(
      { key: `ea-epf-${year}`, relief: "LIFE_EPF", part: "EPF", amount: ea.epf, date: yearEnd, description: `EPF employee share, ${year} (EA form E1)`, account: null },
      standalone(yearClaims, "LIFE_EPF", "EPF"),
      "your EA form",
    );
  } else {
    // Until the EA form is in, the KWSP statement says how much was yours.
    const epf = epfContributions(transactions, year);
    if (epf) {
      offer(
        {
          key: `epf-${year}`,
          relief: "LIFE_EPF",
          part: "EPF",
          amount: epf.share,
          date: epf.last,
          description: `EPF employee share, ${epf.span} ${year} (KWSP statement)`,
          account: epf.account,
        },
        standalone(yearClaims, "LIFE_EPF", "EPF"),
        "the statement now",
      );
    }
  }
  if (ea && ea.socso > 0) {
    offer(
      { key: `ea-socso-${year}`, relief: "SOCSO", part: null, amount: ea.socso, date: yearEnd, description: `SOCSO and EIS employee share, ${year} (EA form E2)`, account: null },
      standalone(yearClaims, "SOCSO", null),
      "your EA form",
    );
  }
  if (ea && ea.zakat > 0) {
    offer(
      { key: `ea-zakat-${year}`, relief: "ZAKAT", part: null, amount: ea.zakat, date: yearEnd, description: `Zakat deducted from salary, ${year} (EA form D3)`, account: null },
      standalone(yearClaims, "ZAKAT", null, /salary|gaji/i),
      "your EA form",
    );
  }
  return [...top, ...out];
}
