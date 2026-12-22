"use client";

import { useEffect } from "react";
import { acceptInvite, useUrlParam } from "@/lib/sharing";

/**
 * Birlikte düzenleme daveti (?join=...): giriş yapınca seyahate katılır, ortak seyahatleri yeniler ve seyahati açar.
 * Sonuç `onNotice` ile kullanıcıya bildirilir.
 */
export function useJoinInvite(
  signedIn: boolean,
  reloadShared: () => void,
  onJoined: (tripId: string) => void,
  onNotice: (msg: string) => void,
) {
  const [joinToken, clearJoin] = useUrlParam("join");
  useEffect(() => {
    if (!joinToken || !signedIn) return;
    clearJoin();
    acceptInvite(joinToken)
      .then((r) => {
        if (!r) {
          onNotice("Bu davet bağlantısı artık geçerli değil. Seyahatin sahibinden yeni bir bağlantı iste.");
          return;
        }
        if (r.own) {
          onJoined(r.trip_id);
          onNotice("Bu senin kendi seyahatinin davet bağlantısı.");
          return;
        }
        reloadShared();
        onJoined(r.trip_id);
        onNotice("Seyahate katıldın. Artık birlikte düzenleyebilirsiniz.");
      })
      .catch(() => onNotice("Davete katılınamadı. Biraz sonra tekrar dene."));
    // onJoined ve onNotice yalnızca durum ayarlayıcılarını çağırır; her çizimde yeniden oluşmaları etkiyi tetiklemesin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [joinToken, signedIn, clearJoin, reloadShared]);
}
