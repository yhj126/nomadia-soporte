import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { authConfig } from "./supabase-config";
export { createServiceClient as serviceClient } from "./supabase-config";

export function hasAuthConfig() {
  return Boolean(authConfig());
}

export async function sessionClient() {
  const jar = await cookies();
  const config = authConfig();
  if (!config) throw new Error("Falta configurar el acceso público de Supabase.");
  return createServerClient(
    config.url,
    config.key,
    {
      cookies: {
        getAll: () => jar.getAll(),
        setAll(values) {
          // Proxy refresca la sesión de las páginas. Las acciones sí pueden escribir cookies.
          try {
            for (const { name, value, options } of values) jar.set(name, value, options);
          } catch {
            // Next.js impide modificar la respuesta durante el render del Server Component.
          }
        },
      },
    },
  );
}
