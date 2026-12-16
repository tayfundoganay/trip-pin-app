"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import AuthScreen from "./AuthScreen";
import { useUrlParam } from "@/lib/sharing";
import TripPinApp, { type AppUser } from "./TripPinApp";

// Paylaşılan seyahat sayfası yalnızca ?share= bağlantısıyla açılır.
const SharedTripView = dynamic(() => import("./SharedTripView"), { ssr: false });

const LAST_USER_KEY = "tripPin.lastUser.v1";

function lastUser(): AppUser | null {
  try {
    return JSON.parse(localStorage.getItem(LAST_USER_KEY) ?? "null") as AppUser | null;
  } catch {
    return null;
  }
}

/** Supabase ayarlıysa giriş ister; değilse uygulamayı yerel modda açar. */
export default function AuthGate() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [recovery, setRecovery] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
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
    const onOnline = () => setOnline(navigator.onLine);
    onOnline();
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOnline);
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      setSession(s);
      setReady(true);
    });
    return () => {
      data.subscription.unsubscribe();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOnline);
    };
  }, []);

  // Son giriş yapan kullanıcıyı hatırla: internet yokken oturum yenilenemezse kayıtlı pinleri yine gösterebilmek için.
  useEffect(() => {
    if (session?.user) {
      const u: AppUser = {
        id: session.user.id,
        email: session.user.email ?? "",
        displayName: (session.user.user_metadata?.display_name as string | undefined) ?? undefined,
      };
      localStorage.setItem(LAST_USER_KEY, JSON.stringify(u));
    }
  }, [session]);

  if (!supabase) return <TripPinApp user={null} />;
  if (shareToken) return <SharedTripView token={shareToken} onOpenApp={clearShare} />;
  if (!ready) return <div className="auth-page muted">Yükleniyor…</div>;
  if (recovery) return <AuthScreen recovery onDone={() => setRecovery(false)} />;
  if (!session) {
    const last = !online ? lastUser() : null;
    if (last) return <TripPinApp key={last.id} user={last} />;
    return <AuthScreen initialError={linkError} />;
  }
  return (
    <TripPinApp
      key={session.user.id}
      user={{
        id: session.user.id,
        email: session.user.email ?? "",
        displayName: (session.user.user_metadata?.display_name as string | undefined) ?? undefined,
      }}
      onSignOut={() => {
        localStorage.removeItem(LAST_USER_KEY);
        // Ortak kullanılan cihazda başkası görmesin: çevrimdışı kopyaları da sil.
        Object.keys(localStorage)
          .filter((k) => k.startsWith("tripPin.cache."))
          .forEach((k) => localStorage.removeItem(k));
        supabase?.auth.signOut();
      }}
    />
  );
}
