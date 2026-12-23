import { PRIORITY_LABELS } from "@/lib/sorting";
import type { Pin } from "@/lib/types";

const PRIORITIES = [3, 2, 1] as const;
const PRIORITY_ICON = { 3: "🔥", 2: "👍", 1: "🌙" } as const;

/** Pin düzenleme formunda: gezilen yerde yıldız ve "Tekrar giderim", gidilecek yerde öncelik. */
export default function PinScore({ pin, onUpdate }: { pin: Pin; onUpdate: (patch: Partial<Pin>) => void }) {
  if (pin.status === "wishlist") {
    return (
      <div className="field">
        <span className="label">Öncelik</span>
        <div className="chips">
          {PRIORITIES.map((n) => (
            <button
              key={n}
              type="button"
              className={`chip${pin.priority === n ? " on" : ""}`}
              aria-pressed={pin.priority === n}
              onClick={() => onUpdate({ priority: pin.priority === n ? undefined : n })}
            >
              {PRIORITY_ICON[n]} {PRIORITY_LABELS[n]}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="field">
      <span className="label">Puanın</span>
      <div className="pin-stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            className={`star${(pin.rating ?? 0) >= n ? " on" : ""}`}
            aria-label={`${n} yıldız`}
            aria-pressed={pin.rating === n}
            onClick={() => onUpdate({ rating: pin.rating === n ? undefined : n })}
          >
            ★
          </button>
        ))}
        <button type="button" className={`chip${pin.again ? " on" : ""}`} aria-pressed={!!pin.again} onClick={() => onUpdate({ again: pin.again ? undefined : true })}>
          🔁 Tekrar giderim
        </button>
      </div>
    </div>
  );
}

/** Listede ve haritadaki kartta küçük puan/öncelik işareti; yoksa hiçbir şey göstermez. */
export function PinScoreBadge({ pin }: { pin: Pin }) {
  if (pin.status === "wishlist")
    return pin.priority ? (
      <span className="pin-score" title={PRIORITY_LABELS[pin.priority]}>
        {PRIORITY_ICON[pin.priority]}
      </span>
    ) : null;
  if (!pin.rating && !pin.again) return null;
  return (
    <span className="pin-score" title={[pin.rating && `${pin.rating} yıldız`, pin.again && "Tekrar giderim"].filter(Boolean).join(", ")}>
      {pin.rating ? `★ ${pin.rating}` : ""}
      {pin.again ? " 🔁" : ""}
    </span>
  );
}
