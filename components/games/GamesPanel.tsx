"use client";

import { useEffect, useState } from "react";
import { GAMES, type GameId } from "@/lib/games/engine";
import { defaultName } from "@/lib/leaderboard";
import type { AppUser } from "../TripPinApp";
import DailyQuestion from "./DailyQuestion";
import Duel from "./Duel";
import Quiz from "./Quiz";

interface Props {
  visitedCountries: string[];
  user: AppUser | null;
  /** Davet bağlantısından gelen düello oda kodu. */
  inviteCode?: string | null;
  onInviteHandled?: () => void;
}

export default function GamesPanel({ visitedCountries, user, inviteCode, onInviteHandled }: Props) {
  const [game, setGame] = useState<GameId | null>(null);
  const [invite, setInvite] = useState<string | null>(null);

  // Davet bağlantısıyla gelindiyse doğrudan odaya katıl; oyun ve ayarlar oda sahibinden gelir.
  useEffect(() => {
    if (!inviteCode || !user) return;
    setInvite(inviteCode);
    onInviteHandled?.();
  }, [inviteCode, user, onInviteHandled]);

  if (invite && user)
    return <Duel code={invite} isHost={false} me={{ id: user.id, name: defaultName(user) }} onExit={() => setInvite(null)} />;

  if (game) return <Quiz key={game} game={game} visitedCountries={visitedCountries} user={user} onExit={() => setGame(null)} />;

  return (
    <div className="panel">
      <p className="muted game-intro">Seyahat bilgini test et, arkadaşlarınla yarış.</p>
      <DailyQuestion />
      <ul className="game-list">
        {GAMES.map((g) => (
          <li key={g.id}>
            <button type="button" className="game-card" onClick={() => setGame(g.id)}>
              <span className="game-icon">{g.icon}</span>
              <span className="game-meta">
                <strong>{g.title}</strong>
                <span className="muted">{g.description}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
