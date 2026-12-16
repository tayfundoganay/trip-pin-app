"use client";

import { Component, useEffect, type ErrorInfo, type ReactNode } from "react";
import { installGlobalErrorHandlers, reportError } from "@/lib/errorReporting";

interface State {
  failed: boolean;
}

/**
 * Bir bileşen çökerse beyaz ekran yerine kısa bir açıklama ve "Yenile" düğmesi gösterir; hata kaydedilir.
 * Yerel kayıtlar (localStorage) silinmez, sayfa yenilenince uygulama kaldığı yerden açılır.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportError(error, "react", info.componentStack ?? undefined);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="error-fallback">
        <div className="error-fallback-card">
          <div className="error-fallback-icon" aria-hidden>
            🧭
          </div>
          <h1>Bir şeyler ters gitti</h1>
          <p>Beklenmedik bir hata oluştu. Pinlerin ve seyahatlerin güvende; sayfayı yenileyince kaldığın yerden devam edebilirsin.</p>
          <button type="button" onClick={() => window.location.reload()}>
            Sayfayı yenile
          </button>
        </div>
      </div>
    );
  }
}

/** Sayfa genelinde yakalanmayan hataları (olay işleyicileri, promise'ler) dinler. */
export function GlobalErrorListener() {
  useEffect(() => installGlobalErrorHandlers(), []);
  return null;
}
