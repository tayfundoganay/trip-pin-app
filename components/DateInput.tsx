"use client";

import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: string | undefined;
  /** Seçilen tarih (boşsa undefined). Alandan çıkınca ya da Enter'a basınca bir kez çağrılır. */
  onCommit: (value: string | undefined) => void;
  type?: "date" | "datetime-local" | "time";
};

/**
 * Tarih alanı: değer yazarken/çevirirken değil, seçim bitince kaydedilir.
 * iOS'taki tarih çarkı ve klavyeyle gün/ay/yıl yazmak her adımda change olayı üretir; her adımda kaydetmek
 * listeyi yeniden sıralar (seyahat başka sekmeye geçebilir), alan yeniden oluşur ve seçici kapanıp sayfa en üste kayar.
 */
export default function DateInput({ value, onCommit, type = "date", onBlur, onKeyDown, ...rest }: Props) {
  const [draft, setDraft] = useState(value ?? "");
  const focused = useRef(false);
  const latest = useRef({ draft, value, onCommit });
  latest.current = { draft, value, onCommit };

  // Dışarıdan gelen değişiklik (ör. ortak seyahatte başkası düzenledi): alan boştayken göster.
  useEffect(() => {
    if (!focused.current) setDraft(value ?? "");
  }, [value]);

  const commit = () => {
    const { draft: d, value: v, onCommit: fn } = latest.current;
    if ((d || undefined) !== (v || undefined)) fn(d || undefined);
  };

  // Alan, seçim kaydedilmeden kaldırılırsa (ör. sekme değişti) son seçimi kaybetme.
  useEffect(() => () => {
    if (focused.current) commit();
  }, []);

  return (
    <input
      {...rest}
      type={type}
      value={draft}
      onFocus={(e) => {
        focused.current = true;
        rest.onFocus?.(e);
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        // Odak yoksa (ör. tarayıcı değeri doğrudan değiştirdi) hemen kaydet.
        if (!focused.current && (e.target.value || undefined) !== (value || undefined)) onCommit(e.target.value || undefined);
      }}
      onBlur={(e) => {
        focused.current = false;
        commit();
        onBlur?.(e);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit();
        onKeyDown?.(e);
      }}
    />
  );
}
