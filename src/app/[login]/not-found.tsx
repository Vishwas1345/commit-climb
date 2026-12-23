"use client";

import { useParams } from "next/navigation";
import { Detour } from "@/components/story/Detour";

export default function NotFound() {
  const { login = "" } = useParams<{ login?: string }>();
  let typed = login;
  try {
    typed = decodeURIComponent(login);
  } catch {
    // A stray "%" in the address: show it as it was typed.
  }
  return <Detour code="bad_login" login={typed.slice(0, 60)} />;
}
