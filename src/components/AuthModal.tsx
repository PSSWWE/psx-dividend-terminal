"use client";

import React, { useState } from "react";
import { supabase } from "@/lib/supabase";
import { SaasPlan } from "@/lib/db-service";
import { CheckCircle2, Lock, Mail, Sparkles, User, X } from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  initialMode?: "signin" | "signup";
  initialPlan?: SaasPlan;
  onClose: () => void;
  onAuthenticated: () => void;
}

export default function AuthModal({
  isOpen,
  initialMode = "signin",
  initialPlan = "free",
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
  const [plan, setPlan] = useState<SaasPlan>(initialPlan);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  React.useEffect(() => {
    setMode(initialMode);
    setPlan(initialPlan);
    setErrorMsg(null);
    setInfoMsg(null);
  }, [initialMode, initialPlan, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          setErrorMsg(error.message);
        } else {
          onAuthenticated();
          onClose();
        }
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim() || email.split("@")[0],
              plan,
            },
          },
        });
        if (error) {
          setErrorMsg(error.message);
        } else if (data.session) {
          onAuthenticated();
          onClose();
        } else {
          setInfoMsg(
            "Account created! Check your email inbox for the confirmation link, then sign in."
          );
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="rune-card w-full max-w-md p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between pb-3 border-b border-slate-200 dark:border-white/10 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500/20 via-indigo-500/15 to-amber-500/20 border border-emerald-500/30 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-widest text-indigo-600 dark:text-indigo-400 font-bold">
                PSX Terminal SaaS
              </span>
              <h3 className="text-base font-bold">
                {mode === "signin"
                  ? "Sign In to Your Workspace"
                  : "Create Your Free Account"}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 mb-4 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode("signin");
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`py-1.5 rounded-lg cursor-pointer transition ${
              mode === "signin"
                ? "bg-white dark:bg-indigo-500/25 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setErrorMsg(null);
              setInfoMsg(null);
            }}
            className={`py-1.5 rounded-lg cursor-pointer transition ${
              mode === "signup"
                ? "bg-white dark:bg-indigo-500/25 text-slate-900 dark:text-white shadow-sm"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            Create Account
          </button>
        </div>

        {errorMsg && (
          <div className="mb-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs">
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="mb-3 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{infoMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          {mode === "signup" && (
            <>
              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ayesha Khan"
                    className="rune-input w-full pl-9 pr-3 py-2"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-500 dark:text-slate-400 mb-1">
                  Selected Plan
                </label>
                <select
                  value={plan}
                  onChange={(e) => setPlan(e.target.value as SaasPlan)}
                  className="rune-input w-full px-3 py-2"
                >
                  <option value="free">Starter — Free (PKR 0/mo)</option>
                  <option value="pro">Pro Investor — PKR 1,499/mo</option>
                  <option value="wealth">Wealth Desk — PKR 4,999/mo</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="rune-input w-full pl-9 pr-3 py-2"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-500 dark:text-slate-400 mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                minLength={6}
                className="rune-input w-full pl-9 pr-3 py-2"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs cursor-pointer transition disabled:opacity-50 mt-1"
          >
            {loading
              ? "Please wait..."
              : mode === "signin"
              ? "Sign In to Portfolio"
              : "Create SaaS Workspace"}
          </button>
        </form>
      </div>
    </div>
  );
}
