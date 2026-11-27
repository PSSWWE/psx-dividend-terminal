import { getDemoPortfolioState } from "@/lib/db-service";
import { fetchPsxPerformanceMap } from "@/lib/psx-scraper";
import PortfolioTerminalClient from "@/components/PortfolioTerminalClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function DemoPage() {
  const demoState = getDemoPortfolioState();
  const perfMap = await fetchPsxPerformanceMap(demoState.companies);
  demoState.companies = demoState.companies.map((c) => {
    const perf = perfMap[c.ticker.toUpperCase()];
    return perf
      ? {
          ...c,
          change1yPct: perf.change1yPct,
          ytdChangePct: perf.ytdChangePct,
        }
      : c;
  });

  return <PortfolioTerminalClient initialState={demoState} mode="demo" />;
}
