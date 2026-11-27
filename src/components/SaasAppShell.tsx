"use client";

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  fetchUserPortfolioFromSupabase,
  getEmptyPortfolioState,
  UserProfile,
} from "@/lib/db-service";
import { PortfolioState } from "@/types/portfolio";
import SaasLanding from "@/components/SaasLanding";
import PortfolioTerminalClient from "@/components/PortfolioTerminalClient";
import { Sparkles } from "lucide-react";

export default function SaasAppShell() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string>("");
  const [accessToken, setAccessToken] = useState<string | undefined>(undefined);
  const [schemaReady, setSchemaReady] = useState<boolean>(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [workspaceState, setWorkspaceState] = useState<PortfolioState | null>(
    null
  );

  const loadWorkspace = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.user) {
      setUserId(null);
      setUserEmail("");
      setAccessToken(undefined);
      setWorkspaceState(null);
      setProfile(null);
      setCheckingAuth(false);
      return;
    }

    setUserId(session.user.id);
    setUserEmail(session.user.email || "");
    setAccessToken(session.access_token);

    const res = await fetchUserPortfolioFromSupabase(
      session.user.id,
      session.access_token
    );
    setSchemaReady(res.schemaReady);
    setProfile(res.profile);
    setWorkspaceState(res.state || getEmptyPortfolioState());
    setCheckingAuth(false);
  }, []);

  useEffect(() => {
    loadWorkspace();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      loadWorkspace();
    });
    return () => subscription.unsubscribe();
  }, [loadWorkspace]);

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500/25 via-indigo-500/20 to-amber-500/25 border border-emerald-500/30 flex items-center justify-center animate-pulse">
          <Sparkles className="w-5 h-5 text-emerald-500" />
        </div>
        <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
          Initializing PSX Dividend Terminal SaaS...
        </div>
      </div>
    );
  }

  if (!userId || !workspaceState) {
    return <SaasLanding onAuthSuccess={loadWorkspace} />;
  }

  return (
    <PortfolioTerminalClient
      key={userId}
      initialState={workspaceState}
      mode="saas"
      userId={userId}
      userEmail={userEmail}
      accessToken={accessToken}
      initialProfile={profile}
      schemaReady={schemaReady}
      onSignedOut={() => {
        setUserId(null);
        setWorkspaceState(null);
        setProfile(null);
      }}
    />
  );
}
