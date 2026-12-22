"use client";

import { formatReminder, type DueReminder } from "@/lib/reminders";

interface Props {
  /** Bulut kaydı ya da yükleme hatası. */
  cloudError: string | null;
  onCloseError: () => void;
  notice: string | null;
  onCloseNotice: () => void;
  dueReminders: DueReminder[];
  onDismissReminders: (ids: string[]) => void;
  /** Giriş öncesinde bu cihazda eklenenleri hesaba aktarma önerisi. */
  localImport: {
    show: boolean;
    pins: number;
    plans: number;
    trips: number;
    onImport: () => void;
    onLater: () => void;
    onDiscard: () => void;
  };
}

/** Haritanın üstündeki uyarı şeritleri: hata, bilgi, zamanı gelen hatırlatmalar ve yerel veriyi aktarma. */
export default function AppBanners({
  cloudError,
  onCloseError,
  notice,
  onCloseNotice,
  dueReminders,
  onDismissReminders,
  localImport,
}: Props) {
  return (
    <>
      {cloudError && (
        <div className="banner error-banner" role="alert">
          <span>{cloudError}</span>
          <button type="button" onClick={onCloseError}>Kapat</button>
        </div>
      )}
      {notice && (
        <div className="banner" role="status">
          <span>{notice}</span>
          <button type="button" onClick={onCloseNotice}>Tamam</button>
        </div>
      )}
      {dueReminders.length > 0 && (
        <div className="banner reminder-banner" role="status">
          <span>
            {dueReminders.slice(0, 3).map((d) => (
              <span key={d.reminder.id} className="reminder-line">
                ⏰ <strong>{d.trip.title || "Seyahat"}:</strong> {d.reminder.text}{" "}
                <small className="muted">({formatReminder(d.reminder.at)})</small>
              </span>
            ))}
            {dueReminders.length > 3 && <small className="muted">+{dueReminders.length - 3} hatırlatma daha</small>}
          </span>
          <button
            type="button"
            className="primary"
            onClick={() => onDismissReminders(dueReminders.slice(0, 3).map((d) => d.reminder.id))}
          >
            Tamam
          </button>
        </div>
      )}
      {localImport.show && (
        <div className="banner">
          <span>
            Bu cihazda giriş yapmadan eklediğin {localImport.pins} pin, {localImport.plans} plan ve {localImport.trips} seyahat var.
            Hesabına aktarmak ister misin?
          </span>
          <button type="button" className="primary" onClick={localImport.onImport}>Aktar</button>
          <button type="button" onClick={localImport.onLater}>Sonra</button>
          <button type="button" className="danger" onClick={localImport.onDiscard}>Sil</button>
        </div>
      )}
    </>
  );
}
