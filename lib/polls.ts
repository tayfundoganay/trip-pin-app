import { supabase } from "./supabase";

export interface PollVote {
  poll_id: string;
  user_id: string;
  user_name: string | null;
  choices: string[];
}

/** Seyahatin tüm anketlerindeki oylar (bkz. 008_trip_polls.sql). */
export async function fetchPollVotes(ownerId: string, tripId: string): Promise<PollVote[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("trip_poll_votes")
    .select("poll_id, user_id, user_name, choices")
    .eq("owner_id", ownerId)
    .eq("trip_id", tripId);
  if (error) throw error;
  return (data ?? []) as PollVote[];
}

/** Oyu kaydet; seçim boşsa oyu geri çek. */
export async function castVote(ownerId: string, tripId: string, pollId: string, me: { id: string; name: string }, choices: string[]) {
  if (!supabase) throw new Error("no-supabase");
  if (!choices.length) {
    const { error } = await supabase
      .from("trip_poll_votes")
      .delete()
      .eq("owner_id", ownerId)
      .eq("trip_id", tripId)
      .eq("poll_id", pollId)
      .eq("user_id", me.id);
    if (error) throw error;
    return;
  }
  const { error } = await supabase.from("trip_poll_votes").upsert(
    {
      owner_id: ownerId,
      trip_id: tripId,
      poll_id: pollId,
      user_id: me.id,
      user_name: me.name.slice(0, 80),
      choices,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "owner_id,trip_id,poll_id,user_id" },
  );
  if (error) throw error;
}

/** Anket silinince oylarını da temizle (yalnızca seyahatin sahibi). */
export async function deletePollVotes(ownerId: string, tripId: string, pollId: string) {
  if (!supabase) return;
  await supabase.from("trip_poll_votes").delete().eq("owner_id", ownerId).eq("trip_id", tripId).eq("poll_id", pollId);
}
