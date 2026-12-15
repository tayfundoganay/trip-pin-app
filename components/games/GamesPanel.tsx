"use client";

import { useState } from "react";
import FlagQuiz from "./FlagQuiz";

type GameId = "flags" | "map";

interface GameInfo {
  id: GameId;
  icon: string;
  title: string;
  description: string;
  soon?: boolean;
}

/** Yeni bir oyun eklemek için buraya bir satır ve aşağıdaki seçime bir dal eklemek yeterli. */
const GAMES: GameInfo[] = [
  { id: "flags", icon: "🏳️", title: "Bayrak bilmece", description: "Bayrağı gör, dört şıktan ülkeyi bul." },
  { id: "map", icon: "🎯", title: "Haritada bul", description: "Şehri haritada işaretle, ne kadar yaklaştığını gör.", soon: true },
];

interface Props {
  visitedCountries: string[];
}

export default function GamesPanel({ visitedCountries }: Props) {
  const [game, setGame] = useState<GameId | null>(null);

  if (game === "flags") return <FlagQuiz visitedCountries={visitedCountries} onExit={() => setGame(null)} />;

  return (
    <div className="panel">
      <p className="muted game-intro">Seyahat bilgini test et. Skorların bu cihazda saklanır.</p>
      <ul className="game-list">
        {GAMES.map((g) => (
          <li key={g.id}>
            <button type="button" className="game-card" onClick={() => setGame(g.id)} disabled={g.soon}>
              <span className="game-icon">{g.icon}</span>
              <span className="game-meta">
                <strong>{g.title}</strong>
                <span className="muted">{g.description}</span>
              </span>
              {g.soon && <span className="ready-badge">Yakında</span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
