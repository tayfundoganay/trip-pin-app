import type { Tab } from "./AppHeader";

/** Telefonda alttaki menünün simgeleri (24×24, çizgi). */
const PATHS: Record<Exclude<Tab, "profile">, React.ReactNode> = {
  pins: (
    <>
      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  trips: (
    <>
      <rect x="4" y="8" width="16" height="12" rx="2.5" />
      <path d="M9 8V5.500A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.500V8M9 12v4M15 12v4" />
    </>
  ),
  stats: <path d="M5 20v-7M12 20V4M19 20v-11" />,
  friends: (
    <>
      <circle cx="9" cy="8.5" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 5.300a3.5 3.5 0 0 1 0 6.400M18.5 14.800a6.5 6.5 0 0 1 3 5.2" />
    </>
  ),
  plan: (
    <>
      <circle cx="6" cy="18" r="2.5" />
      <circle cx="18" cy="6" r="2.5" />
      <path d="M8.5 18H15a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h6.5" />
    </>
  ),
  games: (
    <>
      <rect x="2.5" y="7" width="19" height="11" rx="5.5" />
      <path d="M8 10.500v4M6 12.500h4M15 11.500h.01M17.5 13.500h.01" />
    </>
  ),
};

export default function TabIcon({ tab }: { tab: Exclude<Tab, "profile"> }) {
  return (
    <svg className="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {PATHS[tab]}
    </svg>
  );
}
