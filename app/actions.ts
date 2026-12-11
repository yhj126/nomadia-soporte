"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createManualTicket, retryTicket as retryClassification } from "@/lib/ingest";
import { loadSession } from "@/lib/session";
import { hasAuthConfig, serviceClient, sessionClient } from "@/lib/supabase";
import { statuses, type ActionResult } from "@/lib/types";

export async function signIn(_previous: ActionResult | null, form: FormData): Promise<ActionResult> {
  const email = z.email().safeParse(String(form.get("email") ?? "").trim());
  const password = form.get("password");
  if (!hasAuthConfig()) return { ok: false, message: "Falta conectar Supabase en este entorno." };
  if (!email.success || typeof password !== "string" || !password) {
    return { ok: false, message: "Introduce un correo y una contraseña." };
  }
  const db = await sessionClient();
  const { error } = await db.auth.signInWithPassword({ email: email.data, password });
  if (error) return { ok: false, message: error.code === "invalid_credentials"
    ? "El correo o la contraseña son incorrectos."
    : "No se pudo iniciar sesión. Comprueba la conexión e inténtalo de nuevo." };
  redirect("/");
}

export async function signOut() {
  if (hasAuthConfig()) {
    const db = await sessionClient();
    const { error } = await db.auth.signOut({ scope: "local" });
    if (error) throw new Error("No se pudo cerrar la sesión.");
  }
  redirect("/login");
}

async function mutate(
  adminOnly: boolean,
  run: (session: NonNullable<Awaited<ReturnType<typeof loadSession>>>) => Promise<string>,
): Promise<ActionResult> {
  try {
    const session = await loadSession();
    if (!session?.viewer) return { ok: false, message: "Tu sesión ha caducado. Vuelve a iniciar sesión." };
    if (adminOnly && session.viewer.role !== "admin") {
      return { ok: false, message: "Esta acción requiere permisos de administración." };
    }
    const message = await run(session);
    revalidatePath("/");
    return { ok: true, message };
  } catch (error) {
    if (error instanceof z.ZodError) return { ok: false, message: "Revisa los campos del formulario." };
    // El servidor registra la clase del fallo, sin el correo ni la respuesta del proveedor.
    console.error("Operación de tickets", error instanceof Error ? error.name : "Error");
    revalidatePath("/");
    return { ok: false, message: "No se pudo completar la operación. Comprueba la bandeja antes de reintentar." };
  }
}

const formEmail = z.object({
  from_email: z.email().max(320),
  from_name: z.string().trim().max(200),
  subject: z.string().trim().min(1).max(500),
  body: z.string().min(1).max(30000).refine((value) => value.trim().length > 0),
});

export async function createTicket(form: FormData): Promise<ActionResult> {
  return mutate(true, async () => {
    const email = formEmail.parse({
      from_email: String(form.get("from_email") ?? "").trim(),
      from_name: form.get("from_name") ?? "",
      subject: form.get("subject"),
      body: form.get("body"),
    });
    const result = await createManualTicket(serviceClient(), { ...email, from_name: email.from_name || email.from_email });
    return result.state === "unclassified"
      ? "Ticket guardado sin clasificar. Puedes reintentarlo desde su detalle."
      : "Ticket creado y asignado.";
  });
}

export async function retryTicket(form: FormData): Promise<ActionResult> {
  return mutate(true, async () => {
    const result = await retryClassification(serviceClient(), z.uuid().parse(form.get("id")));
    if (result.state === "unclassified") return "La clasificación sigue pendiente. Comprueba la configuración del modelo antes de reintentar.";
    return result.state === "already_classified" ? "El ticket ya estaba clasificado." : "Ticket clasificado y asignado.";
  });
}

export async function correctCategory(form: FormData): Promise<ActionResult> {
  return mutate(true, async ({ db }) => {
    const { error } = await db.rpc("correct_ticket_category", {
      p_ticket_id: z.uuid().parse(form.get("id")),
      p_category_id: z.enum(["reservas", "facturacion", "destino", "tecnico"]).parse(form.get("category_id")),
    });
    if (error) throw error;
    return "Categoría y responsable actualizados.";
  });
}

export async function changeStatus(form: FormData): Promise<ActionResult> {
  return mutate(false, async ({ db }) => {
    const { error } = await db.rpc("set_ticket_status", {
      p_ticket_id: z.uuid().parse(form.get("id")),
      p_status: z.enum(statuses).parse(form.get("status")),
    });
    if (error) throw error;
    return "Estado actualizado.";
  });
}
