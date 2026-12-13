import type { SupabaseClient } from "@supabase/supabase-js";
import { LoadAPIKeyError, LoadSettingError, NoObjectGeneratedError, NoOutputGeneratedError } from "ai";
import { z } from "zod";
import { classifyEmail } from "./classifier";

const nonBlank = z.string().refine((value) => value.trim().length > 0);
const emailFields = z.object({
  from_name: nonBlank,
  from_email: z.email(),
  subject: nonBlank,
  body: nonBlank,
});

export const sourceEmailSchema = emailFields.extend({
  id: nonBlank,
  received_at: z.iso.datetime({ offset: true }),
});

type SourceEmail = z.infer<typeof sourceEmailSchema>;
type ManualEmail = z.infer<typeof emailFields>;
type SavedTicket = {
  id: string;
  subject: string;
  body: string;
  category_id: string | null;
  model_category_id: string | null;
};

const ticketFields = "id,subject,body,category_id,model_category_id";
type Result =
  | { id: string; state: "classified" | "already_classified" }
  | { id: string; state: "unclassified"; issue: string };

// Los errores del SDK pueden incluir credenciales, el correo o la respuesta completa.
function classificationIssue(error: unknown): string {
  const status = error instanceof Error && "statusCode" in error ? error.statusCode : undefined;
  if (LoadAPIKeyError.isInstance(error) || LoadSettingError.isInstance(error) || status === 401 || status === 403) {
    return "Revisa las credenciales y los permisos del servicio de IA.";
  }
  if (status === 429) return "El servicio de IA ha alcanzado su límite de solicitudes. Reinténtalo más tarde.";
  if (status === 408 || status === 504 || (error instanceof Error && ["AbortError", "TimeoutError"].includes(error.name))) {
    return "El servicio de IA ha tardado demasiado en responder. Vuelve a intentarlo.";
  }
  if (NoObjectGeneratedError.isInstance(error) || NoOutputGeneratedError.isInstance(error) || error instanceof z.ZodError) {
    return "La respuesta del modelo no cumple el formato de clasificación. Vuelve a intentarlo.";
  }
  return "Falló la comunicación con el servicio de IA. Vuelve a intentarlo en unos instantes.";
}

async function classifySavedTicket(db: SupabaseClient, ticket: SavedTicket): Promise<Result> {
  const { id } = ticket;
  if (ticket.category_id || ticket.model_category_id) {
    return { id, state: "already_classified" };
  }

  let prediction: Awaited<ReturnType<typeof classifyEmail>>;
  try {
    prediction = await classifyEmail(ticket);
  } catch (error) {
    const issue = classificationIssue(error);
    console.warn("Clasificación pendiente", id, issue);
    return { id, state: "unclassified", issue };
  }

  // El primer resultado confirmado gana, incluso ante importaciones y reintentos simultáneos.
  const { data, error } = await db.from("tickets").update({
    model_category_id: prediction.category,
    category_id: prediction.category,
    confidence: prediction.confidence,
    reason: prediction.reason,
  }).eq("id", id).is("category_id", null).is("model_category_id", null)
    .select("id").maybeSingle();

  if (error) {
    // El ticket ya existe. Se puede recuperar por ID sin repetir el alta manual.
    console.warn("Clasificación sin confirmar", id, error.code);
    return { id, state: "unclassified", issue: "No se pudo guardar la clasificación en la base de datos. Reinténtalo desde el ticket." };
  }
  return { id, state: data ? "classified" : "already_classified" };
}

export async function importEmail(db: SupabaseClient, input: SourceEmail): Promise<Result> {
  const { id: sourceId, ...email } = sourceEmailSchema.parse(input);
  const insert = await db.from("tickets").upsert(
    { source: "email", source_id: sourceId, ...email },
    { onConflict: "source_id", ignoreDuplicates: true },
  ).select(ticketFields).maybeSingle<SavedTicket>();
  if (insert.error) throw new Error(`No se pudo importar el correo (${insert.error.code}).`);
  if (insert.data) return classifySavedTicket(db, insert.data);

  // El conflicto conserva el original que llegó primero y cualquier corrección posterior.
  const { data, error } = await db.from("tickets").select(ticketFields)
    .eq("source_id", sourceId).single<SavedTicket>();
  if (error) throw new Error(`No se pudo leer el correo importado (${error.code}).`);
  return classifySavedTicket(db, data);
}

export async function createManualTicket(db: SupabaseClient, input: ManualEmail): Promise<Result> {
  const email = emailFields.parse(input);
  const { data, error } = await db.from("tickets").insert({
    ...email, source: "manual", received_at: new Date().toISOString(),
  }).select(ticketFields).single<SavedTicket>();
  if (error) throw new Error(`No se pudo crear el ticket (${error.code}).`);
  return classifySavedTicket(db, data);
}

export async function retryTicket(db: SupabaseClient, id: string): Promise<Result> {
  const { data, error } = await db.from("tickets").select(ticketFields)
    .eq("id", z.uuid().parse(id)).single<SavedTicket>();
  if (error) throw new Error(`No se pudo cargar el ticket (${error.code}).`);
  return classifySavedTicket(db, data);
}
