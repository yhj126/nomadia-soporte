import { hasAuthConfig } from "@/lib/supabase";
import { LoginForm } from "./login-form";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const configured = hasAuthConfig();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const localDemo = Boolean(url && ["127.0.0.1", "localhost"].includes(new URL(url).hostname)
    && process.env.DEMO_PASSWORD === "Nomadia-Demo-2026!");
  return (
    <main className="access">
      <section className="access-cover" aria-label="Nomadia Travel">
        <div className="access-brand"><span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>Nomadia</div>
        <div className="access-caption">
          <span className="access-rule" aria-hidden="true" />
          <p>Atención a agencias</p>
          <h1>Mesa de<br /><em>soporte.</em></h1>
        </div>
      </section>
      <section className="access-form-side" aria-labelledby="access-heading">
        <div className="access-form-wrap">
          <h2 id="access-heading">Acceso al equipo</h2>
          <p>Inicia sesión con tu cuenta de Nomadia Travel.</p>
          <LoginForm configured={configured} localDemo={localDemo} />
        </div>
      </section>
    </main>
  );
}
