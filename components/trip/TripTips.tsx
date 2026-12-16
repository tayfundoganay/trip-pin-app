"use client";

import { useEffect, useState } from "react";
import { COUNTRIES } from "@/lib/countries";
import { LOCAL_TIPS, localClock, plugFit, timeDiffText, VISA_LABELS, VISA_SOURCE_URL } from "@/lib/localTips";
import type { Pin } from "@/lib/types";

interface Props {
  /** Seyahatin yerleri (rota sırasıyla). */
  pins: Pin[];
}

const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const PLUG_TEXT = {
  yes: "Türkiye'deki fişler uyar",
  partial: "Yalnızca ince iki uçlu fişler uyar, topraklı fiş için dönüştürücü al",
  no: "Priz dönüştürücü gerekir",
};

/** Seyahatteki ülkeler için priz, vize, saat farkı ve acil numaralar. */
export default function TripTips({ pins }: Props) {
  // Saat her dakika güncellensin.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const codes = [...new Set(pins.map((p) => p.countryCode).filter((c): c is string => !!c && !!COUNTRIES[c]))];

  if (!codes.length) {
    return <p className="hint">Bu seyahate bir yer bağlayınca ülkenin priz tipi, vize durumu, saat farkı ve acil numaraları burada görünür.</p>;
  }

  return (
    <div className="tips">
      {codes.map((code) => {
        const t = LOCAL_TIPS[code];
        const name = COUNTRIES[code][0];
        if (!t) {
          return (
            <section key={code} className="tips-card">
              <h4>
                <img className="tips-flag" src={`${BASE_PATH}/flags/${code.toLowerCase()}.svg`} alt="" /> {name}
              </h4>
              <small className="muted">Bu ülke için henüz ipucu yok. Şimdilik en çok gidilen 80 ülke var.</small>
            </section>
          );
        }
        const fit = plugFit(t);
        return (
          <section key={code} className="tips-card">
            <h4>
              <img className="tips-flag" src={`${BASE_PATH}/flags/${code.toLowerCase()}.svg`} alt="" /> {name}
            </h4>
            {t.visa !== "home" && (
              <div className="tips-row">
                <span className="tips-ico">🛂</span>
                <div>
                  <strong className={`visa-badge ${t.visa}`}>{VISA_LABELS[t.visa]}</strong>
                  {t.visaNote && <small>{t.visaNote}</small>}
                </div>
              </div>
            )}
            <div className="tips-row">
              <span className="tips-ico">🔌</span>
              <div>
                <strong>
                  Tip {t.plugs} · {t.volts} V
                </strong>
                <small className={fit === "yes" ? "" : "warn"}>{PLUG_TEXT[fit]}</small>
                {t.volts < 200 && <small className="warn">Gerilim düşük: tek voltluk cihazları (saç kurutma makinesi vb.) kontrol et.</small>}
              </div>
            </div>
            <div className="tips-row">
              <span className="tips-ico">🕒</span>
              <div>
                {t.zones.map((z) => (
                  <small key={z.tz}>
                    {z.label ? `${z.label}: ` : ""}
                    <strong>{localClock(z.tz, now)}</strong> · {timeDiffText(z.tz, now)}
                  </small>
                ))}
              </div>
            </div>
            <div className="tips-row">
              <span className="tips-ico">🚨</span>
              <div className="tips-phones">
                {t.emergency.map(([what, no]) => (
                  <span key={what}>
                    {what}:{" "}
                    {no.split(" / ").map((n, i) => (
                      <span key={n}>
                        {i > 0 && " / "}
                        <a href={`tel:${n}`}>{n}</a>
                      </span>
                    ))}
                  </span>
                ))}
              </div>
            </div>
            {t.leftHand && (
              <div className="tips-row">
                <span className="tips-ico">🚗</span>
                <small>Trafik soldan akar; karşıdan karşıya geçerken önce sağa bak.</small>
              </div>
            )}
          </section>
        );
      })}
      <p className="hint">
        Vize bilgisi umuma mahsus (bordo) pasaport içindir ve sık değişir; yola çıkmadan{" "}
        <a href={VISA_SOURCE_URL} target="_blank" rel="noreferrer">
          konsolosluk.gov.tr
        </a>{" "}
        ve ülkenin resmî sitesinden doğrula. Yurt dışında Türk vatandaşları için 7/24 Konsolosluk Çağrı Merkezi: <a href="tel:+903122922929">+90 312 292 29 29</a>.
      </p>
    </div>
  );
}
