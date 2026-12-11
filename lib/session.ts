import "server-only";
import { hasAuthConfig, sessionClient } from "./supabase";
import type { Profile } from "./types";

export async function loadSession() {
  if (!hasAuthConfig()) return null;
  const db = await sessionClient();
  const { data: { user }, error } = await db.auth.getUser();
  if (error || !user) return null;
  const { data: viewer, error: profileError } = await db.from("profiles")
    .select("id,display_name,role").eq("id", user.id).maybeSingle<Profile>();
  if (profileError) throw new Error("No se pudo consultar el perfil de soporte.");
  return { db, viewer };
}
