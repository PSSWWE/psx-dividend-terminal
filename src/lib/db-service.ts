import { supabase, createAuthedSupabaseClient } from "@/lib/supabase";
import seedData from "@/data/seed-portfolio.json";
import {
  Company,
  Dividend,
  PortfolioSettings,
  PortfolioState,
  PsxAnnouncement,
  Transaction,
} from "@/types/portfolio";

export type SaasPlan = "free" | "pro" | "wealth";

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  plan: SaasPlan;
  filerStatus: "filer" | "non_filer";
}

export const STARTER_PSX_TICKERS: {
  ticker: string;
  name: string;
  frequency: string;
  sector: string;
}[] = [
  { ticker: "FFC", name: "Fauji Fertilizer Company Limited", frequency: "Quarterly", sector: "FERTILIZER" },
  { ticker: "EFERT", name: "Engro Fertilizer Limited", frequency: "Quarterly", sector: "FERTILIZER" },
  { ticker: "HUBC", name: "Hub Power Company Limited", frequency: "Quarterly", sector: "POWER GENERATION & DISTRIBUTION" },
  { ticker: "OGDC", name: "Oil & Gas Development Company Limited", frequency: "Quarterly", sector: "OIL & GAS EXPLORATION COMPANIES" },
  { ticker: "POL", name: "Pakistan Oilfields Limited", frequency: "Semi-Annual", sector: "OIL & GAS EXPLORATION COMPANIES" },
  { ticker: "MARI", name: "Mari Energies Limited", frequency: "Semi-Annual", sector: "OIL & GAS EXPLORATION COMPANIES" },
  { ticker: "BAFL", name: "Bank Alfalah Limited", frequency: "Quarterly", sector: "COMMERCIAL BANKS" },
  { ticker: "MCB", name: "MCB Bank Limited", frequency: "Quarterly", sector: "COMMERCIAL BANKS" },
  { ticker: "DCR", name: "Dolmen City REIT", frequency: "Quarterly", sector: "REAL ESTATE INVESTMENT TRUST" },
  { ticker: "MTL", name: "Millat Tractors Limited", frequency: "Semi-Annual", sector: "AUTOMOBILE ASSEMBLER" },
];

export function getEmptyPortfolioState(): PortfolioState {
  return {
    version: "3.0.0",
    lastUpdated: new Date().toISOString(),
    currency: "PKR",
    settings: {
      defaultBrokerageRate: 0.0015,
      minBrokeragePerShare: 0.05,
      sstRate: 0.15,
      defaultFilerWhtRate: 0.15,
      includeLegacyMcbInCashflow: false,
    },
    companies: [],
    transactions: [],
    dividends: [],
    announcements: [],
  };
}

export function getDemoPortfolioState(): PortfolioState {
  return seedData as unknown as PortfolioState;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapDbRowsToPortfolioState(params: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  compRows: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  txRows: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  divRows: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  annRows: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  settingsRow: any | null;
  includeLegacyDefault: boolean;
}): PortfolioState {
  const companies: Company[] = params.compRows.map((r) => ({
    ticker: r.ticker,
    name: r.name,
    frequency: r.frequency,
    price: Number(r.price),
    ldcp: Number(r.ldcp),
    change: Number(r.change),
    changePct: Number(r.change_pct),
    sector: r.sector,
    pe: r.pe,
    high52: r.high52,
    dayRange: r.day_range,
    volume: r.volume,
    asOf: r.as_of,
  }));

  const transactions: Transaction[] = params.txRows.map((r) => ({
    id: Number(r.id),
    date: r.date,
    ticker: r.ticker,
    company: r.company,
    action: r.action as "Buy" | "Sell",
    shares: Number(r.shares),
    price: Number(r.price),
    brkFees: Number(r.brk_fees),
    sst: Number(r.sst),
    notes: r.notes || "",
  }));

  const dividends: Dividend[] = params.divRows.map((r) => ({
    id: Number(r.id),
    paymentDate: r.payment_date || "",
    ticker: r.ticker,
    year: r.year || "",
    term: r.term || "Q1",
    sharesEligible: Number(r.shares_eligible),
    status: (r.status as "Paid" | "Unpaid") || "Paid",
    announcementDate: r.announcement_date || "",
    expectedPaymentDate: r.expected_payment_date || "",
    dps: Number(r.dps),
    wht: Number(r.wht),
    zakat: Number(r.zakat),
    reinvest: (r.reinvest as "Yes" | "No") || "No",
    reinvestPrice: Number(r.reinvest_price || 0),
    announcementId: r.announcement_id || undefined,
  }));

  const announcements: PsxAnnouncement[] = params.annRows.map((r) => ({
    id: r.id,
    ticker: r.ticker,
    announcementDate: r.announcement_date,
    title: r.title,
    pdfUrl: r.pdf_url,
    isDividend: Boolean(r.is_dividend),
    parsedDps: r.parsed_dps !== null ? Number(r.parsed_dps) : null,
    parsedTerm: r.parsed_term || "Q1",
    parsedYear: r.parsed_year || "2026",
    notified: Boolean(r.notified),
    addedToDividends: Boolean(r.added_to_dividends),
    createdAt: r.created_at,
  }));

  const settings: PortfolioSettings = params.settingsRow
    ? {
        defaultBrokerageRate: Number(params.settingsRow.default_brokerage_rate),
        minBrokeragePerShare: Number(params.settingsRow.min_brokerage_per_share),
        sstRate: Number(params.settingsRow.sst_rate),
        defaultFilerWhtRate: Number(params.settingsRow.default_filer_wht_rate),
        includeLegacyMcbInCashflow: Boolean(
          params.settingsRow.include_legacy_mcb_in_cashflow
        ),
      }
    : {
        defaultBrokerageRate: 0.0015,
        minBrokeragePerShare: 0.05,
        sstRate: 0.15,
        defaultFilerWhtRate: 0.15,
        includeLegacyMcbInCashflow: params.includeLegacyDefault,
      };

  return {
    version: "3.0.0",
    lastUpdated: new Date().toISOString(),
    currency: "PKR",
    settings,
    companies,
    transactions,
    dividends,
    announcements,
  };
}

function isMissingSaasSchemaError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  const msg = (err.message || "").toLowerCase();
  return (
    err.code === "42703" ||
    err.code === "42P01" ||
    err.code === "PGRST204" ||
    err.code === "PGRST205" ||
    msg.includes("user_id") ||
    msg.includes("profiles") ||
    msg.includes("schema cache")
  );
}

export async function fetchUserPortfolioFromSupabase(
  userId: string,
  accessToken?: string
): Promise<{
  schemaReady: boolean;
  state: PortfolioState;
  profile: UserProfile | null;
  error?: string;
}> {
  try {
    const client = accessToken ? createAuthedSupabaseClient(accessToken) : supabase;
    const [compRes, txRes, divRes, annRes, setRes, profRes] = await Promise.all([
      client
        .from("psx_companies")
        .select("*")
        .eq("user_id", userId)
        .order("ticker", { ascending: true }),
      client
        .from("psx_transactions")
        .select("*")
        .eq("user_id", userId)
        .order("date", { ascending: true })
        .order("id", { ascending: true }),
      client
        .from("psx_dividends")
        .select("*")
        .eq("user_id", userId)
        .order("payment_date", { ascending: true })
        .order("id", { ascending: true }),
      client
        .from("psx_announcements")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false }),
      client
        .from("psx_settings")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle(),
      client.from("profiles").select("*").eq("id", userId).maybeSingle(),
    ]);

    const schemaErr =
      [compRes.error, txRes.error, divRes.error, annRes.error, setRes.error, profRes.error].find(
        (e) => isMissingSaasSchemaError(e)
      ) || null;

    if (schemaErr) {
      return {
        schemaReady: false,
        state: getEmptyPortfolioState(),
        profile: null,
        error: schemaErr.message,
      };
    }

    const firstErr =
      compRes.error || txRes.error || divRes.error || annRes.error || setRes.error;
    if (firstErr) {
      return {
        schemaReady: true,
        state: getEmptyPortfolioState(),
        profile: null,
        error: firstErr.message,
      };
    }

    const profile: UserProfile | null = profRes.data
      ? {
          id: profRes.data.id,
          email: profRes.data.email || "",
          fullName: profRes.data.full_name || "",
          plan: (profRes.data.plan as SaasPlan) || "free",
          filerStatus:
            (profRes.data.filer_status as "filer" | "non_filer") || "filer",
        }
      : null;

    const state = mapDbRowsToPortfolioState({
      compRows: compRes.data || [],
      txRows: txRes.data || [],
      divRows: divRes.data || [],
      annRows: annRes.data || [],
      settingsRow: setRes.data || null,
      includeLegacyDefault: false,
    });

    return { schemaReady: true, state, profile };
  } catch (e) {
    return {
      schemaReady: false,
      state: getEmptyPortfolioState(),
      profile: null,
      error: e instanceof Error ? e.message : "Failed to load SaaS portfolio",
    };
  }
}

export async function seedStarterWatchlistForUser(userId: string): Promise<{ ok: boolean; error?: string }> {
  const now = new Date().toISOString();
  const rows = STARTER_PSX_TICKERS.map((t) => ({
    user_id: userId,
    ticker: t.ticker,
    name: t.name,
    frequency: t.frequency,
    sector: t.sector,
    price: 0,
    ldcp: 0,
    change: 0,
    change_pct: 0,
    pe: "N/A",
    high52: "N/A",
    day_range: "N/A",
    volume: "0",
    as_of: "",
    updated_at: now,
  }));

  const { error } = await supabase
    .from("psx_companies")
    .upsert(rows, { onConflict: "user_id,ticker" });

  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function fetchPortfolioFromSupabase(): Promise<PortfolioState> {
  try {
    const [compRes, txRes, divRes, annRes, setRes] = await Promise.all([
      supabase.from("psx_companies").select("*").order("ticker", { ascending: true }),
      supabase
        .from("psx_transactions")
        .select("*")
        .order("date", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("psx_dividends")
        .select("*")
        .order("payment_date", { ascending: true })
        .order("id", { ascending: true }),
      supabase
        .from("psx_announcements")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase.from("psx_settings").select("*").eq("id", 1).maybeSingle(),
    ]);

    if (compRes.error || !compRes.data || compRes.data.length === 0) {
      return getDemoPortfolioState();
    }

    return mapDbRowsToPortfolioState({
      compRows: compRes.data,
      txRows: txRes.data || [],
      divRows: divRes.data || [],
      annRows: annRes.data || [],
      settingsRow: setRes.data || null,
      includeLegacyDefault: true,
    });
  } catch (e) {
    console.error("Supabase fetch error:", e);
    return getDemoPortfolioState();
  }
}
