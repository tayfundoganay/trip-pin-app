"use client";

import { useEffect, useState } from "react";
import { addTripFriend, removeMember, type TripPerson } from "@/lib/sharing";
import { fetchFriendships, fetchProfiles } from "@/lib/social";
import type { Trip } from "@/lib/types";

interface Props {
  trip: Trip;
  /** Seyahatteki kişiler (sahibi ve ortaklar). */
  people: TripPerson[];
  /** Giriş yapan kullanıcı. */
  meId: string;
  /** Seyahatin sahibi giriş yapan kullanıcı mı? */
  isOwner: boolean;
  ownerId: string;
  /** Ortak eklendi ya da çıkarıldı: kişi listesini yenile. */
  onChanged: () => void;
  /** Paylaş bölümüne geç (arkadaş olmayanları bağlantıyla davet etmek için). */
  onOpenShare: () => void;
}

interface Friend {
  id: string;
  name: string;
}

/** Seyahat ekibi: arkadaşlardan ortak ekle, çıkar. */
export default function TripCrew({ trip, people, meId, isOwner, ownerId, onChanged, onOpenShare }: Props) {
  const [friends, setFriends] = useState<Friend[] | null>(null);
  const [pick, setPick] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!isOwner) return;
    let cancelled = false;
    (async () => {
      const fs = await fetchFriendships();
      const ids = fs.filter((f) => f.status === "accepted").map((f) => (f.requester === meId ? f.addressee : f.requester));
      const profiles = await fetchProfiles(ids);
      const names = new Map(profiles.map((p) => [p.user_id, p.name]));
      return ids
        .map((id) => ({ id, name: names.get(id) || "Adsız arkadaş" }))
        .sort((a, b) => a.name.localeCompare(b.name, "tr"));
    })()
      .then((l) => !cancelled && setFriends(l))
      .catch(() => !cancelled && setFriends([]));
    return () => {
      cancelled = true;
    };
  }, [isOwner, meId]);

  const crew = people.filter((p) => p.owner || p.member);
  const memberIds = new Set(people.map((p) => p.id));
  const addable = (friends ?? []).filter((f) => !memberIds.has(f.id));

  const add = async () => {
    const f = addable.find((x) => x.id === pick);
    if (!f) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await addTripFriend(trip.id, f.id);
      if (r.status === "added") {
        setMsg({ ok: true, text: `${r.name || f.name} seyahate eklendi. Seyahat artık onun Seyahatlerim listesinde de görünüyor.` });
        setPick("");
        onChanged();
      } else {
        setMsg({
          ok: false,
          text:
            r.status === "not_friend"
              ? "Yalnızca arkadaşlarını ekleyebilirsin."
              : r.status === "rate_limited"
                ? `Bugün en fazla ${r.limit ?? 30} kişiyi seyahatlere ekleyebilirsin. Yarın tekrar dene.`
                : "Seyahat bulunamadı. Biraz sonra tekrar dene.",
        });
      }
    } catch {
      setMsg({ ok: false, text: "Eklenemedi. Veritabanı güncellemesi (007 SQL) çalıştırılmış olmalı." });
    } finally {
      setBusy(false);
    }
  };

  const kick = async (p: TripPerson) => {
    if (!window.confirm(`${p.name} seyahatten çıkarılsın mı?`)) return;
    setBusy(true);
    try {
      await removeMember(ownerId, trip.id, p.id);
      onChanged();
    } catch {
      setMsg({ ok: false, text: "Çıkarılamadı, tekrar dene." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="share">
      <section className="share-box">
        <strong>👥 Seyahat ekibi ({crew.length})</strong>
        <small className="muted">Ekiptekiler yer, not, fotoğraf, bütçe ve listeleri birlikte düzenler; Yapılacaklar&apos;daki görevler kişilere atanabilir.</small>
        <ul className="member-list">
          {crew.map((p) => (
            <li key={p.id}>
              <span>
                {p.name}
                {p.id === meId ? " (sen)" : ""}
                {p.owner ? <small className="muted"> · seyahatin sahibi</small> : null}
              </span>
              {isOwner && !p.owner && (
                <button type="button" className="small" onClick={() => kick(p)} disabled={busy}>
                  Çıkar
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {isOwner ? (
        <section className="share-box">
          <strong>➕ Arkadaşını ekle</strong>
          {friends === null ? (
            <small className="muted">Arkadaşların yükleniyor…</small>
          ) : friends.length === 0 ? (
            <small className="muted">Henüz arkadaşın yok. Arkadaşlar sekmesinden arkadaş ekleyebilir ya da davet bağlantısı gönderebilirsin.</small>
          ) : addable.length === 0 ? (
            <small className="muted">Tüm arkadaşların zaten bu seyahatte.</small>
          ) : (
            <div className="link-pin">
              <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Arkadaş seç">
                <option value="">Arkadaş seç…</option>
                {addable.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <button type="button" className="small primary-small" disabled={!pick || busy} onClick={add}>
                Ekle
              </button>
            </div>
          )}
          <button type="button" className="link" onClick={onOpenShare}>
            Arkadaşın değil mi? Davet bağlantısı gönder
          </button>
          {msg && <p className={msg.ok ? "notice" : "error"}>{msg.text}</p>}
        </section>
      ) : (
        <p className="notice">Ekibi seyahatin sahibi yönetir. Seyahatten ayrılmak için Bilgi bölümünü kullanabilirsin.</p>
      )}
    </div>
  );
}
