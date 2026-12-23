"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { PublicProfile } from "@/lib/social";
import { fetchFriends, suggestPlace } from "@/lib/suggestions";
import type { Pin } from "@/lib/types";

interface Props {
  pin: Pin;
  userId: string;
  onClose: () => void;
}

/** Pini bir arkadaşa önerir: arkadaş seçilir, istenirse kısa bir mesaj yazılır. */
export default function SuggestPlaceModal({ pin, userId, onClose }: Props) {
  const [friends, setFriends] = useState<PublicProfile[] | null>(null);
  const [friendId, setFriendId] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchFriends(userId)
      .then((l) => {
        if (cancelled) return;
        setFriends(l);
        if (l.length === 1) setFriendId(l[0].user_id);
      })
      .catch(() => !cancelled && setError("Arkadaşların yüklenemedi. Biraz sonra tekrar dene."));
    return () => {
      cancelled = true;
    };
  }, [userId]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const nameOf = (id: string) => friends?.find((f) => f.user_id === id)?.name?.trim() || "Gezgin";
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await suggestPlace(friendId, pin, message);
      if (r.status === "sent") setSent(nameOf(friendId));
      else
        setError(
          r.status === "already"
            ? `Bu yeri ${nameOf(friendId)} için zaten önermişsin; henüz yanıtlamadı.`
            : r.status === "rate_limited"
              ? `Bugün en fazla ${r.limit ?? 30} yer önerebilirsin. Yarın tekrar dene.`
              : r.status === "not_friend"
                ? "Bu kişiyle artık arkadaş değilsiniz."
                : "Bu yer önerilemedi.",
        );
    } catch {
      setError("Öneri gönderilemedi, tekrar dene.");
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        className="modal trip-form"
        role="dialog"
        aria-modal="true"
        aria-labelledby="suggest-title"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <div className="modal-head">
          <h2 id="suggest-title">{pin.name}: arkadaşına öner</h2>
          <button type="button" className="modal-close" aria-label="Kapat" onClick={onClose}>
            ✕
          </button>
        </div>
        {sent ? (
          <p className="notice" role="status">
            ✓ {pin.name}, {sent} adlı arkadaşına önerildi.
          </p>
        ) : !friends && !error ? (
          <p className="muted">Arkadaşların yükleniyor…</p>
        ) : friends?.length === 0 ? (
          <p className="notice">Henüz arkadaşın yok. Arkadaşlar sekmesinden kodunu paylaşabilirsin.</p>
        ) : (
          friends && (
            <>
              <label>
                Arkadaşın
                <select value={friendId} onChange={(e) => setFriendId(e.target.value)} required>
                  <option value="" disabled>
                    Seç…
                  </option>
                  {friends.map((f) => (
                    <option key={f.user_id} value={f.user_id}>
                      {nameOf(f.user_id)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Mesaj (isteğe bağlı)
                <textarea rows={3} maxLength={280} value={message} placeholder="Neden gitmeli?" onChange={(e) => setMessage(e.target.value)} />
              </label>
              <p className="hint">Yalnızca yerin adı ve konumu gider; notun, fotoğrafların ve tarihin paylaşılmaz.</p>
            </>
          )
        )}
        {error && <p className="error">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="secondary" onClick={onClose}>
            {sent ? "Kapat" : "Vazgeç"}
          </button>
          {!sent && (
            <button type="submit" className="primary" disabled={!friendId || busy}>
              {busy ? "Gönderiliyor…" : "Öner"}
            </button>
          )}
        </div>
      </form>
    </div>,
    document.body,
  );
}
