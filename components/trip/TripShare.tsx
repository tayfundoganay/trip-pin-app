"use client";

import { useEffect, useState } from "react";
import {
  createShare,
  deleteShare,
  listMembers,
  listShares,
  removeMember,
  shareUrl,
  type ShareRole,
  type TripMember,
  type TripShare as Share,
} from "@/lib/sharing";
import type { Trip } from "@/lib/types";

interface Props {
  trip: Trip;
  ownerId: string;
  /** Bağlantıyı açanlara görünen ad. */
  ownerName: string;
}

const INFO: Record<ShareRole, { title: string; desc: string }> = {
  view: {
    title: "👀 Salt okunur bağlantı",
    desc: "Bağlantıya sahip herkes giriş yapmadan seyahatin haritasını, rotasını, notlarını ve fotoğraflarını görür. Bütçe ve listeler paylaşılmaz.",
  },
  edit: {
    title: "✏️ Birlikte düzenleme daveti",
    desc: "Bağlantıyı açan kişi Trip Pin hesabıyla giriş yapınca seyahate ortak olur: yer, not, fotoğraf, bütçe ve liste ekleyip değiştirebilir. Seyahati silemez.",
  },
};

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    window.prompt("Bağlantıyı kopyala:", text);
    return false;
  }
}

/** Seyahat sahibinin paylaşım ayarları. */
export default function TripShare({ trip, ownerId, ownerName }: Props) {
  const [shares, setShares] = useState<Share[] | null>(null);
  const [members, setMembers] = useState<TripMember[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listShares(trip.id), listMembers(trip.id, ownerId)])
      .then(([s, m]) => {
        if (cancelled) return;
        setShares(s);
        setMembers(m);
      })
      .catch(() => !cancelled && setError("Paylaşım ayarları yüklenemedi. Veritabanı güncellemesi (005 SQL) çalıştırılmış olmalı."));
    return () => {
      cancelled = true;
    };
  }, [trip.id, ownerId]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch {
      setError("İşlem yapılamadı, tekrar dene.");
    } finally {
      setBusy(false);
    }
  };

  const create = (role: ShareRole) =>
    run(async () => {
      const s = await createShare(trip.id, role, ownerName);
      setShares((l) => [...(l ?? []), s]);
      await shareOrCopy(s);
    });

  const shareText = (s: Share) =>
    s.role === "view" ? `${trip.title} seyahatime göz at` : `${trip.title} seyahatini birlikte planlayalım`;
  const whatsapp = (s: Share) =>
    window.open(`https://wa.me/?text=${encodeURIComponent(`📍 ${shareText(s)}\n${shareUrl(s)}`)}`, "_blank", "noopener");

  const shareOrCopy = async (s: Share) => {
    const url = shareUrl(s);
    const text = shareText(s);
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: trip.title, text, url });
        return;
      } catch {
        // iptal: kopyalamaya geç
      }
    }
    if (await copy(url)) {
      setCopied(s.token);
      setTimeout(() => setCopied(null), 2500);
    }
  };

  const revoke = (s: Share) => {
    const msg =
      s.role === "view"
        ? "Bağlantı kapatılsın mı? Daha önce gönderdiğin bağlantı artık açılmaz."
        : "Davet bağlantısı kapatılsın mı? Mevcut ortaklar kalır, yeni kimse katılamaz.";
    if (!window.confirm(msg)) return;
    run(async () => {
      await deleteShare(s.token);
      setShares((l) => (l ?? []).filter((x) => x.token !== s.token));
    });
  };

  const kick = (m: TripMember) => {
    if (!window.confirm(`${m.member_name ?? "Bu kişi"} seyahatten çıkarılsın mı?`)) return;
    run(async () => {
      await removeMember(ownerId, trip.id, m.member_id);
      setMembers((l) => l.filter((x) => x.member_id !== m.member_id));
    });
  };

  if (error && !shares) return <p className="notice">{error}</p>;
  if (!shares) return <p className="muted">Yükleniyor…</p>;

  return (
    <div className="share">
      {(["view", "edit"] as const).map((role) => {
        const s = shares.find((x) => x.role === role);
        return (
          <section key={role} className="share-box">
            <strong>{INFO[role].title}</strong>
            <small className="muted">{INFO[role].desc}</small>
            {s ? (
              <>
                <input readOnly value={shareUrl(s)} onFocus={(e) => e.target.select()} aria-label="Bağlantı" />
                <div className="share-actions">
                  <button type="button" className="small primary-small" onClick={() => shareOrCopy(s)} disabled={busy}>
                    {copied === s.token ? "✓ Kopyalandı" : "Bağlantıyı paylaş"}
                  </button>
                  <button type="button" className="small whatsapp" onClick={() => whatsapp(s)}>
                    WhatsApp
                  </button>
                  <button type="button" className="small" onClick={() => revoke(s)} disabled={busy}>
                    Bağlantıyı kapat
                  </button>
                </div>
              </>
            ) : (
              <button type="button" className="small primary-small" onClick={() => create(role)} disabled={busy}>
                {role === "view" ? "Bağlantı oluştur" : "Davet bağlantısı oluştur"}
              </button>
            )}
          </section>
        );
      })}
      {members.length > 0 && (
        <section className="share-box">
          <strong>👥 Birlikte düzenleyenler</strong>
          <ul className="member-list">
            {members.map((m) => (
              <li key={m.member_id}>
                <span>{m.member_name ?? "Adsız"}</span>
                <button type="button" className="small" onClick={() => kick(m)} disabled={busy}>
                  Çıkar
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
