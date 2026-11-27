"use client";

import React, { useState } from "react";
import { supabase } from "@/lib/supabase";
import { SaasPlan, UserProfile } from "@/lib/db-service";
import { Check, Copy, Database, LogOut, ShieldCheck, User, X } from "lucide-react";

interface Props {
  isOpen: boolean;
  userEmail: string;
  userId: string;
  profile: UserProfile | null;
  schemaReady: boolean;
  onClose: () => void;
  onProfileUpdated: (profile: UserProfile) => void;
  onSignedOut: () => void;
}

export default function SaasAccountModal({
  isOpen,
  userEmail,
  userId,
  profile,
  schemaReady,
  onClose,
  onProfileUpdated,
  onSignedOut,
}: Props) {
  const [fullName, setFullName] = useState(
    profile?.fullName || userEmail.split("@")[0] || ""
  );
  const [plan, setPlan] = useState<SaasPlan>(profile?.plan || "free");
  const [filerStatus, setFilerStatus] = useState<"filer" | "non_filer">(
    profile?.filerStatus || "filer"
  );
  const [saving, setSaving] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  React.useEffect(() => {
    setFullName(profile?.fullName || userEmail.split("@")[0] || "");
    setPlan(profile?.plan || "free");
    setFilerStatus(profile?.filerStatus || "filer");
  }, [profile, userEmail, isOpen]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schemaReady) return;
    setSaving(true);
    try {
      await supabase.from("profiles").upsert({
        id: userId,
        email: userEmail,
        full_name: fullName.trim() || userEmail.split("@")[0],
        plan,
        filer_status: filerStatus,
        updated_at: new Date().toISOString(),
      });
      await supabase.from("psx_settings").upsert({
        user_id: userId,
        default_filer_wht_rate: filerStatus === "filer" ? 0.15 : 0.3,
        updated_at: new Date().toISOString(),
      });
      onProfileUpdated({
        id: userId,
        email: userEmail,
        fullName: fullName.trim() || userEmail.split("@")[0],
        plan,
        filerStatus,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleCopyEnv = () => {
    navigator.clipboard.writeText(
      "NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co\nNEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY"
    );
    setCopiedEnv(true);
    setTimeout(() => setCopiedEnv(false), 2000);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="rune-card w-full max-w-lg p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between pb-3 border-b border-slate-200 dark:border-white/10 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center">
              <User className="w-4 h-4 text-indigo-600 dark:text-indigo-300" />
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-widest text-indigo-600 dark:text-indigo-400 font-bold">
                SaaS Account &amp; Workspace
              </span>
              <h3 className="text-base font-bold">{userEmail}</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Multi-Tenant Schema Status */}
        <div
          className={`p-3 rounded-xl border text-xs mb-4 ${
            schemaReady
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
              : "bg-amber-500/10 border-amber-500/30 text-amber-800 dark:text-amber-300"
          }`}
        >
          <div className="flex items-center gap-2 font-bold">
            {schemaReady ? (
              <>
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Isolated Multi-Tenant Supabase RLS Active
              </>
            ) : (
              <>
                <Database className="w-4 h-4 shrink-0" />
                Database Migration Required for Your Own Supabase Project
              </>
            )}
          </div>
          {!schemaReady && (
            <div className="mt-2 space-y-2 text-[11px] leading-relaxed">
              <p>
                Your app is still pointed at the legacy database without{" "}
                <code>user_id</code> RLS columns. To isolate user accounts:
              </p>
              <ol className="list-decimal ml-4 space-y-1">
                <li>
                  Create a new Supabase project and run{" "}
                  <code>supabase/saas-schema.sql</code> in its SQL Editor.
                </li>
                <li>
                  Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                  <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in Vercel Project
                  Settings → Environment Variables and redeploy.
                </li>
              </ol>
              <button
                type="button"
                onClick={handleCopyEnv}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-500/40 font-semibold cursor-pointer mt-1"
              >
                {copiedEnv ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Copied Vercel Env Template
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Vercel Env Vars Template
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSave} className="space-y-3 text-xs">
          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1">
              Display Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="rune-input w-full px-3 py-2"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                Subscription Plan
              </label>
              <select
                value={plan}
                onChange={(e) => setPlan(e.target.value as SaasPlan)}
                className="rune-input w-full px-3 py-2"
              >
                <option value="free">Starter (Free)</option>
                <option value="pro">Pro Investor</option>
                <option value="wealth">Wealth Desk</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-500 dark:text-slate-400 mb-1">
                PSX Tax Filer Status
              </label>
              <select
                value={filerStatus}
                onChange={(e) =>
                  setFilerStatus(e.target.value as "filer" | "non_filer")
                }
                className="rune-input w-full px-3 py-2"
              >
                <option value="filer">Filer (15% Dividend WHT)</option>
                <option value="non_filer">Non-Filer (30% Dividend WHT)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={async () => {
                await supabase.auth.signOut();
                onSignedOut();
                onClose();
              }}
              className="rune-pill px-4 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rune-pill px-4 py-2 text-xs text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                Close
              </button>
              {schemaReady && (
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Settings"}
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
