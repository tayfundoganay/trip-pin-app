"use client";

import type { UserProfile } from "@/lib/profile";

export default function Avatar({ profile, name, size = 40 }: { profile: UserProfile; name: string; size?: number }) {
  const initial = name.trim().charAt(0).toLocaleUpperCase("tr") || "?";
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: size * (profile.avatar ? 0.55 : 0.45), background: profile.avatarColor ?? "#2563eb" }}
      aria-hidden
    >
      {profile.avatar ?? initial}
    </span>
  );
}
