"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import AuthModal from "@/components/AuthModal";
import { SaasPlan } from "@/lib/db-service";
import {
  Activity,
  ArrowRight,
  Award,
  BarChart3,
  Building2,
  Calendar,
  Check,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";

const FEATURES = [
  {
    icon: RefreshCw,
    title: "Live PSX Data Portal Sync",
    desc: "Scrapes live PSX closing quotes, day change, 1Y & YTD performance, 52-week ranges, EPS, and P/E ratios automatically.",
    accent: "text-emerald-600 dark:text-emerald-400",
  },
  {
    icon: BarChart3,
    title: "Weighted Average Cost (WAC)",
    desc: "Lot-by-lot PSX brokerage & SST accounting, realized vs unrealized P&L, and net out-of-pocket capital tracking.",
    accent: "text-indigo-600 dark:text-indigo-400",
  },
  {
    icon: Award,
    title: "Dividend, WHT & DRIP Engine",
    desc: "Tracks paid vs unpaid payouts, filer/non-filer WHT & Zakat deductions, YoC %, and YoY dividend growth.",
    accent: "text-amber-600 dark:text-amber-400",
  },
  {
    icon: Calendar,
    title: "12-Month Payout Calendar",
    desc: "Interactive monthly dividend velocity charts, cumulative realized cash curves, and stock-by-month payout heatmaps.",
    accent: "text-cyan-600 dark:text-cyan-400",
  },
  {
    icon: Building2,
    title: "Custom PSX Watchlists",
    desc: "Monitor any PSX ticker with instant edit/delete controls, dividend cadence badges, and deep-dive popup KPI tiles.",
    accent: "text-purple-600 dark:text-purple-400",
  },
  {
    icon: ShieldCheck,
    title: "Private Multi-Tenant RLS",
    desc: "Every investor gets an isolated Supabase workspace secured with Row-Level Security and real-time multi-device sync.",
    accent: "text-emerald-600 dark:text-emerald-400",
  },
];

const PRICING_TIERS: {
  id: SaasPlan;
  name: string;
  price: string;
  period: string;
  badge?: string;
  desc: string;
  features: string[];
  highlighted?: boolean;
}[] = [
  {
    id: "free",
    name: "Starter",
    price: "PKR 0",
    period: "/month",
    desc: "Ideal for individual PSX investors getting started with dividend tracking.",
    features: [
      "Up to 15 monitored PSX tickers",
      "Full WAC cost & P&L ledger",
      "Dividend, WHT & DRIP tracking",
      "Private isolated cloud workspace",
    ],
  },
  {
    id: "pro",
    name: "Pro Investor",
    price: "PKR 1,499",
    period: "/month",
    badge: "MOST POPULAR",
    highlighted: true,
    desc: "Built for active PSX equity & dividend compounding portfolios.",
    features: [
      "Unlimited monitored PSX tickers",
      "1Y, YTD, EPS & P/E live analytics",
      "Automated PSX notice & payout sync",
      "12-month dividend calendar & JSON export",
    ],
  },
  {
    id: "wealth",
    name: "Wealth Desk",
    price: "PKR 4,999",
    period: "/month",
    desc: "For family offices, advisors, and high-net-worth PSX desks.",
    features: [
      "Everything in Pro Investor",
      "Tax & WHT/Zakat audit exports",
      "Priority PSX scraper refresh SLA",
      "Dedicated onboarding & schema support",
    ],
  },
];

export default function SaasLanding({
  onAuthSuccess,
}: {
  onAuthSuccess: () => void;
}) {
  const [theme, setTheme] = useState<"dark" | "light">("light");
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"signin" | "signup">("signup");
  const [selectedPlan, setSelectedPlan] = useState<SaasPlan>("free");

  useEffect(() => {
    const saved = localStorage.getItem("psx_rune_theme") as
      | "dark"
      | "light"
      | null;
    const initial = saved || "light";
    setTheme(initial);
    document.documentElement.setAttribute("data-theme", initial);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("psx_rune_theme", next);
    document.documentElement.setAttribute("data-theme", next);
  };

  const openAuth = (mode: "signin" | "signup", plan: SaasPlan = "free") => {
    setAuthMode(mode);
    setSelectedPlan(plan);
    setAuthModalOpen(true);
  };

  return (
    <div className="min-h-screen pb-20">
      {/* Top SaaS Navigation */}
      <header className="sticky top-0 z-40 rune-header">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500/25 via-indigo-500/15 to-amber-500/25 border border-emerald-500/30 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-base sm:text-lg font-bold tracking-tight">
                PSX Dividend Terminal
              </span>
              <span className="text-[10px] font-mono-num uppercase tracking-widest px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-700 dark:text-indigo-300 font-bold">
                SaaS
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-600 dark:text-slate-300">
            <a href="#features" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Features
            </a>
            <a href="#pricing" className="hover:text-indigo-600 dark:hover:text-indigo-400">
              Pricing
            </a>
            <Link href="/demo" className="hover:text-emerald-600 dark:hover:text-emerald-400">
              Live Demo
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={toggleTheme}
              className="rune-pill p-2 text-slate-600 dark:text-slate-300 cursor-pointer"
              title="Toggle Light / Dark Mode"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-indigo-600" />
              )}
            </button>
            <button
              onClick={() => openAuth("signin", "free")}
              className="rune-pill px-3.5 py-1.5 text-xs font-semibold cursor-pointer"
            >
              Sign In
            </button>
            <button
              onClick={() => openAuth("signup", "free")}
              className="px-4 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer transition"
            >
              Start Free
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 pb-12 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold mb-5">
          <Activity className="w-3.5 h-3.5" />
          Live Pakistan Stock Exchange (PSX) SaaS Platform
        </div>

        <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight max-w-4xl mx-auto leading-tight">
          Institutional-Grade PSX Portfolio, WAC &amp; Dividend Cloud
        </h1>

        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto mt-4">
          Track live PSX stock prices, 1Y &amp; YTD returns, EPS, P/E ratios,
          Weighted Average Cost (WAC), brokerage &amp; SST fees, and automated
          dividend payouts — isolated per user with Supabase RLS.
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 mt-7">
          <button
            onClick={() => openAuth("signup", "free")}
            className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm flex items-center gap-2 cursor-pointer transition shadow-lg shadow-indigo-500/20"
          >
            Create Free Workspace
            <ArrowRight className="w-4 h-4" />
          </button>

          <Link
            href="/demo"
            className="rune-pill px-6 py-3 text-sm font-semibold flex items-center gap-2 text-emerald-700 dark:text-emerald-300 border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20"
          >
            Launch Live Interactive Demo
          </Link>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-5 mt-8 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-emerald-500" />
            Private Per-User Workspaces
          </span>
          <span className="inline-flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5 text-indigo-500" />
            Real-Time PSX Scraper Sync
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Award className="w-3.5 h-3.5 text-amber-500" />
            WHT, Zakat &amp; DRIP Accounting
          </span>
        </div>
      </section>

      {/* Feature Grid */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="text-center mb-8">
          <span className="text-[11px] uppercase tracking-widest text-indigo-600 dark:text-indigo-400 font-bold">
            Everything Built for PSX Investors
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold mt-1">
            Designed Around Pakistan Stock Exchange Realities
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div key={f.title} className="rune-card p-5">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 flex items-center justify-center mb-3">
                  <Icon className={`w-5 h-5 ${f.accent}`} />
                </div>
                <h3 className="text-base font-bold">{f.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                  {f.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="text-center mb-8">
          <span className="text-[11px] uppercase tracking-widest text-emerald-600 dark:text-emerald-400 font-bold">
            Simple PKR Pricing
          </span>
          <h2 className="text-2xl sm:text-3xl font-bold mt-1">
            Start Free, Upgrade as Your Portfolio Grows
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PRICING_TIERS.map((tier) => (
            <div
              key={tier.id}
              className={`p-6 flex flex-col justify-between ${
                tier.highlighted ? "rune-card-indigo" : "rune-card"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-lg font-bold">{tier.name}</h3>
                  {tier.badge && (
                    <span className="text-[10px] font-mono-num font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-700 dark:text-indigo-300">
                      {tier.badge}
                    </span>
                  )}
                </div>
                <div className="mt-3 flex items-baseline gap-1">
                  <span className="text-3xl font-extrabold font-mono-num">
                    {tier.price}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {tier.period}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">
                  {tier.desc}
                </p>
                <ul className="space-y-2 mt-5 text-xs">
                  {tier.features.map((feat) => (
                    <li key={feat} className="flex items-center gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                onClick={() => openAuth("signup", tier.id)}
                className={`mt-6 w-full py-2.5 rounded-xl font-semibold text-xs cursor-pointer transition ${
                  tier.highlighted
                    ? "bg-indigo-600 hover:bg-indigo-500 text-white"
                    : "rune-pill hover:bg-slate-100 dark:hover:bg-white/10"
                }`}
              >
                Choose {tier.name}
              </button>
            </div>
          ))}
        </div>
      </section>

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authMode}
        initialPlan={selectedPlan}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={onAuthSuccess}
      />
    </div>
  );
}
