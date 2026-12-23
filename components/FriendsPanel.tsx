"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { COUNTRIES } from "@/lib/countries";
import { flagUrl } from "@/lib/games/engine";
import type { UserProfile } from "@/lib/profile";
import {
  acceptFriend,
  fetchFeed,
  fetchFriendships,
  fetchMyProfile,
  fetchProfiles,
  friendInviteUrl,
  removeFriend,
  sendFriendRequest,
  setShareActivity,
  SocialSetupError,
  syncMyProfile,
  timeAgo,
  type Activity,
  type Friendship,
  type ProfileSnapshot,
  type PublicProfile,
} from "@/lib/social";
import type { PlaceSuggestion } from "@/lib/suggestions";
import { supabase } from "@/lib/supabase";
import Avatar from "./Avatar";

export interface FriendOnMap {
  id: string;
  name: string;
  countries: string[];
}

interface Props {
  userId: string | null;
  /** Arkadaşlara görünecek profil özeti (ad, avatar, ülkeler). */
  snapshot: ProfileSnapshot;
  /** Haritada ülkeleri gösterilen arkadaş. */
  shownFriend: FriendOnMap | null;
  onShowFriend: (f: FriendOnMap | null) => void;
  /** Arkadaşlarımın bana önerdiği yerler. */
  suggestions: PlaceSuggestion[];
  suggestionsFailed: boolean;
  onReloadSuggestions: () => Promise<void>;
  onAddSuggestion: (s: PlaceSuggestion) => void;
  onShowSuggestion: (s: PlaceSuggestion) => void;
  onDismissSuggestion: (id: number) => void;
  /** ?friend=KOD bağlantısından gelen kod. */
  pendingCode?: string | null;
  onPendingCodeHandled?: () => void;
}

const countryLabel = (cc: string) => COUNTRIES[cc]?.[0] ?? cc;
const byName = (a: string, b: string) => countryLabel(a).localeCompare(countryLabel(b), "tr");
const asProfile = (p: { avatar: string | null; avatar_color: string | null }): UserProfile => ({
  interests: [],
  avatar: p.avatar ?? undefined,
  avatarColor: p.avatar_color ?? undefined,
});
const nameOf = (p?: { name: string | null } | null) => p?.name?.trim() || "Gezgin";

function Flags({ codes, max = 40 }: { codes: string[]; max?: number }) {
  if (!codes.length) return <small className="muted">–</small>;
  const shown = [...codes].sort(byName).slice(0, max);
  return (
    <div className="flag-row">
      {shown.map((cc) => (
        <span key={cc} className="flag-chip" title={countryLabel(cc)}>
          <img src={flagUrl(cc)} alt="" loading="lazy" />
          {countryLabel(cc)}
        </span>
      ))}
      {codes.length > max && <small className="muted">+{codes.length - max}</small>}
    </div>
  );
}

function activityText(a: Activity, me: boolean) {
  const place = [a.data.name, a.data.cc ? countryLabel(a.data.cc) : a.data.country].filter(Boolean).join(", ");
  // Kendi kayıtlarında ikinci tekil şahıs: "gittiğin yerlere ekledin".
  const v = (third: string, second: string) => (me ? second : third);
  switch (a.kind) {
    case "pin_visited":
      return { icon: "📍", text: `${v("gittiği yerlere ekledi", "gittiğin yerlere ekledin")}: ${place}` };
    case "pin_wish":
      return { icon: "⭐", text: `${v("gitmek istediği yerlere ekledi", "gitmek istediğin yerlere ekledin")}: ${place}` };
    case "country_new":
      return {
        icon: "🎉",
        text: `${v("ilk kez yeni bir ülkeye gitti", "ilk kez yeni bir ülkeye gittin")}: ${a.data.cc ? countryLabel(a.data.cc) : place}${a.data.name ? ` (${a.data.name})` : ""}`,
      };
    case "trip_done":
      return { icon: "✅", text: `${v("bir seyahati tamamladı", "bir seyahati tamamladın")}: ${a.data.title ?? ""}` };
    case "trip_planned":
      return { icon: "🗓️", text: `${v("yeni bir seyahat planladı", "yeni bir seyahat planladın")}: ${a.data.title ?? ""}` };
    case "trip_dream":
      return { icon: "✨", text: `${v("yeni bir hayal seyahati ekledi", "yeni bir hayal seyahati ekledin")}: ${a.data.title ?? ""}` };
  }
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    window.prompt("Kopyala:", text);
    return false;
  }
}

/** Arkadaşlar: arkadaş kodu, istekler, ülke sıralaması ve karşılaştırma, aktivite akışı. */
export default function FriendsPanel({
  userId,
  snapshot,
  shownFriend,
  onShowFriend,
  suggestions,
  suggestionsFailed,
  onReloadSuggestions,
  onAddSuggestion,
  onShowSuggestion,
  onDismissSuggestion,
  pendingCode,
  onPendingCodeHandled,
}: Props) {
  const [me, setMe] = useState<PublicProfile | null>(null);
  const [links, setLinks] = useState<Friendship[]>([]);
  const [profiles, setProfiles] = useState<Map<string, PublicProfile>>(new Map());
  const [feed, setFeed] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [setupMissing, setSetupMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(shownFriend?.id ?? null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    setError(null);
    try {
      let mine = await fetchMyProfile(userId);
      if (!mine) {
        await syncMyProfile(userId, snapshot);
        mine = await fetchMyProfile(userId);
      }
      const fr = await fetchFriendships();
      const others = [...new Set(fr.map((f) => (f.requester === userId ? f.addressee : f.requester)))];
      const accepted = fr.filter((f) => f.status === "accepted").map((f) => (f.requester === userId ? f.addressee : f.requester));
      const [ps, acts] = await Promise.all([fetchProfiles(others), fetchFeed([userId, ...accepted])]);
      setMe(mine);
      setLinks(fr);
      setProfiles(new Map(ps.map((p) => [p.user_id, p])));
      setFeed(acts);
    } catch (e) {
      if (e instanceof SocialSetupError) setSetupMissing(true);
      else setError(navigator.onLine ? "Arkadaşlar yüklenemedi. Biraz sonra tekrar dene." : "Çevrimdışısın; arkadaşlar internet gelince yüklenir.");
    } finally {
      setLoading(false);
    }
    // snapshot yalnızca ilk eklemede kullanılır; her değişiklikte yeniden yükleme yapma.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    load();
    onReloadSuggestions().catch(() => {});
  }, [load, onReloadSuggestions]);

  const add = async (raw: string) => {
    const c = raw.trim().toUpperCase();
    if (!c) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const r = await sendFriendRequest(c);
      if (r.status === "rate_limited") {
        setError(`Bugün en fazla ${r.limit ?? 20} arkadaşlık isteği gönderebilirsin. Yarın tekrar dene.`);
        return;
      }
      const n = r.name?.trim() || "Bu kişi";
      setInfo(
        r.status === "sent"
          ? `Arkadaşlık isteği gönderildi: ${n}. Kabul edince ülkelerini görebileceksin.`
          : r.status === "accepted"
            ? `Artık arkadaşsınız: ${n} 🎉`
            : r.status === "already"
              ? `Zaten arkadaşsınız: ${n}`
              : r.status === "self"
                ? "Bu senin kendi kodun. Arkadaşının kodunu yaz."
                : "Bu koda ait kimse bulunamadı. Kodu kontrol et.",
      );
      setCode("");
      if (r.status === "sent" || r.status === "accepted") await load();
    } catch (e) {
      if (e instanceof SocialSetupError) setSetupMissing(true);
      else setError("İstek gönderilemedi, tekrar dene.");
    } finally {
      setBusy(false);
    }
  };

  // Davet bağlantısıyla gelindiyse isteği otomatik gönder.
  useEffect(() => {
    if (!pendingCode || !userId || loading) return;
    onPendingCodeHandled?.();
    add(pendingCode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingCode, userId, loading]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
    } catch {
      setError("İşlem yapılamadı, tekrar dene.");
    } finally {
      setBusy(false);
    }
  };

  const friends = useMemo(
    () =>
      links
        .filter((f) => f.status === "accepted")
        .map((f) => profiles.get(f.requester === userId ? f.addressee : f.requester))
        .filter((p): p is PublicProfile => !!p),
    [links, profiles, userId],
  );
  const incoming = links.filter((f) => f.status === "pending" && f.addressee === userId);
  const outgoing = links.filter((f) => f.status === "pending" && f.requester === userId);

  const ranking = useMemo(() => {
    const mine = { user_id: userId ?? "me", name: snapshot.name, avatar: snapshot.avatar, avatar_color: snapshot.avatar_color, countries: snapshot.countries, city_count: snapshot.city_count };
    return [mine, ...friends]
      .map((p) => ({ ...p, isMe: p.user_id === userId }))
      .sort((a, b) => b.countries.length - a.countries.length || b.city_count - a.city_count);
  }, [friends, snapshot, userId]);

  const friend = friends.find((f) => f.user_id === selected) ?? null;
  const compare = useMemo(() => {
    if (!friend) return null;
    const mine = new Set(snapshot.countries);
    const theirs = new Set(friend.countries);
    return {
      both: friend.countries.filter((c) => mine.has(c)),
      onlyMe: snapshot.countries.filter((c) => !theirs.has(c)),
      onlyThem: friend.countries.filter((c) => !mine.has(c)),
      // Arkadaşın gitmek istediği, senin gittiğin ülkeler: ona tavsiye verebilirsin.
      advise: friend.wish_countries.filter((c) => mine.has(c) && !theirs.has(c)),
    };
  }, [friend, snapshot.countries]);

  if (!supabase || !userId)
    return (
      <div className="panel">
        <p className="notice">Arkadaş eklemek, ülkeleri karşılaştırmak ve akışı görmek için hesabınla giriş yapmalısın.</p>
      </div>
    );
  if (loading) return <div className="panel muted">Yükleniyor…</div>;
  if (setupMissing)
    return (
      <div className="panel">
        <p className="notice">
          Arkadaş özellikleri için veritabanı güncellemesi gerekiyor: Supabase SQL Editor'da <code>006_social_travel.sql</code> dosyasını çalıştır.
        </p>
      </div>
    );

  const inviteUrl = me?.friend_code ? friendInviteUrl(me.friend_code) : "";
  const shareInvite = async () => {
    const text = "Trip Pin'de arkadaş olalım, gezdiğimiz ülkeleri karşılaştıralım";
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: "Trip Pin", text, url: inviteUrl });
        return;
      } catch {
        // iptal: kopyalamaya geç
      }
    }
    if (await copy(inviteUrl)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="panel friends">
      {me?.friend_code && (
        <section className="share-box">
          <div className="extras-head">
            <strong>🤝 Arkadaş kodun</strong>
            <code className="friend-code">{me.friend_code}</code>
          </div>
          <small className="muted">Kodu ya da bağlantıyı arkadaşına gönder. Bağlantıyı açıp giriş yapınca sana istek gelir.</small>
          <div className="share-actions">
            <button type="button" className="small primary-small" onClick={shareInvite}>
              {copied ? "✓ Kopyalandı" : "Davet bağlantısını paylaş"}
            </button>
            <button
              type="button"
              className="small whatsapp"
              onClick={() =>
                window.open(`https://wa.me/?text=${encodeURIComponent(`📍 Trip Pin'de arkadaş olalım: ${inviteUrl}`)}`, "_blank", "noopener")
              }
            >
              WhatsApp
            </button>
          </div>
        </section>
      )}

      <form
        className="checklist-add"
        onSubmit={(e) => {
          e.preventDefault();
          add(code);
        }}
      >
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Arkadaşının kodu (ör. 7F3A9C21)"
          maxLength={12}
          autoCapitalize="characters"
          aria-label="Arkadaş kodu"
        />
        <button type="submit" className="small primary-small" disabled={busy || !code.trim()}>
          Ekle
        </button>
      </form>
      {info && <p className="notice">{info}</p>}
      {error && <p className="error">{error}</p>}

      {suggestions.length > 0 && (
        <section className="share-box">
          <strong>📬 Sana önerilen yerler</strong>
          {suggestionsFailed && <small className="error">Öneri kaldırılamadı, tekrar dene.</small>}
          <ul className="suggestion-list">
            {suggestions.map((s) => (
              <li key={s.id}>
                <button type="button" className="link" onClick={() => onShowSuggestion(s)} title="Haritada göster">
                  {[s.place.name, s.place.country].filter(Boolean).join(", ")}
                </button>
                <small className="muted">
                  {nameOf(profiles.get(s.sender))} · {timeAgo(s.created_at)}
                </small>
                {s.message && <p>“{s.message}”</p>}
                <span className="share-actions">
                  <button type="button" className="small primary-small" onClick={() => onAddSuggestion(s)}>
                    ⭐ Listeme ekle
                  </button>
                  <button type="button" className="small" onClick={() => onDismissSuggestion(s.id)}>
                    Kaldır
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {incoming.length > 0 && (
        <section className="share-box">
          <strong>📨 Arkadaşlık istekleri</strong>
          <ul className="member-list">
            {incoming.map((f) => {
              const p = profiles.get(f.requester);
              return (
                <li key={f.requester}>
                  <span className="friend-name">
                    {p && <Avatar profile={asProfile(p)} name={nameOf(p)} size={24} />} {nameOf(p)}
                  </span>
                  <span className="share-actions">
                    <button type="button" className="small primary-small" disabled={busy} onClick={() => run(() => acceptFriend(f.requester, userId))}>
                      Kabul et
                    </button>
                    <button type="button" className="small" disabled={busy} onClick={() => run(() => removeFriend(f.requester, userId))}>
                      Reddet
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {outgoing.length > 0 && (
        <ul className="member-list muted">
          {outgoing.map((f) => (
            <li key={f.addressee}>
              <span>⏳ {nameOf(profiles.get(f.addressee))} · istek gönderildi</span>
              <button type="button" className="small" disabled={busy} onClick={() => run(() => removeFriend(f.addressee, userId))}>
                Geri al
              </button>
            </li>
          ))}
        </ul>
      )}

      <section className="friend-rank">
        <div className="extras-head">
          <strong>🏆 Kim daha çok ülke gezdi?</strong>
          <button type="button" className="link small-link" onClick={() => { setLoading(true); load(); }}>
            Yenile
          </button>
        </div>
        {friends.length === 0 && <small className="muted">Henüz arkadaşın yok. Kodunu paylaş ya da arkadaşının kodunu yaz.</small>}
        <ol className="rank-list">
          {ranking.map((p, i) => (
            <li key={p.user_id} className={`${p.isMe ? "me" : ""}${selected === p.user_id ? " on" : ""}`}>
              <button
                type="button"
                disabled={p.isMe}
                onClick={() => {
                  const next = selected === p.user_id ? null : p.user_id;
                  setSelected(next);
                  const f = friends.find((x) => x.user_id === next);
                  onShowFriend(f ? { id: f.user_id, name: nameOf(f), countries: f.countries } : null);
                }}
              >
                <span className="rank-n">{i < 3 && ranking.length > 1 ? ["🥇", "🥈", "🥉"][i] : i + 1}</span>
                <Avatar profile={asProfile(p)} name={nameOf(p)} size={28} />
                <span className="rank-name">{p.isMe ? `${nameOf(p)} (sen)` : nameOf(p)}</span>
                <span className="rank-score">
                  <strong>{p.countries.length}</strong> ülke
                  <small className="muted"> · {p.city_count} şehir</small>
                </span>
              </button>
            </li>
          ))}
        </ol>
        {friends.length > 0 && !friend && <small className="muted">Karşılaştırmak ve ülkelerini haritada görmek için bir arkadaşına dokun.</small>}
      </section>

      {friend && compare && (
        <section className="share-box compare">
          <div className="extras-head">
            <strong>
              Sen {snapshot.countries.length} · {nameOf(friend)} {friend.countries.length}
            </strong>
            <small className="muted">ülke</small>
          </div>
          <p className="muted compare-line">
            {snapshot.countries.length === friend.countries.length
              ? "Berabersiniz!"
              : snapshot.countries.length > friend.countries.length
                ? `${snapshot.countries.length - friend.countries.length} ülke öndesin.`
                : `${nameOf(friend)} ${friend.countries.length - snapshot.countries.length} ülke önde.`}
          </p>
          <label className="layer-row">
            <input
              type="checkbox"
              checked={shownFriend?.id === friend.user_id}
              onChange={(e) =>
                onShowFriend(e.target.checked ? { id: friend.user_id, name: nameOf(friend), countries: friend.countries } : null)
              }
            />
            <span className="swatch friend" /> Ülkelerini haritada mor göster
          </label>
          <span className="label">🤝 İkinizin de gittiği ({compare.both.length})</span>
          <Flags codes={compare.both} />
          <span className="label">🧭 Yalnızca senin gittiğin ({compare.onlyMe.length})</span>
          <Flags codes={compare.onlyMe} />
          <span className="label">✈️ Yalnızca {nameOf(friend)} gitti ({compare.onlyThem.length})</span>
          <Flags codes={compare.onlyThem} />
          {compare.advise.length > 0 && (
            <>
              <span className="label">💡 {nameOf(friend)} gitmek istiyor, sen gittin: tavsiye verebilirsin</span>
              <Flags codes={compare.advise} />
            </>
          )}
          <button
            type="button"
            className="link small-link danger-link"
            disabled={busy}
            onClick={() => {
              if (!window.confirm(`${nameOf(friend)} arkadaşlarından çıkarılsın mı?`)) return;
              setSelected(null);
              if (shownFriend?.id === friend.user_id) onShowFriend(null);
              run(() => removeFriend(friend.user_id, userId));
            }}
          >
            Arkadaşlıktan çıkar
          </button>
        </section>
      )}

      <section className="feed">
        <div className="extras-head">
          <strong>📰 Akış</strong>
          {me && (
            <label className="feed-toggle">
              <input
                type="checkbox"
                checked={me.share_activity !== false}
                onChange={(e) => {
                  const on = e.target.checked;
                  setMe({ ...me, share_activity: on });
                  setShareActivity(userId, on).catch(() => setError("Ayar kaydedilemedi."));
                }}
              />
              <small>Arkadaşlarım görsün</small>
            </label>
          )}
        </div>
        {feed.length === 0 ? (
          <small className="muted">
            Henüz bir şey yok. Sen ya da arkadaşların pin bıraktıkça, seyahat tamamladıkça burada görünür.
          </small>
        ) : (
          <ul className="feed-list">
            {feed.map((a) => {
              const isMe = a.user_id === userId;
              const p = isMe ? null : profiles.get(a.user_id);
              const t = activityText(a, isMe);
              return (
                <li key={a.id}>
                  {isMe ? (
                    <Avatar profile={asProfile(snapshot)} name={nameOf(snapshot)} size={30} />
                  ) : (
                    <Avatar profile={asProfile(p ?? { avatar: null, avatar_color: null })} name={nameOf(p)} size={30} />
                  )}
                  <div>
                    <span>
                      <strong>{isMe ? "Sen" : nameOf(p)}</strong> {t.text} {t.icon}
                    </span>
                    <small className="muted">{timeAgo(a.created_at)}</small>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {me?.share_activity === false && (
          <small className="muted">Aktivite paylaşımın kapalı: yeni pinlerin ve seyahatlerin arkadaşlarının akışına düşmez.</small>
        )}
      </section>
    </div>
  );
}
