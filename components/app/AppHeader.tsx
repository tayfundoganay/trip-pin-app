"use client";

import { PLAN_API_URL } from "@/lib/aiPlan";
import type { UserProfile } from "@/lib/profile";
import type { useTheme } from "@/lib/theme";
import Avatar from "../Avatar";

/** "profile" üst menüde değil, sağ üstteki avatar düğmesiyle açılır. */
export type Tab = "pins" | "trips" | "stats" | "friends" | "plan" | "games" | "profile";

const ALL_TABS: { id: Tab; label: string; short: string }[] = [
  { id: "pins", label: "Pinlerim", short: "Pinler" },
  { id: "trips", label: "Seyahatlerim", short: "Seyahat" },
  { id: "stats", label: "İstatistik", short: "İstatistik" },
  { id: "friends", label: "Arkadaşlar", short: "Arkadaş" },
  { id: "plan", label: "Rota planla", short: "Rota" },
  { id: "games", label: "Oyunlar", short: "Oyun" },
];

// Yapay zeka rota planlayıcı yalnızca servis adresi (PLAN_API_URL) tanımlıyken görünür; kod yerinde durur.
const TABS = PLAN_API_URL ? ALL_TABS : ALL_TABS.filter((t) => t.id !== "plan");

interface Props {
  tab: Tab;
  onTab: (t: Tab) => void;
  profile: UserProfile;
  displayName: string;
  theme: ReturnType<typeof useTheme>;
  /** Yalnızca giriş yapılmışsa "Çıkış" düğmesi görünür. */
  signedIn: boolean;
  /** Arkadaşlar sekmesindeki sayı: bekleyen yer önerileri. */
  friendBadge?: number;
  onSignOut?: () => void;
}

/** Üst çubuk: marka, sekmeler, profil, tema ve çıkış düğmeleri. */
export default function AppHeader({ tab, onTab, profile, displayName, theme, signedIn, friendBadge = 0, onSignOut }: Props) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo">📍</span> <span className="brand-text">Trip Pin</span>
      </div>
      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} type="button" className={tab === t.id ? "on" : ""} onClick={() => onTab(t.id)}>
            <span className="tab-long">{t.label}</span>
            <span className="tab-short">{t.short}</span>
            {t.id === "friends" && friendBadge > 0 && (
              <span className="tab-badge" aria-label={`${friendBadge} yeni öneri`}>
                {friendBadge}
              </span>
            )}
          </button>
        ))}
      </nav>
      <div className="account">
        <button
          type="button"
          className={`profile-btn${tab === "profile" ? " on" : ""}`}
          onClick={() => onTab("profile")}
          title="Profilim"
        >
          <Avatar profile={profile} name={displayName || "Gezgin"} size={28} />
          <span className="account-email">{displayName || "Profilim"}</span>
        </button>
        <button
          type="button"
          className="theme-btn"
          onClick={theme.cycle}
          title={theme.mode === "auto" ? "Tema: cihaza göre" : theme.mode === "dark" ? "Tema: koyu" : "Tema: açık"}
          aria-label="Temayı değiştir"
          suppressHydrationWarning
        >
          {theme.mode === "auto" ? "🌓" : theme.dark ? "🌙" : "☀️"}
        </button>
        {signedIn && <button type="button" onClick={onSignOut}>Çıkış</button>}
      </div>
    </header>
  );
}
