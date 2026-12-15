"use client";

import { useState } from "react";
import type { AuthError } from "@supabase/supabase-js";
import { appUrl, supabase } from "@/lib/supabase";

type Mode = "login" | "signup" | "forgot" | "reset";

function trError(err: AuthError | Error): string {
  const code = "code" in err ? err.code : undefined;
  switch (code) {
    case "invalid_credentials":
      return "E-posta veya şifre hatalı.";
    case "email_not_confirmed":
      return "E-posta adresini henüz doğrulamadın. Gelen kutundaki bağlantıya tıkla.";
    case "user_already_exists":
    case "email_exists":
      return "Bu e-posta ile zaten bir hesap var. Giriş yapmayı dene.";
    case "weak_password":
      return "Şifre çok zayıf. En az 6 karakter kullan.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene.";
    case "same_password":
      return "Yeni şifre eskisinden farklı olmalı.";
    case "validation_failed":
      return "E-posta adresini kontrol et.";
  }
  return "Bir sorun oluştu, lütfen tekrar dene.";
}

interface Props {
  recovery?: boolean;
  onDone?: () => void;
  /** E-posta bağlantısından dönerken oluşan hata. */
  initialError?: string | null;
}

export default function AuthScreen({ recovery = false, onDone, initialError = null }: Props) {
  const [mode, setMode] = useState<Mode>(recovery ? "reset" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [info, setInfo] = useState<string | null>(null);

  const go = (m: Mode) => {
    setMode(m);
    setError(null);
    setInfo(null);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setInfo(null);
    setUnconfirmed(false);
    if ((mode === "signup" || mode === "reset") && password !== password2) {
      setError("Şifreler aynı değil.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "login") {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
      } else if (mode === "signup") {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: appUrl() },
        });
        if (err) throw err;
        if (!data.session) {
          setInfo(`${email} adresine bir doğrulama bağlantısı gönderdik. Bağlantıya tıkladıktan sonra giriş yapabilirsin.`);
          setMode("login");
          setPassword("");
          setPassword2("");
        }
      } else if (mode === "forgot") {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: appUrl() });
        if (err) throw err;
        setInfo("Şifre sıfırlama bağlantısı e-postana gönderildi.");
      } else {
        const { error: err } = await supabase.auth.updateUser({ password });
        if (err) throw err;
        onDone?.();
      }
    } catch (err) {
      setUnconfirmed((err as AuthError).code === "email_not_confirmed");
      setError(trError(err as AuthError));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (!supabase || !email) return;
    setBusy(true);
    const { error: err } = await supabase.auth.resend({ type: "signup", email, options: { emailRedirectTo: appUrl() } });
    setBusy(false);
    setUnconfirmed(false);
    if (err) setError(trError(err));
    else {
      setError(null);
      setInfo(`${email} adresine yeni bir doğrulama bağlantısı gönderdik.`);
    }
  }

  const titles: Record<Mode, string> = {
    login: "Giriş yap",
    signup: "Hesap oluştur",
    forgot: "Şifremi unuttum",
    reset: "Yeni şifre belirle",
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="logo">📍</span> Trip Pin
        </div>
        <p className="muted auth-tagline">Gezdiğin yerleri işaretle, rotanı planla. Pinlerin ve planların hesabında saklanır, her cihazdan erişirsin.</p>

        {(mode === "login" || mode === "signup") && (
          <div className="segmented">
            <button type="button" className={mode === "login" ? "on" : ""} onClick={() => go("login")}>
              Giriş yap
            </button>
            <button type="button" className={mode === "signup" ? "on" : ""} onClick={() => go("signup")}>
              Kayıt ol
            </button>
          </div>
        )}
        {(mode === "forgot" || mode === "reset") && <h1 className="auth-title">{titles[mode]}</h1>}

        <form className="auth-form" onSubmit={submit}>
          {mode !== "reset" && (
            <label>
              E-posta
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@eposta.com"
              />
            </label>
          )}
          {mode !== "forgot" && (
            <label>
              {mode === "reset" ? "Yeni şifre" : "Şifre"}
              <input
                type="password"
                required
                minLength={6}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          )}
          {(mode === "signup" || mode === "reset") && (
            <label>
              Şifre (tekrar)
              <input
                type="password"
                required
                minLength={6}
                autoComplete="new-password"
                value={password2}
                onChange={(e) => setPassword2(e.target.value)}
              />
            </label>
          )}

          {error && <p className="error">{error}</p>}
          {unconfirmed && (
            <button type="button" className="link" onClick={resend} disabled={busy}>
              Doğrulama e-postasını yeniden gönder
            </button>
          )}
          {info && <p className="notice">{info}</p>}

          <button type="submit" className="primary" disabled={busy}>
            {busy ? "Lütfen bekle…" : mode === "forgot" ? "Sıfırlama bağlantısı gönder" : mode === "reset" ? "Şifreyi kaydet" : titles[mode]}
          </button>
        </form>

        {mode === "login" && (
          <button type="button" className="link" onClick={() => go("forgot")}>
            Şifreni mi unuttun?
          </button>
        )}
        {mode === "forgot" && (
          <button type="button" className="link" onClick={() => go("login")}>
            Girişe dön
          </button>
        )}
      </div>
    </div>
  );
}
