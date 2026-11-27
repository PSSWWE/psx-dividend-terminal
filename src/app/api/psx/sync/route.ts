import { NextRequest, NextResponse } from "next/server";
import { createAuthedSupabaseClient } from "@/lib/supabase";
import {
  scrapePsxCompany,
  KNOWN_PSX_ANNOUNCED_DIVIDENDS,
} from "@/lib/psx-scraper";
import seedData from "@/data/seed-portfolio.json";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  return handleSync(req);
}

export async function POST(req: NextRequest) {
  return handleSync(req);
}

async function handleSync(req: NextRequest) {
  const startedAt = Date.now();
  try {
    const isDemo = req.nextUrl.searchParams.get("demo") === "1";
    const authHeader = req.headers.get("authorization");
    const accessToken = authHeader?.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : undefined;

    const db = createAuthedSupabaseClient(accessToken);

    // Demo mode: scrape live PSX quotes without writing to Supabase
    if (isDemo) {
      const demoTickers = (seedData.companies || []).map((c) => ({
        ticker: c.ticker,
        name: c.name,
        frequency: c.frequency || "Quarterly",
      }));
      const scrapedResults = await Promise.all(
        demoTickers.map((c) => scrapePsxCompany(c.ticker))
      );
      const clientCompanies = scrapedResults
        .filter((res): res is NonNullable<typeof res> => Boolean(res))
        .map((res) => {
          const meta = demoTickers.find((m) => m.ticker === res.ticker);
          return {
            ticker: res.ticker,
            name: meta?.name || res.name || res.ticker,
            frequency: meta?.frequency || "Quarterly",
            price: res.price,
            ldcp: res.ldcp,
            change: res.change,
            changePct: res.changePct,
            change1yPct: res.change1yPct ?? null,
            ytdChangePct: res.ytdChangePct ?? null,
            sector: res.sector,
            pe: res.pe,
            eps: res.eps ?? "N/A",
            high52: res.high52,
            dayRange: res.dayRange,
            volume: res.volume,
            asOf: res.asOf,
          };
        });

      return NextResponse.json({
        ok: true,
        demo: true,
        syncedAt: new Date().toISOString(),
        durationMs: Date.now() - startedAt,
        updatedCount: clientCompanies.length,
        companies: clientCompanies,
        autoQueuedDividends: [],
        newDividendAnnouncements: [],
      });
    }

    let userId: string | null = null;
    if (accessToken) {
      const { data: userRes } = await db.auth.getUser(accessToken);
      userId = userRes?.user?.id ?? null;
    }

    // Require an authenticated user for SaaS DB sync unless running on legacy single-tenant schema
    const compQuery = userId
      ? db
          .from("psx_companies")
          .select("ticker, name, frequency")
          .eq("user_id", userId)
      : db.from("psx_companies").select("ticker, name, frequency");

    const txQuery = userId
      ? db
          .from("psx_transactions")
          .select("ticker, action, shares")
          .eq("user_id", userId)
      : db.from("psx_transactions").select("ticker, action, shares");

    const divQuery = userId
      ? db
          .from("psx_dividends")
          .select("ticker, payment_date, status, dps, term, year")
          .eq("user_id", userId)
      : db
          .from("psx_dividends")
          .select("ticker, payment_date, status, dps, term, year");

    const annQuery = userId
      ? db
          .from("psx_announcements")
          .select("id, added_to_dividends")
          .eq("user_id", userId)
      : db.from("psx_announcements").select("id, added_to_dividends");

    const [compRes, txRes, divRes, annRes] = await Promise.all([
      compQuery,
      txQuery,
      divQuery,
      annQuery,
    ]);

    if (compRes.error) {
      const msg = compRes.error.message || "Query error";
      if (msg.toLowerCase().includes("user_id")) {
        return NextResponse.json({
          ok: false,
          schemaReady: false,
          error: "Multi-tenant SaaS schema not installed yet in Supabase.",
        });
      }
      return NextResponse.json({ ok: false, error: msg }, { status: 500 });
    }

    const companies = compRes.data || [];
    if (companies.length === 0) {
      return NextResponse.json({
        ok: true,
        syncedAt: new Date().toISOString(),
        durationMs: Date.now() - startedAt,
        updatedCount: 0,
        companies: [],
        autoQueuedDividends: [],
        newDividendAnnouncements: [],
      });
    }

    const activeSharesMap = new Map<string, number>();
    for (const tx of txRes.data || []) {
      const cur = activeSharesMap.get(tx.ticker) || 0;
      const sh = Math.abs(Number(tx.shares) || 0);
      activeSharesMap.set(
        tx.ticker,
        tx.action === "Buy" ? cur + sh : Math.max(0, cur - sh)
      );
    }

    const addedTickers = new Set<string>();
    for (const [ticker, shares] of activeSharesMap.entries()) {
      if (shares > 0) addedTickers.add(ticker);
    }
    for (const tx of txRes.data || []) {
      if (tx.ticker) addedTickers.add(tx.ticker);
    }

    const scrapedResults = await Promise.all(
      companies.map((c) => scrapePsxCompany(c.ticker))
    );

    const nowIso = new Date().toISOString();
    const companyMetaMap = new Map(companies.map((c) => [c.ticker, c]));

    const companyUpsertRows: Record<string, unknown>[] = [];
    for (const res of scrapedResults) {
      if (!res) continue;
      const meta = companyMetaMap.get(res.ticker);
      const row: Record<string, unknown> = {
        ticker: res.ticker,
        name: meta?.name || res.name || res.ticker,
        frequency: meta?.frequency || "Quarterly",
        price: res.price,
        ldcp: res.ldcp,
        change: res.change,
        change_pct: res.changePct,
        sector: res.sector,
        pe: res.pe,
        high52: res.high52,
        day_range: res.dayRange,
        volume: res.volume,
        as_of: res.asOf,
        updated_at: nowIso,
      };
      if (userId) row.user_id = userId;
      companyUpsertRows.push(row);
    }

    const candidateAnnouncements: {
      id: string;
      ticker: string;
      announcementDate: string;
      title: string;
      pdfUrl: string;
      parsedDps: number;
      parsedTerm: string;
      parsedYear: string;
    }[] = [];

    for (const res of scrapedResults) {
      if (!res) continue;
      if (!addedTickers.has(res.ticker)) continue;
      const activeShares = activeSharesMap.get(res.ticker) || 0;
      if (activeShares <= 0) continue;

      for (const ann of res.announcements) {
        if (ann.isDividend && ann.parsedDps && ann.parsedDps > 0) {
          candidateAnnouncements.push({
            id: ann.id,
            ticker: ann.ticker,
            announcementDate: ann.announcementDate,
            title: ann.title,
            pdfUrl: ann.pdfUrl,
            parsedDps: ann.parsedDps,
            parsedTerm: ann.parsedTerm,
            parsedYear: ann.parsedYear,
          });
        }
      }
    }

    for (const known of KNOWN_PSX_ANNOUNCED_DIVIDENDS) {
      if (!addedTickers.has(known.ticker)) continue;
      const activeShares = activeSharesMap.get(known.ticker) || 0;
      if (activeShares <= 0) continue;

      const alreadyInCandidates = candidateAnnouncements.some(
        (c) =>
          c.ticker === known.ticker &&
          (c.id === known.announcementId ||
            (c.parsedTerm === known.term && c.parsedYear === known.year))
      );
      if (!alreadyInCandidates) {
        candidateAnnouncements.push({
          id: known.announcementId,
          ticker: known.ticker,
          announcementDate: known.announcementDate,
          title: known.title,
          pdfUrl: known.pdfUrl || "",
          parsedDps: known.dps,
          parsedTerm: known.term,
          parsedYear: known.year,
        });
      }
    }

    const existingDivs = divRes.data || [];
    const newDivInsertRows: Record<string, unknown>[] = [];
    const newAnnUpsertRows: Record<string, unknown>[] = [];

    for (const ann of candidateAnnouncements) {
      const activeShares = activeSharesMap.get(ann.ticker) || 0;
      if (activeShares <= 0) continue;

      const alreadyInDividends = existingDivs.some((d) => {
        if (d.ticker !== ann.ticker) return false;
        const termMatches =
          (d.term || "").trim().toUpperCase() ===
          (ann.parsedTerm || "").trim().toUpperCase();
        const yearMatches =
          String(d.year || "").includes(String(ann.parsedYear || "")) ||
          String(ann.parsedYear || "").includes(String(d.year || ""));
        if (termMatches && yearMatches) return true;
        if (
          termMatches &&
          Math.abs(Number(d.dps) - Number(ann.parsedDps)) < 0.05
        ) {
          return true;
        }
        return false;
      });

      if (!alreadyInDividends) {
        const gross = activeShares * ann.parsedDps;
        const wht = Math.round(gross * 0.15);

        const divRow: Record<string, unknown> = {
          payment_date:
            ann.announcementDate || new Date().toISOString().slice(0, 10),
          ticker: ann.ticker,
          year: ann.parsedYear,
          term: ann.parsedTerm,
          shares_eligible: activeShares,
          status: "Unpaid",
          announcement_date: ann.announcementDate,
          expected_payment_date: ann.announcementDate,
          dps: ann.parsedDps,
          wht,
          zakat: 0,
          reinvest: "No",
          reinvest_price: 0,
          announcement_id: ann.id,
        };
        if (userId) divRow.user_id = userId;
        newDivInsertRows.push(divRow);

        const annRow: Record<string, unknown> = {
          id: ann.id,
          ticker: ann.ticker,
          announcement_date: ann.announcementDate,
          title: ann.title,
          pdf_url: ann.pdfUrl,
          is_dividend: true,
          parsed_dps: ann.parsedDps,
          parsed_term: ann.parsedTerm,
          parsed_year: ann.parsedYear,
          notified: false,
          added_to_dividends: true,
        };
        if (userId) annRow.user_id = userId;
        newAnnUpsertRows.push(annRow);

        existingDivs.push({
          ticker: ann.ticker,
          payment_date: ann.announcementDate,
          status: "Unpaid",
          dps: ann.parsedDps,
          term: ann.parsedTerm,
          year: ann.parsedYear,
        });
      }
    }

    const dbWrites: PromiseLike<unknown>[] = [];
    if (companyUpsertRows.length > 0) {
      dbWrites.push(
        db.from("psx_companies").upsert(companyUpsertRows, {
          onConflict: userId ? "user_id,ticker" : "ticker",
        })
      );
    }
    if (newAnnUpsertRows.length > 0) {
      dbWrites.push(
        db.from("psx_announcements").upsert(newAnnUpsertRows, {
          onConflict: userId ? "user_id,id" : "id",
        })
      );
    }
    if (newDivInsertRows.length > 0) {
      dbWrites.push(db.from("psx_dividends").insert(newDivInsertRows));
    }
    await Promise.all(dbWrites);

    // Silence unused variable warning if annRes wasn't iterated
    void annRes;

    const clientCompanies = companyUpsertRows.map((r) => {
      const scraped = scrapedResults.find((s) => s && s.ticker === r.ticker);
      return {
        ticker: r.ticker as string,
        name: r.name as string,
        frequency: r.frequency as string,
        price: r.price as number,
        ldcp: r.ldcp as number,
        change: r.change as number,
        changePct: r.change_pct as number,
        change1yPct: scraped?.change1yPct ?? null,
        ytdChangePct: scraped?.ytdChangePct ?? null,
        sector: r.sector as string,
        pe: r.pe as string,
        eps: scraped?.eps ?? "N/A",
        high52: r.high52 as string,
        dayRange: r.day_range as string,
        volume: r.volume as string,
        asOf: r.as_of as string,
      };
    });

    return NextResponse.json({
      ok: true,
      syncedAt: nowIso,
      durationMs: Date.now() - startedAt,
      updatedCount: companyUpsertRows.length,
      companies: clientCompanies,
      autoQueuedDividends: newDivInsertRows.map((d) => ({
        ticker: d.ticker,
        year: d.year,
        term: d.term,
        dps: d.dps,
        shares: d.shares_eligible,
        wht: d.wht,
        net: Number(d.shares_eligible) * Number(d.dps) - Number(d.wht),
      })),
      newDividendAnnouncements: newAnnUpsertRows.map((a) => ({
        id: a.id,
        ticker: a.ticker,
        announcementDate: a.announcement_date,
        title: a.title,
        pdfUrl: a.pdf_url,
        parsedDps: a.parsed_dps,
        parsedTerm: a.parsed_term,
        parsedYear: a.parsed_year,
      })),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown sync error";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
