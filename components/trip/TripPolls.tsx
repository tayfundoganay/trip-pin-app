"use client";

import { useCallback, useEffect, useState } from "react";
import { castVote, deletePollVotes, fetchPollVotes, type PollVote } from "@/lib/polls";
import type { TripPerson } from "@/lib/sharing";
import { newId } from "@/lib/storage";
import type { Trip, TripPoll } from "@/lib/types";

interface Props {
  trip: Trip;
  onUpdate: (patch: Partial<Trip>) => void;
  /** Giriş yapan kullanıcı. */
  me: { id: string; name: string };
  /** Seyahatin sahibinin kullanıcı id'si (oylar onun adıyla tutulur). */
  ownerId: string;
  /** Seyahatteki kişiler: kimin oy vermediğini göstermek için. */
  people: TripPerson[];
}

const TEMPLATES: { q: string; options: string[] }[] = [
  { q: "Hangi otelde kalalım?", options: ["", ""] },
  { q: "Hangi tarihte gidelim?", options: ["", ""] },
  { q: "Akşam yemeği nerede?", options: ["", ""] },
  { q: "Hangi gün ne yapalım?", options: ["Müze", "Doğa yürüyüşü", "Alışveriş"] },
];

/** Seyahat ekibinde oylama: soru, seçenekler, canlı sonuç. */
export default function TripPolls({ trip, onUpdate, me, ownerId, people }: Props) {
  const polls = trip.polls ?? [];
  const [votes, setVotes] = useState<PollVote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ q: string; options: string[]; multi: boolean } | null>(null);

  const load = useCallback(() => {
    fetchPollVotes(ownerId, trip.id)
      .then((v) => {
        setVotes(v);
        setError(null);
      })
      .catch(() => {
        setVotes([]);
        setError("Oylar yüklenemedi. Veritabanı güncellemesi (008 SQL) çalıştırılmış olmalı.");
      });
  }, [ownerId, trip.id]);

  // Açıkken 30 saniyede bir yenile; başkalarının oyları da görünsün.
  useEffect(() => {
    load();
    const id = window.setInterval(() => document.visibilityState === "visible" && load(), 30_000);
    return () => window.clearInterval(id);
  }, [load]);

  const crew = people.filter((p) => p.owner || p.member);
  const isOwner = me.id === ownerId;

  const vote = async (poll: TripPoll, optionId: string) => {
    const mine = votes?.find((v) => v.poll_id === poll.id && v.user_id === me.id)?.choices ?? [];
    const next = poll.multi
      ? mine.includes(optionId)
        ? mine.filter((x) => x !== optionId)
        : [...mine, optionId]
      : mine.includes(optionId)
        ? []
        : [optionId];
    // Ekranda hemen göster, sonra kaydet.
    const others = (votes ?? []).filter((v) => !(v.poll_id === poll.id && v.user_id === me.id));
    setVotes(next.length ? [...others, { poll_id: poll.id, user_id: me.id, user_name: me.name, choices: next }] : others);
    setBusy(poll.id);
    try {
      await castVote(ownerId, trip.id, poll.id, me, next);
      setError(null);
    } catch {
      setError("Oy kaydedilemedi. Veritabanı güncellemesi (008 SQL) çalıştırılmış olmalı.");
    } finally {
      setBusy(null);
      load();
    }
  };

  const create = () => {
    if (!draft) return;
    const q = draft.q.trim();
    const options = draft.options.map((o) => o.trim()).filter(Boolean);
    if (!q || options.length < 2) return;
    const poll: TripPoll = {
      id: newId(),
      question: q.slice(0, 140),
      options: [...new Set(options)].slice(0, 10).map((text) => ({ id: newId(), text: text.slice(0, 80) })),
      multi: draft.multi || undefined,
      createdBy: me.id,
      createdByName: me.name,
      createdAt: new Date().toISOString(),
    };
    onUpdate({ polls: [poll, ...polls] });
    setDraft(null);
  };

  const patchPoll = (id: string, p: Partial<TripPoll>) => onUpdate({ polls: polls.map((x) => (x.id === id ? { ...x, ...p } : x)) });

  const remove = (poll: TripPoll) => {
    if (!window.confirm(`"${poll.question}" anketi silinsin mi?`)) return;
    onUpdate({ polls: polls.filter((x) => x.id !== poll.id) });
    if (isOwner) deletePollVotes(ownerId, trip.id, poll.id).catch(() => {});
  };

  return (
    <div className="polls">
      {draft ? (
        <section className="share-box poll-form">
          <strong>🗳️ Yeni anket</strong>
          <label>
            Soru
            <input value={draft.q} maxLength={140} placeholder="Hangi otelde kalalım?" onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
          </label>
          {draft.options.map((o, i) => (
            <div key={i} className="link-pin">
              <input
                value={o}
                maxLength={80}
                placeholder={`Seçenek ${i + 1}`}
                aria-label={`Seçenek ${i + 1}`}
                onChange={(e) => setDraft({ ...draft, options: draft.options.map((x, j) => (j === i ? e.target.value : x)) })}
              />
              {draft.options.length > 2 && (
                <button
                  type="button"
                  className="small"
                  aria-label="Seçeneği çıkar"
                  onClick={() => setDraft({ ...draft, options: draft.options.filter((_, j) => j !== i) })}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
          {draft.options.length < 10 && (
            <button type="button" className="link" onClick={() => setDraft({ ...draft, options: [...draft.options, ""] })}>
              + Seçenek ekle
            </button>
          )}
          <label className="check">
            <input type="checkbox" checked={draft.multi} onChange={(e) => setDraft({ ...draft, multi: e.target.checked })} />
            Birden çok seçenek işaretlenebilsin
          </label>
          <div className="row-actions">
            <button
              type="button"
              className="primary"
              onClick={create}
              disabled={!draft.q.trim() || draft.options.filter((o) => o.trim()).length < 2}
            >
              Anketi başlat
            </button>
            <button type="button" className="small" onClick={() => setDraft(null)}>
              Vazgeç
            </button>
          </div>
        </section>
      ) : (
        <>
          <button type="button" className="primary" onClick={() => setDraft({ q: "", options: ["", ""], multi: false })}>
            + Yeni anket
          </button>
          {polls.length === 0 && (
            <div className="poll-templates">
              <small className="muted">Ekipçe karar vermek için bir soru sor. Hazır sorular:</small>
              <div className="goal-chips">
                {TEMPLATES.map((t) => (
                  <button key={t.q} type="button" className="chip" onClick={() => setDraft({ q: t.q, options: t.options, multi: false })}>
                    {t.q}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {crew.length < 2 && polls.length > 0 && (
        <p className="notice">Ekipte yalnızca sen varsın. Ekip bölümünden arkadaşlarını ekle, onlar da oy versin.</p>
      )}

      {polls.map((poll) => {
        const pv = (votes ?? []).filter((v) => v.poll_id === poll.id);
        const mine = pv.find((v) => v.user_id === me.id)?.choices ?? [];
        const counts = new Map(poll.options.map((o) => [o.id, pv.filter((v) => v.choices.includes(o.id)).length]));
        const max = Math.max(0, ...counts.values());
        const voters = new Set(pv.map((v) => v.user_id));
        const waiting = crew.filter((p) => !voters.has(p.id));
        const canManage = isOwner || poll.createdBy === me.id;
        return (
          <section key={poll.id} className={`share-box poll${poll.closed ? " closed" : ""}`}>
            <div className="poll-head">
              <strong>{poll.question}</strong>
              {poll.closed && <span className="chip">Kapandı</span>}
            </div>
            <small className="muted">
              {poll.createdByName ? `${poll.createdByName} sordu · ` : ""}
              {pv.length} kişi oy verdi{poll.multi ? " · birden çok seçilebilir" : ""}
            </small>
            <ul className="poll-options">
              {poll.options.map((o) => {
                const n = counts.get(o.id) ?? 0;
                const pct = pv.length ? Math.round((n / pv.length) * 100) : 0;
                const names = pv.filter((v) => v.choices.includes(o.id)).map((v) => v.user_name || "Adsız");
                const lead = n > 0 && n === max;
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      className={`poll-option${mine.includes(o.id) ? " mine" : ""}${lead ? " lead" : ""}`}
                      disabled={poll.closed || busy === poll.id || votes === null}
                      onClick={() => vote(poll, o.id)}
                      aria-pressed={mine.includes(o.id)}
                    >
                      <span className="poll-fill" style={{ width: `${pct}%` }} />
                      <span className="poll-text">
                        {mine.includes(o.id) ? "✓ " : ""}
                        {o.text}
                      </span>
                      <span className="poll-count">{n}</span>
                    </button>
                    {names.length > 0 && <small className="muted poll-names">{names.join(", ")}</small>}
                  </li>
                );
              })}
            </ul>
            {!poll.closed && waiting.length > 0 && crew.length > 1 && (
              <small className="muted">Oy bekleniyor: {waiting.map((p) => (p.id === me.id ? "sen" : p.name)).join(", ")}</small>
            )}
            {canManage && (
              <div className="row-actions">
                <button type="button" className="small" onClick={() => patchPoll(poll.id, { closed: !poll.closed || undefined })}>
                  {poll.closed ? "Yeniden aç" : "Oylamayı kapat"}
                </button>
                <button type="button" className="small link" onClick={() => remove(poll)}>
                  Sil
                </button>
              </div>
            )}
          </section>
        );
      })}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
