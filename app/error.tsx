"use client";
export default function LoadError({ reset }: { reset: () => void }) {
  return (
    <main className="service-message" role="alert">
      <h1>No se pudo abrir la mesa de soporte</h1>
      <p>Comprueba la conexión con Supabase y vuelve a cargar los tickets.</p>
      <button onClick={reset}>Reintentar</button>
    </main>
  );
}
