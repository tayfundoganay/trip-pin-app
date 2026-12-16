"use client";

import { useRef, useState } from "react";
import { LANGUAGE_OPTIONS, languageName, matchLanguage } from "@/lib/languages";

interface Props {
  value: string[];
  onChange: (codes: string[]) => void;
}

/** Aranabilir çoklu dil seçimi: seçilenler çip olarak görünür, × ile kaldırılır. */
export default function LanguagePicker({ value, onChange }: Props) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const options = LANGUAGE_OPTIONS.filter((l) => !value.includes(l.code) && matchLanguage(l, q));

  const add = (code: string) => {
    onChange([...value, code]);
    setQ("");
  };

  return (
    <div
      className="lang-picker search"
      ref={boxRef}
      onBlur={(e) => {
        if (!boxRef.current?.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      {value.length > 0 && (
        <div className="chips">
          {value.map((c) => (
            <button key={c} type="button" className="chip on" onClick={() => onChange(value.filter((x) => x !== c))} aria-label={`${languageName(c)} dilini kaldır`}>
              {languageName(c)} ×
            </button>
          ))}
        </div>
      )}
      <input
        type="search"
        value={q}
        placeholder={value.length ? "Başka dil ekle…" : "Dil ara: Türkçe, İngilizce…"}
        aria-label="Dil ara"
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && options[0]) {
            e.preventDefault();
            add(options[0].code);
          } else if (e.key === "Escape") setOpen(false);
        }}
      />
      {open && (
        <ul className="search-results">
          {options.length ? (
            options.slice(0, 12).map((l) => (
              <li key={l.code}>
                <button type="button" onClick={() => add(l.code)}>
                  <strong>{l.name}</strong>
                </button>
              </li>
            ))
          ) : (
            <li className="muted">Listede yok</li>
          )}
        </ul>
      )}
    </div>
  );
}
