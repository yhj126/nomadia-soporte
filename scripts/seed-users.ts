import { createClient, type User } from "@supabase/supabase-js";

const demoAccounts = [
  { email: "admin@nomadia.example", name: "Administración", role: "admin" },
  { email: "lucia@nomadia.example", name: "Lucía Ferrer", role: "owner", category: ["reservas", "Reservas y modificaciones"] },
  { email: "marc@nomadia.example", name: "Marc Oliver", role: "owner", category: ["facturacion", "Facturación y pagos"] },
  { email: "irene@nomadia.example", name: "Irene Salas", role: "owner", category: ["destino", "Incidencias en destino"] },
  { email: "dani@nomadia.example", name: "Dani Pons", role: "owner", category: ["tecnico", "Acceso y soporte técnico"] },
] as const;

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable ${name}.`);
  return value;
}

async function provision() {
  const password = required("DEMO_PASSWORD");
  const supabase = createClient(required("NEXT_PUBLIC_SUPABASE_URL"), required("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  async function loadUsers() {
    const users = new Map<string, User>();
    for (let page = 1; ; page++) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 100 });
      if (error) throw error;
      for (const user of data.users) {
        if (user.email) users.set(user.email.toLowerCase(), user);
      }
      if (data.users.length < 100) return users;
    }
  }

  const knownUsers = await loadUsers();
  const profiles: { id: string; display_name: string; role: "admin" | "owner" }[] = [];
  const categories: { id: string; name: string; owner_id: string }[] = [];

  for (const account of demoAccounts) {
    let user = knownUsers.get(account.email);
    if (!user) {
      const { data, error } = await supabase.auth.admin.createUser({
        email: account.email,
        password,
        email_confirm: true,
        app_metadata: { nomadia_demo: true },
      });
      if (error) {
        // Otra ejecución puede haber creado esta cuenta al mismo tiempo.
        user = (await loadUsers()).get(account.email);
        if (!user) throw error;
      } else {
        user = data.user;
      }
    }
    if (user.app_metadata.nomadia_demo !== true) {
      throw new Error(`La dirección ${account.email} ya pertenece a una cuenta ajena a la demo.`);
    }
    profiles.push({ id: user.id, display_name: account.name, role: account.role });
    if ("category" in account) {
      const [id, name] = account.category;
      categories.push({ id, name, owner_id: user.id });
    }
  }

  const profileResult = await supabase.from("profiles").upsert(profiles, { onConflict: "id" });
  if (profileResult.error) throw profileResult.error;
  const categoryResult = await supabase.from("categories").upsert(categories, { onConflict: "id" });
  if (categoryResult.error) throw categoryResult.error;
  console.log("Listos los cinco usuarios y las cuatro categorías de Nomadia.");
}

provision().catch((error: unknown) => {
  const message = error && typeof error === "object" && "message" in error ? String(error.message) : "Error desconocido.";
  console.error(`No se pudo completar la provisión: ${message}`);
  process.exitCode = 1;
});
