"use client";
import { useActionState, useState } from "react";
import { signIn } from "../actions";

const demoUsers = [
  ["admin", "Administración"],
  ["lucia", "Lucía Ferrer · Reservas"],
  ["marc", "Marc Oliver · Facturación"],
  ["irene", "Irene Salas · Destino"],
  ["dani", "Dani Pons · Soporte técnico"],
] as const;

export function LoginForm({ configured, localDemo }: { configured: boolean; localDemo: boolean }) {
  const [result, action, pending] = useActionState(signIn, null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return <>
    <form className="access-form" action={action}>
      <label htmlFor="access-email">Correo electrónico</label>
      <input id="access-email" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
        autoComplete="username" placeholder="nombre@agencia.example" required />
      <label htmlFor="access-password">Contraseña</label>
      <input id="access-password" name="password" type="password" value={password}
        onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
      {result && <p className="access-feedback" role="alert">{result.message}</p>}
      <button type="submit" disabled={pending || !configured}>{pending ? "Entrando…" : "Entrar"}<span aria-hidden="true">→</span></button>
    </form>
    {!configured && <div className="setup-note">
      <strong>Conexión pendiente</strong>
      <p>Configura la URL y la clave pública de Supabase en <code>.env.local</code>. El README incluye los pasos de arranque.</p>
    </div>}
    {localDemo && <div className="access-demo">
      <label htmlFor="demo-role">Probar una cuenta de demostración</label>
      <select id="demo-role" defaultValue="" onChange={(event) => {
        setEmail(event.target.value + "@nomadia.example"); setPassword("Nomadia-Demo-2026!");
      }}>
        <option value="" disabled>Selecciona un perfil</option>
        {demoUsers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
    </div>}
  </>;
}
