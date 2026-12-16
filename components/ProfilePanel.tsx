"use client";

import { useEffect, useMemo, useState } from "react";
import { COUNTRIES } from "@/lib/countries";
import { isDoneTrip } from "@/lib/tripStatus";
import {
  AVATAR_COLORS,
  AVATARS,
  BUDGETS,
  COMPANIONS,
  INTERESTS,
  interestLabel,
  PACES,
  profileCompleteness,
  SEASONS,
  TRIP_LENGTHS,
  type DreamPlace,
  type Interest,
  type UserProfile,
} from "@/lib/profile";
import { DELETE_CONFIRM_WORD } from "@/lib/account";
import { dreamLabel } from "@/lib/dream";
import DreamCard from "./DreamCard";
import LanguagePicker from "./LanguagePicker";
import { topInferred, type Recommendation, type TravelHistory } from "@/lib/recommend";
import { READY_TRIPS } from "@/lib/readyTrips";
import { continentStats } from "@/lib/stats";
import { isIos, useInstallPrompt } from "@/lib/pwa";
import type { ThemeMode } from "@/lib/theme";
import type { Pin, Trip } from "@/lib/types";
import { matchClass } from "./ReadyTrips";
import PlaceSearch from "./PlaceSearch";

interface Props {
  profile: UserProfile;
  loaded: boolean;
  displayName: string;
  email?: string;
  /** Kaydeder; hata mesajı ya da null döner. */
  onSave: (p: UserProfile, displayName: string) => Promise<string | null>;
  pins: Pin[];
  trips: Trip[];
  history: TravelHistory;
  /** Puana göre sıralı öneriler. */
  recommendations: Recommendation[];
  onOpenReady: (id: string) => void;
  themeMode: ThemeMode;
  onThemeMode: (m: ThemeMode) => void;
  onExportJson: () => Promise<void>;
  onExportCsv: () => void;
  /** Hayalindeki yer için hayal seyahati oluşturur. */
  onCreateDreamTrip: (d: DreamPlace) => void;
  onOpenTrip: (id: string) => void;
  /** Hesabı ve tüm verileri kalıcı olarak siler; hata mesajı ya da null döner. Yalnızca girişli hesapta verilir. */
  onDeleteAccount?: () => Promise<string | null>;
}

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const collator = new Intl.Collator("tr");
const COUNTRY_OPTIONS = Object.entries(COUNTRIES)
  .filter(([, [, , ind]]) => ind === 1)
  .map(([code, [name]]) => ({ code, name }))
  .sort((a, b) => collator.compare(a.name, b.name));

function toggleIn<T>(list: T[] | undefined, v: T) {
  const l = list ?? [];
  return l.includes(v) ? l.filter((x) => x !== v) : [...l, v];
}

export function Avatar({ profile, name, size = 40 }: { profile: UserProfile; name: string; size?: number }) {
  const initial = name.trim().charAt(0).toLocaleUpperCase("tr") || "?";
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: size * (profile.avatar ? 0.55 : 0.45), background: profile.avatarColor ?? "#2563eb" }}
      aria-hidden
    >
      {profile.avatar ?? initial}
    </span>
  );
}

export default function ProfilePanel({
  profile,
  loaded,
  displayName,
  email,
  onSave,
  pins,
  trips,
  history,
  recommendations,
  onOpenReady,
  themeMode,
  onThemeMode,
  onExportJson,
  onExportCsv,
  onCreateDreamTrip,
  onOpenTrip,
  onDeleteAccount,
}: Props) {
  const [exporting, setExporting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteText, setDeleteText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const { install, installed } = useInstallPrompt();
  const [ios, setIos] = useState(false);
  useEffect(() => setIos(isIos()), []);
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [name, setName] = useState(displayName);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | string>("idle");
  // Profil yüklendiğinde (ya da başka cihazdan değiştiğinde) formu güncelle.
  useEffect(() => setDraft(profile), [profile]);
  useEffect(() => setName(displayName), [displayName]);

  const dirty = JSON.stringify({ ...draft, updatedAt: 0 }) !== JSON.stringify({ ...profile, updatedAt: 0 }) || name.trim() !== displayName;
  const set = (patch: Partial<UserProfile>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setStatus("idle");
  };

  const save = async () => {
    setStatus("saving");
    const err = await onSave(draft, name.replace(/\s+/g, " ").trim().slice(0, 24));
    setStatus(err ?? "saved");
  };

  const stats = useMemo(() => {
    const cs = continentStats(pins);
    return {
      countries: cs.reduce((s, c) => s + c.countries.length, 0),
      places: cs.reduce((s, c) => s + c.placeCount, 0),
      continents: cs.filter((c) => c.countries.length + c.territories.length > 0).length,
      trips: trips.filter((t) => isDoneTrip(t)).length,
      dreams: trips.filter((t) => t.kind === "dream").length,
      wish: pins.filter((p) => p.status === "wishlist").length,
      topContinent: [...cs].sort((a, b) => b.placeCount - a.placeCount)[0],
    };
  }, [pins, trips]);

  const inferred = topInferred(history, 4);
  const complete = Math.round(profileCompleteness(draft) * 100);
  const homeCountry = draft.homeCountry ? COUNTRIES[draft.homeCountry]?.[0] : null;
  const top = recommendations.filter((r) => r.confident).slice(0, 3);
  const years = draft.birthYear ? new Date().getFullYear() - draft.birthYear : null;

  if (!loaded) return <div className="panel muted">Profil yükleniyor…</div>;

  return (
    <div className="panel profile">
      <section className="profile-card">
        <Avatar profile={draft} name={name || "Gezgin"} size={64} />
        <div className="profile-id">
          <strong>{name || "Gezgin"}</strong>
          <small className="muted">
            {[draft.hometown, homeCountry].filter(Boolean).join(", ") || "Memleketini ekle"}
            {years ? ` · ${years} yaşında` : ""}
          </small>
          {draft.bio && <p>{draft.bio}</p>}
        </div>
      </section>

      <div className="stats profile-stats">
        <div>
          <strong>{stats.countries}</strong>
          <span>ülke</span>
        </div>
        <div>
          <strong>{stats.places}</strong>
          <span>şehir/yer</span>
        </div>
        <div>
          <strong>{stats.trips}</strong>
          <span>seyahat</span>
        </div>
        <div>
          <strong>{stats.dreams}</strong>
          <span>hayal</span>
        </div>
      </div>

      <div className="world-progress">
        <div className="world-head">
          <strong>Profilin %{complete} tamam</strong>
          <span className="muted">{complete < 100 ? "Doldurdukça öneriler isabetlenir" : "Harika!"}</span>
        </div>
        <div className="bar">
          <span style={{ width: `${complete}%` }} />
        </div>
      </div>

      {top.length > 0 && (
        <section className="profile-section">
          <h3>🎯 Sana özel rota önerileri</h3>
          <ul className="profile-recs">
            {top.map((r) => {
              const rt = READY_TRIPS.find((t) => t.id === r.id)!;
              return (
                <li key={r.id}>
                  <button type="button" onClick={() => onOpenReady(r.id)}>
                    <span className="ready-cover small" style={{ background: rt.cover }} aria-hidden>
                      {rt.emoji}
                    </span>
                    <span className="ready-meta">
                      <strong>{rt.plan.title}</strong>
                      <small className="muted">{r.reasons[0] ?? r.label}</small>
                    </span>
                    <span className={`match ${matchClass(r.score)}`}>%{r.score}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          <small className="muted">Rotayı açınca neden önerildiğini ve sana göre uyarlanmış hâlini görebilirsin.</small>
        </section>
      )}

      {profile.dream && (
        <DreamCard
          dream={profile.dream}
          home={profile.homePlace}
          history={history}
          trips={trips}
          recommendations={recommendations}
          onOpenReady={onOpenReady}
          onCreateDreamTrip={onCreateDreamTrip}
          onOpenTrip={onOpenTrip}
        />
      )}

      {(inferred.length > 0 || !!stats.topContinent?.placeCount) && (
        <section className="profile-section">
          <h3>🔎 Gezilerinden çıkardıklarımız</h3>
          {stats.topContinent && stats.topContinent.placeCount > 0 && (
            <p className="hint">
              En çok {stats.topContinent.name} gezmişsin ({stats.topContinent.placeCount} yer). {stats.wish > 0 && `İstek listende ${stats.wish} yer var.`}
            </p>
          )}
          {inferred.length > 0 && (
            <>
              <p className="hint">Gittiğin yerlere bakılırsa şunları seviyorsun. Katılıyorsan ilgi alanlarına ekle:</p>
              <div className="chips">
                {inferred.map((i) => {
                  const on = draft.interests.includes(i);
                  return (
                    <button key={i} type="button" className={`chip${on ? " on" : ""}`} onClick={() => set({ interests: toggleIn(draft.interests, i) })}>
                      {on ? "✓ " : "＋ "}
                      {interestLabel(i)}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      <section className="profile-section">
        <h3>👤 Kişisel bilgiler</h3>
        <div className="profile-form">
          <label>
            Görünen ad
            <input value={name} maxLength={24} placeholder="Oyunlarda ve paylaşımlarda görünür" onChange={(e) => { setName(e.target.value); setStatus("idle"); }} />
          </label>
          <div className="field">
            <span className="label">Avatar</span>
            <div className="avatar-picker">
              {AVATARS.map((a) => (
                <button key={a} type="button" className={draft.avatar === a ? "on" : ""} onClick={() => set({ avatar: draft.avatar === a ? undefined : a })} aria-label={`Avatar ${a}`}>
                  {a}
                </button>
              ))}
            </div>
            <div className="color-picker">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={(draft.avatarColor ?? AVATAR_COLORS[0]) === c ? "on" : ""}
                  style={{ background: c }}
                  onClick={() => set({ avatarColor: c })}
                  aria-label={`Renk ${c}`}
                />
              ))}
            </div>
          </div>
          <div className="row2">
            <div className="home-pick">
              <span className="label">Ana şehrin</span>
              {draft.homePlace ? (
                <div className="home-chosen">
                  <strong>🏠 {draft.homePlace.name}</strong>
                  <button type="button" className="link small-link" onClick={() => set({ homePlace: undefined })}>
                    Değiştir
                  </button>
                </div>
              ) : (
                <PlaceSearch
                  scope="city"
                  placeholder="Yaşadığın şehri ara…"
                  onSelect={(r) =>
                    set({
                      homePlace: { name: r.name, lat: r.lat, lng: r.lng, country: r.country, countryCode: r.countryCode },
                      hometown: r.name.slice(0, 40),
                      ...(r.countryCode && COUNTRIES[r.countryCode] ? { homeCountry: r.countryCode } : {}),
                    })
                  }
                />
              )}
              <small className="muted">Seyahatlerin aksi belirtilmedikçe buradan başlar ve burada biter. Gezilen yerlere sayılmaz.</small>
            </div>
            <label>
              Ülke
              <select value={draft.homeCountry ?? ""} onChange={(e) => set({ homeCountry: e.target.value || undefined })}>
                <option value="">Seç</option>
                {COUNTRY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="row2">
            <label>
              Doğum yılı
              <input
                type="number"
                inputMode="numeric"
                min={1920}
                max={new Date().getFullYear()}
                value={draft.birthYear ?? ""}
                placeholder="İsteğe bağlı"
                onChange={(e) => {
                  const y = Number(e.target.value);
                  set({ birthYear: e.target.value && y > 1900 ? y : undefined });
                }}
              />
            </label>
            <div />
          </div>
          <div className="field">
            <span className="label">Konuştuğun diller</span>
            <LanguagePicker value={draft.spokenLanguages ?? []} onChange={(v) => set({ spokenLanguages: v, languages: undefined })} />
            <small className="muted">Önerilerde ve seyahatin yerel ipuçlarında orada anlaşıp anlaşamayacağını göstermek için kullanılır.</small>
          </div>
          <div className="field">
            <span className="label">Hayalindeki yer</span>
            {draft.dream ? (
              <div className="home-chosen">
                <strong>
                  <img className="search-flag" src={`${BASE_PATH}/flags/${draft.dream.countryCode.toLowerCase()}.svg`} alt="" /> {dreamLabel(draft.dream)}
                </strong>
                <button type="button" className="link small-link" onClick={() => set({ dream: undefined, dreamPlace: undefined })}>
                  Değiştir
                </button>
              </div>
            ) : (
              <>
                <PlaceSearch
                  scope="city"
                  placeholder={draft.dreamPlace ? `"${draft.dreamPlace}" için şehir ya da ülke seç…` : "Bir şehir ya da ülke ara…"}
                  onSelect={(r) =>
                    r.countryCode &&
                    set({ dream: { kind: "city", name: r.name, countryCode: r.countryCode, lat: r.lat, lng: r.lng }, dreamPlace: undefined })
                  }
                  onSelectCountry={(code, cname) => set({ dream: { kind: "country", name: cname, countryCode: code }, dreamPlace: undefined })}
                />
                {draft.dreamPlace && <small className="muted">Önceden yazdığın: “{draft.dreamPlace}”. Listeden seçersen önerilerde kullanılabilir.</small>}
              </>
            )}
            <small className="muted">O ülkedeki hazır rotalar önerilerde öne çıkar; tek dokunuşla hayal seyahatine ya da hedefe dönüştürebilirsin.</small>
          </div>
          <label>
            Hakkımda
            <textarea rows={2} maxLength={200} value={draft.bio ?? ""} placeholder="Kısaca nasıl bir gezginsin?" onChange={(e) => set({ bio: e.target.value || undefined })} />
          </label>
          {email && <small className="muted">Hesap: {email}</small>}
        </div>
      </section>

      <section className="profile-section">
        <h3>🧳 Seyahat tarzın</h3>
        <p className="hint">Hazır rotalar bu tercihlere ve gittiğin yerlere göre sıralanır ve uyarlanır.</p>
        <div className="field">
          <span className="label">İlgi alanların (birden çok seçebilirsin)</span>
          <div className="chips">
            {INTERESTS.map((i) => (
              <button
                key={i.id}
                type="button"
                className={`chip${draft.interests.includes(i.id) ? " on" : ""}`}
                onClick={() => set({ interests: toggleIn<Interest>(draft.interests, i.id) })}
              >
                {i.emoji} {i.label}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="label">Bütçe</span>
          <div className="segmented small">
            {BUDGETS.map((b) => (
              <button key={b.id} type="button" title={b.hint} className={draft.budget === b.id ? "on" : ""} onClick={() => set({ budget: draft.budget === b.id ? undefined : b.id })}>
                {"₺".repeat(b.id)} {b.label}
              </button>
            ))}
          </div>
          {draft.budget && <small className="muted">{BUDGETS.find((b) => b.id === draft.budget)?.hint}</small>}
        </div>
        <div className="field">
          <span className="label">Tempo</span>
          <div className="segmented small">
            {PACES.map((p) => (
              <button key={p.id} type="button" title={p.hint} className={draft.pace === p.id ? "on" : ""} onClick={() => set({ pace: draft.pace === p.id ? undefined : p.id })}>
                {p.label}
              </button>
            ))}
          </div>
          {draft.pace && <small className="muted">{PACES.find((p) => p.id === draft.pace)?.hint}</small>}
        </div>
        <div className="field">
          <span className="label">Genelde kiminle gezersin?</span>
          <div className="chips">
            {COMPANIONS.map((c) => (
              <button key={c.id} type="button" className={`chip${draft.companions === c.id ? " on" : ""}`} onClick={() => set({ companions: draft.companions === c.id ? undefined : c.id })}>
                {c.emoji} {c.label}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="label">Sevdiğin mevsimler</span>
          <div className="chips">
            {SEASONS.map((s) => (
              <button key={s.id} type="button" className={`chip${draft.seasons?.includes(s.id) ? " on" : ""}`} onClick={() => set({ seasons: toggleIn(draft.seasons, s.id) })}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="label">İdeal seyahat süresi</span>
          <div className="chips">
            {TRIP_LENGTHS.map((l) => (
              <button key={l.id} type="button" className={`chip${draft.tripLength === l.id ? " on" : ""}`} onClick={() => set({ tripLength: draft.tripLength === l.id ? undefined : l.id })}>
                {l.label}
              </button>
            ))}
          </div>
        </div>
        <label className="check">
          <input type="checkbox" checked={draft.novelty === "new"} onChange={(e) => set({ novelty: e.target.checked ? "new" : "any" })} />
          Daha önce gitmediğim ülkeleri öne çıkar
        </label>
      </section>

      <div className="profile-save">
        {typeof status === "string" && status !== "idle" && status !== "saving" && status !== "saved" && (
          <span className="error">{status}</span>
        )}
        {status === "saved" && !dirty && <span className="ok">✓ Kaydedildi</span>}
        <button type="button" className="primary" disabled={!dirty || status === "saving"} onClick={save}>
          {status === "saving" ? "Kaydediliyor…" : "Profili kaydet"}
        </button>
      </div>

      <section className="profile-section">
        <h3>🌓 Görünüm</h3>
        <div className="segmented small" role="radiogroup" aria-label="Tema">
          {(
            [
              ["auto", "🖥️ Cihaza göre"],
              ["light", "☀️ Açık"],
              ["dark", "🌙 Koyu"],
            ] as [ThemeMode, string][]
          ).map(([m, label]) => (
            <button key={m} type="button" className={themeMode === m ? "on" : ""} onClick={() => onThemeMode(m)}>
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="profile-section">
        <h3>📱 Telefona yükle</h3>
        {installed ? (
          <p className="hint">Trip Pin bu cihazda uygulama olarak açık. İnternet yokken de son görülen pinlerin ve haritan görünür.</p>
        ) : install ? (
          <>
            <p className="hint">Ana ekrana ekle, uygulama gibi tam ekran açılsın. İnternet yokken de pinlerin görünür.</p>
            <button type="button" className="primary" onClick={install}>
              Ana ekrana ekle
            </button>
          </>
        ) : ios ? (
          <p className="hint">
            Safari&apos;de alttaki <strong>Paylaş</strong> düğmesine (kare ve yukarı ok) dokun, sonra <strong>Ana Ekrana Ekle</strong>&apos;yi seç.
          </p>
        ) : (
          <p className="hint">
            Telefonda Chrome menüsünden (⋮) <strong>Ana ekrana ekle</strong> ya da <strong>Uygulamayı yükle</strong>&apos;yi seç. Bilgisayarda
            adres çubuğundaki yükleme simgesini kullanabilirsin.
          </p>
        )}
      </section>

      <section className="profile-section data-export">
        <h3>💾 Verilerim</h3>
        <p className="muted">
          Pinlerin, seyahatlerin, planların ve profilin bilgisayarına iner. JSON dosyası tam yedektir; CSV dosyası pinleri
          Excel ya da Google E-Tablolar&apos;da açmak içindir. Fotoğrafların kendisi dosyaya dahil değildir.
        </p>
        <div className="row-btns">
          <button
            type="button"
            disabled={exporting}
            onClick={async () => {
              setExporting(true);
              await onExportJson().finally(() => setExporting(false));
            }}
          >
            ⬇️ Verilerimi indir (JSON)
          </button>
          <button type="button" onClick={onExportCsv}>
            📄 Pinlerimi indir (CSV)
          </button>
        </div>
        {onDeleteAccount && (
          <div className="delete-account">
            {!deleteOpen ? (
              <button type="button" className="danger" onClick={() => setDeleteOpen(true)}>
                🗑️ Hesabımı sil
              </button>
            ) : (
              <>
                <p>
                  <strong>Bu işlem geri alınamaz.</strong> Pinlerin, seyahatlerin, planların, fotoğrafların, belgelerin,
                  arkadaşlıkların, oyun puanların ve hesabın kalıcı olarak silinir. Önce yukarıdan verilerini indirmen önerilir.
                </p>
                <label>
                  Onaylamak için <strong>{DELETE_CONFIRM_WORD}</strong> yaz
                  <input
                    value={deleteText}
                    onChange={(e) => {
                      setDeleteText(e.target.value);
                      setDeleteError(null);
                    }}
                    autoComplete="off"
                    disabled={deleting}
                  />
                </label>
                {deleteError && <p className="error">{deleteError}</p>}
                <div className="row-btns">
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteOpen(false);
                      setDeleteText("");
                      setDeleteError(null);
                    }}
                    disabled={deleting}
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    className="danger"
                    disabled={deleting || deleteText.trim().toLocaleUpperCase("tr") !== DELETE_CONFIRM_WORD}
                    onClick={async () => {
                      setDeleting(true);
                      const err = await onDeleteAccount();
                      // Başarılıysa oturum kapanır ve bu panel kaybolur.
                      if (err) {
                        setDeleteError(err);
                        setDeleting(false);
                      }
                    }}
                  >
                    {deleting ? "Siliniyor…" : "Hesabımı kalıcı olarak sil"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
