import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Ticket } from "./types";

export async function visibleTickets(db: SupabaseClient): Promise<Ticket[]> {
  const pageSize = 500;
  const fields = "id,source_id,source,received_at,from_name,from_email,subject,body,status,category_id,model_category_id,owner_id,confidence,reason";
  const tickets: Ticket[] = [];
  let cursor: string | undefined;
  // PostgREST limita las filas por petición. El tablero ordena por fecha tras reunir las páginas.
  while (true) {
    let query = db.from("tickets").select(fields).order("id").limit(pageSize);
    if (cursor) query = query.gt("id", cursor);
    const { data, error } = await query.returns<Ticket[]>();
    if (error) throw new Error("No se pudieron leer los tickets.");
    tickets.push(...data);
    if (data.length < pageSize) return tickets;
    cursor = data[data.length - 1].id;
  }
}
