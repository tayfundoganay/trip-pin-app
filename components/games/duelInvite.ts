"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

// Düello davet bağlantısı (?duel=KOD). Oyun kodundan ayrı tutulur; ana ekran oyunları
// yüklemeden davet kodunu okuyabilir.

export const cleanRoomCode = (s: string) =>
  s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);

export function useDuelInvite(): [string | null, () => void] {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("duel");
    if (c) setCode(cleanRoomCode(c));
  }, []);
  const clear = useCallback(() => {
    setCode(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("duel");
    window.history.replaceState(null, "", url.toString());
  }, []);
  return useMemo(() => [code, clear], [code, clear]);
}
