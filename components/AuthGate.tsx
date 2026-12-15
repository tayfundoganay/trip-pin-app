"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import AuthScreen from "./AuthScreen";
import TripPinApp from "./TripPinApp";

/** Supabase ayarlıysa giriş ister; değilse uygulamayı yerel modda açar. */
export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setSession(s);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabase) return <TripPinApp user={null} />;
  if (!ready) return <div className="auth-page muted">Yükleniyor…</div>;
  if (recovery) return <AuthScreen recovery onDone={() => setRecovery(false)} />;
  if (!session) return <AuthScreen />;
  return (
    <TripPinApp
      key={session.user.id}
      user={{
        id: session.user.id,
        email: session.user.email ?? "",
        displayName: (session.user.user_metadata?.display_name as string | undefined) ?? undefined,
      }}
      onSignOut={() => supabase?.auth.signOut()}
    />
  );
}
