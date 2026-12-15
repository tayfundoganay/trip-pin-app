"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import AuthScreen from "./AuthScreen";
import SharedTripView from "./SharedTripView";
import { useUrlParam } from "@/lib/sharing";
import TripPinApp from "./TripPinApp";

/** Supabase ayarlıysa giriş ister; değilse uygulamayı yerel modda açar. */
export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  // Salt okunur paylaşım bağlantısı (?share=...) giriş istemeden açılır.
  const [shareToken, clearShare] = useUrlParam("share");

  useEffect(() => {
    if (!supabase) return;
    // E-postadaki bağlantı geçersizse Supabase adrese #error=... ekleyerek geri döner.
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const errCode = hash.get("error_code") ?? hash.get("error");
    if (errCode) {
      setLinkError(
        errCode === "otp_expired"
          ? "Bu e-posta bağlantısının süresi dolmuş ya da daha önce kullanılmış. Hesabın zaten doğrulandıysa doğrudan giriş yapabilirsin; değilse giriş yapmayı dene, doğrulama e-postasını yeniden gönderebilirsin."
          : "E-posta bağlantısı açılamadı. Giriş yapmayı dene ya da yeni bir bağlantı iste.",
      );
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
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
  if (shareToken) return <SharedTripView token={shareToken} onOpenApp={clearShare} />;
  if (!ready) return <div className="auth-page muted">Yükleniyor…</div>;
  if (recovery) return <AuthScreen recovery onDone={() => setRecovery(false)} />;
  if (!session) return <AuthScreen initialError={linkError} />;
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
