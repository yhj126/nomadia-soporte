import { redirect } from "next/navigation";
import { Dashboard } from "@/components/dashboard";
import { loadSession } from "@/lib/session";
import { visibleTickets } from "@/lib/tickets";
import type { Category, Profile } from "@/lib/types";
import { signOut } from "./actions";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function Home() {
  const session = await loadSession();
  if (!session) redirect("/login");
  const { db, viewer } = session;
  if (!viewer) return (
    <main className="service-message">
      <h1>Tu cuenta aún no tiene un perfil de soporte</h1>
      <p>Solicita al administrador que active tu perfil de Nomadia.</p>
      <form action={signOut}><button>Volver al acceso</button></form>
    </main>
  );

  // RLS usa el usuario de la sesión en las tres consultas, también en las de administradores.
  const [tickets, categories, profiles] = await Promise.all([
    visibleTickets(db),
    db.from("categories").select("id,name,owner_id").order("name").returns<Category[]>(),
    db.from("profiles").select("id,display_name,role").order("display_name").returns<Profile[]>(),
  ]);
  if (categories.error || profiles.error) throw new Error("No se pudo cargar la mesa de soporte.");
  return <Dashboard tickets={tickets} categories={categories.data} profiles={profiles.data} viewer={viewer} />;
}
