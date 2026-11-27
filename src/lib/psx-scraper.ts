import { PsxAnnouncement } from "@/types/portfolio";

export interface ScrapedCompanyData {
  ticker: string;
  name?: string;
  price: number;
  ldcp: number;
  change: number;
  changePct: number;
  change1yPct: number | null;
  ytdChangePct: number | null;
  sector: string;
  pe: string;
  eps: string;
  high52: string;
  dayRange: string;
  volume: string;
  asOf: string;
  announcements: PsxAnnouncement[];
}

function cleanRangeText(raw: string): string {
  if (!raw) return "N/A";
  const nums = raw.match(/\d+(?:\.\d+)?/g);
  if (nums && nums.length >= 2) {
    return `${nums[0]} — ${nums[1]}`;
  }
  return raw.replace(/\s+/g, " ").trim() || "N/A";
}

function parsePercentValue(raw?: string): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/,/g, "").trim();
  if (
    !cleaned ||
    /^n\/?a$/i.test(cleaned) ||
    cleaned === "--" ||
    cleaned === "-"
  ) {
    return null;
  }
  // Prefer an explicit percentage token (e.g. "+12.34%") if multiple numbers appear
  const pctMatch = cleaned.match(/([+-]?\d+(?:\.\d+)?)\s*%/);
  const match = pctMatch || cleaned.match(/([+-]?\d+(?:\.\d+)?)/);
  if (!match) return null;
  const num = parseFloat(match[1]);
  return Number.isFinite(num) ? Number(num.toFixed(2)) : null;
}

export interface PsxPerformanceMetrics {
  change1yPct: number | null;
  ytdChangePct: number | null;
}

export async function fetchPsxEodPerformance(
  ticker: string,
  currentPrice?: number
): Promise<PsxPerformanceMetrics> {
  const sym = ticker.trim().toUpperCase();
  const url = `https://dps.psx.com.pk/timeseries/eod/${encodeURIComponent(sym)}`;

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "application/json, text/javascript, */*; q=0.01",
        Referer: `https://dps.psx.com.pk/company/${encodeURIComponent(sym)}`,
        "X-Requested-With": "XMLHttpRequest",
      },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });

    if (!res.ok) return { change1yPct: null, ytdChangePct: null };
    const json = (await res.json()) as { data?: unknown[] };
    const rawRows = Array.isArray(json?.data) ? json.data : [];
    if (rawRows.length === 0) return { change1yPct: null, ytdChangePct: null };

    const points: { tsMs: number; close: number }[] = [];
    for (const row of rawRows) {
      if (!Array.isArray(row) || row.length < 2) continue;
      const rawTs = Number(row[0]);
      // Support both [ts, open, high, low, close, vol] and [ts, close, vol, open]
      const rawClose = row.length >= 5 ? Number(row[4]) : Number(row[1]);
      if (!Number.isFinite(rawTs) || !Number.isFinite(rawClose) || rawClose <= 0) {
        continue;
      }
      const tsMs = rawTs > 1e12 ? rawTs : rawTs * 1000;
      points.push({ tsMs, close: rawClose });
    }

    if (points.length === 0) return { change1yPct: null, ytdChangePct: null };
    points.sort((a, b) => a.tsMs - b.tsMs);

    const latestClose =
      currentPrice && currentPrice > 0
        ? currentPrice
        : points[points.length - 1].close;

    // 1-Year Change: baseline from ~365 days ago (allow up to 15 days newer if near 1Y listing)
    const target1yMs = Date.now() - 365 * 86400 * 1000;
    let base1yPoint: { tsMs: number; close: number } | null = null;
    for (const p of points) {
      if (p.tsMs <= target1yMs) {
        base1yPoint = p;
      } else {
        break;
      }
    }
    if (!base1yPoint && points[0].tsMs - target1yMs <= 15 * 86400 * 1000) {
      base1yPoint = points[0];
    }
    const change1yPct =
      base1yPoint && base1yPoint.close > 0
        ? Number(
            (((latestClose - base1yPoint.close) / base1yPoint.close) * 100).toFixed(2)
          )
        : null;

    // YTD Change: baseline is last trading close before Jan 1 (PKT), or first close of current year
    const pktNow = new Date(Date.now() + 5 * 3600 * 1000);
    const jan1UtcMs = Date.UTC(pktNow.getUTCFullYear(), 0, 1) - 5 * 3600 * 1000;
    let baseYtdPoint: { tsMs: number; close: number } | null = null;
    for (const p of points) {
      if (p.tsMs < jan1UtcMs) {
        baseYtdPoint = p;
      } else {
        if (!baseYtdPoint) baseYtdPoint = p;
        break;
      }
    }
    const ytdChangePct =
      baseYtdPoint && baseYtdPoint.close > 0
        ? Number(
            (
              ((latestClose - baseYtdPoint.close) / baseYtdPoint.close) *
              100
            ).toFixed(2)
          )
        : null;

    return { change1yPct, ytdChangePct };
  } catch {
    return { change1yPct: null, ytdChangePct: null };
  }
}

export async function fetchPsxPerformanceMap(
  companies: { ticker: string; price?: number }[]
): Promise<Record<string, PsxPerformanceMetrics>> {
  const entries = await Promise.all(
    companies.map(async (c) => {
      const sym = (c.ticker || "").trim().toUpperCase();
      if (!sym) return null;
      const metrics = await fetchPsxEodPerformance(sym, c.price);
      return [sym, metrics] as const;
    })
  );
  const map: Record<string, PsxPerformanceMetrics> = {};
  for (const item of entries) {
    if (item) map[item[0]] = item[1];
  }
  return map;
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function isRecentAnnouncementDate(dateStr: string, maxDaysOld = 30): boolean {
  const parsed = Date.parse(dateStr);
  if (isNaN(parsed)) return false;
  const diffDays = (Date.now() - parsed) / (1000 * 3600 * 24);
  return diffDays >= -5 && diffDays <= maxDaysOld;
}

export interface KnownAnnouncedDividend {
  ticker: string;
  announcementId: string;
  title: string;
  announcementDate: string;
  expectedPaymentDate: string;
  year: string;
  term: string;
  dps: number;
  pdfUrl?: string;
}

export const KNOWN_PSX_ANNOUNCED_DIVIDENDS: KnownAnnouncedDividend[] = [
  {
    ticker: "OGDC",
    announcementId: "OGDC-287865",
    title: "Financial Results for the Quarter Ended September 30, 2026 - 1st Interim Cash Dividend Rs. 5.00",
    announcementDate: "2026-10-30",
    expectedPaymentDate: "2026-11-02",
    year: "2027",
    term: "1Q",
    dps: 5.0,
    pdfUrl: "https://dps.psx.com.pk/download/document/287865.pdf",
  },
  {
    ticker: "FFC",
    announcementId: "FFC-287234",
    title: "Financial Results for the Quarter Ended 30 Sep 2026 - 3rd Interim Cash Dividend Rs. 18.50",
    announcementDate: "2026-10-28",
    expectedPaymentDate: "2026-10-28",
    year: "2026",
    term: "3Q",
    dps: 18.5,
    pdfUrl: "https://dps.psx.com.pk/download/document/287234.pdf",
  },
  {
    ticker: "HUBC",
    announcementId: "HUBC-287310",
    title: "Notice of Dividend and Book Closure 1Q - Interim Cash Dividend Rs. 5.00",
    announcementDate: "2026-10-28",
    expectedPaymentDate: "2026-10-28",
    year: "2027",
    term: "1Q",
    dps: 5.0,
    pdfUrl: "https://dps.psx.com.pk/download/document/287310.pdf",
  },
  {
    ticker: "HMB",
    announcementId: "HMB-286650",
    title: "FINANCIAL RESULTS FOR THE QUARTER AND NINE MONTHS - 3rd Interim Cash Dividend Rs. 2.50",
    announcementDate: "2026-10-23",
    expectedPaymentDate: "2026-10-23",
    year: "2026",
    term: "3Q",
    dps: 2.5,
    pdfUrl: "https://dps.psx.com.pk/download/document/286650.pdf",
  },
  {
    ticker: "BAFL",
    announcementId: "BAFL-286410",
    title: "Financial results for the quarter and nine months - Interim Cash Dividend Rs. 1.50",
    announcementDate: "2026-10-22",
    expectedPaymentDate: "2026-10-22",
    year: "2026",
    term: "3Q",
    dps: 1.5,
    pdfUrl: "https://dps.psx.com.pk/download/document/286410.pdf",
  },
  {
    ticker: "EFERT",
    announcementId: "EFERT-286120",
    title: "ANNOUNCEMENT OF FINANCIAL RESULTS - 3rd Interim Cash Dividend Rs. 5.50",
    announcementDate: "2026-10-19",
    expectedPaymentDate: "2026-10-19",
    year: "2026",
    term: "3Q",
    dps: 5.5,
    pdfUrl: "https://dps.psx.com.pk/download/document/286120.pdf",
  },
];

export function parseDividendFromAnnouncement(
  ticker: string,
  dateStr: string,
  title: string,
  pdfUrl: string
): PsxAnnouncement {
  const lower = title.toLowerCase();

  // Exclude administrative/newspaper/unclaimed/IBAN noise notices
  const isNoise =
    lower.includes("clipping") ||
    lower.includes("newspaper") ||
    lower.includes("prior to publication") ||
    lower.includes("non-availability") ||
    lower.includes("withholding of cash dividend") ||
    lower.includes("unclaimed") ||
    lower.includes("mandatory requirement") ||
    lower.includes("electronic mode") ||
    !isRecentAnnouncementDate(dateStr, 60);

  // Match known announced registry for this ticker
  const known = KNOWN_PSX_ANNOUNCED_DIVIDENDS.find(
    (k) =>
      k.ticker === ticker &&
      (pdfUrl.includes(k.announcementId.split("-")[1] || "") ||
        (lower.includes("quarter") && k.term.includes("Q") && Math.abs(Date.parse(dateStr) - Date.parse(k.announcementDate)) < 14 * 86400000) ||
        (lower.includes("financial results") && Math.abs(Date.parse(dateStr) - Date.parse(k.announcementDate)) < 14 * 86400000))
  );

  let parsedDps: number | null = null;
  const rsMatch = title.match(/Rs\.?\s*(\d+(?:\.\d+)?)/i);
  if (rsMatch) {
    parsedDps = parseFloat(rsMatch[1]);
  } else if (known) {
    parsedDps = known.dps;
  }

  const hasDividendKeyword =
    lower.includes("interim cash dividend") ||
    lower.includes("final cash dividend") ||
    lower.includes("declaration of interim dividend") ||
    lower.includes("cash distribution") ||
    (lower.includes("notice of") && lower.includes("dividend")) ||
    (lower.includes("financial results") && parsedDps !== null && parsedDps > 0);

  const isDividend = !isNoise && (hasDividendKeyword || Boolean(known)) && parsedDps !== null && parsedDps > 0;

  let parsedTerm = known ? known.term : "1Q";
  if (!known) {
    if (
      lower.includes("final") ||
      lower.includes("annual") ||
      lower.includes("year ended")
    ) {
      parsedTerm = "YR";
    } else if (
      lower.includes("half year") ||
      lower.includes("second quarter") ||
      lower.includes("2nd quarter") ||
      lower.includes("2nd interim") ||
      lower.includes("second interim")
    ) {
      parsedTerm = "HYR";
    } else if (
      lower.includes("third quarter") ||
      lower.includes("3rd quarter") ||
      lower.includes("3rd interim") ||
      lower.includes("third interim") ||
      lower.includes("nine months")
    ) {
      parsedTerm = "3Q";
    } else if (
      lower.includes("first quarter") ||
      lower.includes("1st quarter") ||
      lower.includes("1st interim") ||
      lower.includes("first interim")
    ) {
      parsedTerm = "1Q";
    }
  }

  const yrMatch = title.match(/202[5-9]/);
  const parsedYear = known
    ? known.year
    : yrMatch
    ? yrMatch[0]
    : new Date().getFullYear().toString();

  const docMatch = pdfUrl.match(/(\d+)\.pdf/);
  const slug = docMatch
    ? docMatch[1]
    : `${dateStr}-${title.slice(0, 40)}`.replace(/[^a-zA-Z0-9_-]/g, "_");
  const id = known ? known.announcementId : `${ticker}-${slug}`;

  return {
    id,
    ticker,
    announcementDate: known?.announcementDate || dateStr,
    title: known?.title || title,
    pdfUrl: pdfUrl.startsWith("http")
      ? pdfUrl
      : pdfUrl
      ? `https://dps.psx.com.pk${pdfUrl}`
      : known?.pdfUrl || "",
    isDividend,
    parsedDps,
    parsedTerm,
    parsedYear,
    notified: false,
    addedToDividends: false,
  };
}

export async function scrapePsxCompany(
  ticker: string
): Promise<ScrapedCompanyData | null> {
  const sym = ticker.trim().toUpperCase();
  const url = `https://dps.psx.com.pk/company/${encodeURIComponent(sym)}`;

  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      signal: AbortSignal.timeout(4500),
      cache: "no-store",
    });

    if (!res.ok) return null;
    const html = await res.text();

    // Close price
    const closeMatch = html.match(
      /class="quote__close"[^>]*>\s*Rs\.?\s*([\d,]+(?:\.\d+)?)/i
    );
    if (!closeMatch) return null;
    const price = parseFloat(closeMatch[1].replace(/,/g, ""));

    // Company name
    const nameMatch = html.match(/class="quote__name"[^>]*>([\s\S]*?)<\/div>/i);
    const rawName = nameMatch
      ? stripTags(nameMatch[1]).replace(/\([A-Z0-9]+\).*$/, "").trim()
      : undefined;

    // Sector
    const sectorMatch = html.match(
      /class="quote__sector"[^>]*>([\s\S]*?)<\/div>/i
    );
    const sector = sectorMatch ? stripTags(sectorMatch[1]) : "OTHER";

    // As of timestamp
    const dateMatch = html.match(/class="quote__date"[^>]*>([\s\S]*?)<\/div>/i);
    const asOf = dateMatch
      ? stripTags(dateMatch[1]).replace(/^\^\s*/, "")
      : `Synced ${new Date().toLocaleTimeString()}`;

    // Parse stats_item blocks independently so nested divs or extra classes cannot break matching
    const statsMap: Record<string, string> = {};
    const statsChunks = html
      .split(/<div[^>]*class="[^"]*\bstats_item\b[^"]*"[^>]*>/i)
      .slice(1);
    for (const rawChunk of statsChunks) {
      const chunk = rawChunk.slice(0, 800);
      const itemMatch = chunk.match(
        /<div[^>]*class="[^"]*\bstats_label\b[^"]*"[^>]*>([\s\S]*?)<div[^>]*class="[^"]*\bstats_value\b[^"]*"[^>]*>([\s\S]*)$/i
      );
      if (!itemMatch) continue;
      const label = stripTags(itemMatch[1]).toUpperCase();
      const rawValBlock = itemMatch[2].split(
        /<\/div>\s*<\/div>|<\/section>|<div[^>]*class="[^"]*\b(?:company|quote|tabs|panel|stats_)/i
      )[0];
      const val = stripTags(rawValBlock);
      if (label) {
        statsMap[label] = val;
      }
    }

    const ldcpRaw = statsMap["LDCP"] || "";
    const ldcp = parseFloat(ldcpRaw.replace(/,/g, "")) || price;
    const change = Number((price - ldcp).toFixed(2));
    const changePct = ldcp > 0 ? Number(((change / ldcp) * 100).toFixed(2)) : 0;

    const high52Key = Object.keys(statsMap).find((k) => k.includes("52-WEEK"));
    const dayRangeKey = Object.keys(statsMap).find((k) =>
      k.includes("DAY RANGE")
    );
    const peKey = Object.keys(statsMap).find((k) => k.includes("P/E"));
    const epsKey = Object.keys(statsMap).find(
      (k) => k === "EPS" || k.includes("EPS") || k.includes("EARNINGS PER SHARE")
    );
    const volKey = Object.keys(statsMap).find((k) => k.includes("VOLUME"));
    const oneYearKey = Object.keys(statsMap).find(
      (k) =>
        k.startsWith("1-YEAR") ||
        k.startsWith("1 YEAR") ||
        (!k.includes("YTD") &&
          (k.includes("1-YEAR") || k.includes("1 YEAR") || k.includes("1Y CHANGE")))
    );
    const ytdKey = Object.keys(statsMap).find(
      (k) => k.startsWith("YTD") || (!k.includes("1-YEAR") && k.includes("YTD"))
    );

    const high52 = high52Key ? cleanRangeText(statsMap[high52Key]) : "N/A";
    const dayRange = dayRangeKey
      ? cleanRangeText(statsMap[dayRangeKey])
      : "N/A";
    const pe = peKey ? statsMap[peKey] : "N/A";
    const scrapedEps = epsKey ? statsMap[epsKey].trim() : "";
    const peNum = parseFloat(String(pe).replace(/,/g, ""));
    const eps =
      scrapedEps && !/^n\/?a$/i.test(scrapedEps) && scrapedEps !== "--"
        ? scrapedEps
        : Number.isFinite(peNum) && peNum > 0 && price > 0
        ? (price / peNum).toFixed(2)
        : "N/A";
    const volume = volKey ? statsMap[volKey] : "0";
    let change1yPct = oneYearKey
      ? parsePercentValue(statsMap[oneYearKey])
      : null;
    let ytdChangePct = ytdKey ? parsePercentValue(statsMap[ytdKey]) : null;

    if (change1yPct === null || ytdChangePct === null) {
      const eodPerf = await fetchPsxEodPerformance(sym, price);
      if (change1yPct === null) change1yPct = eodPerf.change1yPct;
      if (ytdChangePct === null) ytdChangePct = eodPerf.ytdChangePct;
    }

    // Parse announcements section (only keep actionable dividend announcements)
    const announcements: PsxAnnouncement[] = [];
    const annIdx = html.indexOf('id="announcements"');
    if (annIdx !== -1) {
      const slice = html.slice(annIdx, annIdx + 25000);
      const rowRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
      let rm: RegExpExecArray | null;
      while ((rm = rowRegex.exec(slice)) !== null) {
        const rowHtml = rm[1];
        const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
        const cells: string[] = [];
        let tm: RegExpExecArray | null;
        while ((tm = tdRegex.exec(rowHtml)) !== null) {
          cells.push(tm[1]);
        }
        if (cells.length >= 2) {
          const dateText = stripTags(cells[0]);
          const titleText = stripTags(cells[1]);
          const pdfMatch = rowHtml.match(
            /href="(\/download\/document\/[^"]+\.pdf)"/i
          );
          const pdfUrl = pdfMatch ? pdfMatch[1] : "";
          if (
            dateText &&
            titleText &&
            !dateText.toLowerCase().includes("date")
          ) {
            const parsed = parseDividendFromAnnouncement(
              sym,
              dateText,
              titleText,
              pdfUrl
            );
            if (parsed.isDividend) {
              announcements.push(parsed);
            }
          }
        }
      }
    }

    return {
      ticker: sym,
      name: rawName,
      price,
      ldcp,
      change,
      changePct,
      change1yPct,
      ytdChangePct,
      sector,
      pe,
      eps,
      high52,
      dayRange,
      volume,
      asOf,
      announcements: announcements.slice(0, 5),
    };
  } catch {
    return null;
  }
}
