// Liderlik tablosunun sunucu tarafı soru bankasını üretir: supabase/migrations/012_quiz_bank.sql
// lib/games/facts.ts, countries.ts ya da oyunların soru türleri değişince çalıştır:
//   node scripts/build-quiz-bank.mjs
// ve üretilen SQL'i Supabase'de yeniden çalıştır (eski banka silinip yenisi yazılır).

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const out = mkdtempSync(join(tmpdir(), "quiz-bank-"));
try {
  execFileSync(
    join(root, "node_modules/.bin/tsc"),
    ["lib/games/bank.ts", "--outDir", out, "--module", "commonjs", "--target", "es2020", "--skipLibCheck", "--ignoreConfig", "--types", "node"],
    { cwd: root, stdio: "inherit" },
  );
  const { quizBank, gameTypes } = createRequire(import.meta.url)(join(out, "games/bank.js"));
  const q = (s) => (s === null ? "null" : typeof s === "number" ? String(s) : `'${String(s).replace(/'/g, "''")}'`);
  const bank = quizBank();
  const sql = [
    "-- Trip Pin: liderlik tablosu soru bankası. OTOMATİK ÜRETİLDİ, elle değiştirme:",
    "--   node scripts/build-quiz-bank.mjs",
    "-- 011_quiz_sessions.sql'den sonra çalıştır. Soru verisi değişince yeniden üretilip çalıştırılır.",
    "-- Supabase panelinde: SQL Editor → New query → bu dosyanın tamamını yapıştır → Run. Tekrar çalıştırmak güvenlidir.",
    "",
    "begin;",
    "delete from public.quiz_game_types;",
    "insert into public.quiz_game_types (game, type) values",
    gameTypes().map((r) => `  (${q(r.game)}, ${q(r.type)})`).join(",\n") + ";",
    "",
    "delete from public.quiz_bank;",
    "insert into public.quiz_bank (type, country, variant, answer, lat, lng, continent, has_facts) values",
    bank
      .map((r) => `  (${[r.type, r.country, r.variant, r.answer, r.lat, r.lng, r.continent].map(q).join(", ")}, ${r.facts})`)
      .join(",\n") + ";",
    "commit;",
    "",
  ].join("\n");
  writeFileSync(join(root, "supabase/migrations/012_quiz_bank.sql"), sql);
  console.log(`012_quiz_bank.sql: ${bank.length} soru`);
} finally {
  rmSync(out, { recursive: true, force: true });
}
