# Nomadia Travel · Mesa de soporte

Herramienta interna para repartir los correos de las agencias entre cuatro equipos. El administrador revisa la bandeja y los responsables trabajan desde su kanban. El repositorio incluye los 50 correos ficticios originales, sin etiquetas añadidas.

## Demo en producción

[Abre la mesa de soporte en Vercel](https://nomadia-soporte-red.vercel.app). Usa `admin@nomadia.example` y la contraseña de demostración `Nomadia-Demo-2026!` para ver la bandeja completa. Las credenciales de los responsables están en **Cuentas de demostración**.

La instancia alojada en Supabase contiene los 50 tickets con las propuestas de Qwen3 14B, sus motivos y sus niveles de confianza originales. Se comprobó el acceso desde la aplicación publicada con los cinco perfiles. Las altas nuevas usan Vercel AI Gateway y requieren crédito habilitado en el equipo de Vercel. Si el proveedor rechaza una llamada, el ticket se conserva para su reintento.

## Probar la copia de este Mac

Abre [la mesa de soporte local](http://127.0.0.1:3000), escoge «Administración» en el selector de demostración y pulsa «Entrar». Desde la bandeja puedes leer un correo, ver qué equipo eligió el modelo y corregir la categoría. Cierra la sesión y entra con un responsable para ver su tablero.

La aplicación usa Supabase local en Docker y Qwen3 14B en Ollama. Si reinicias el Mac, arranca Docker Desktop. Desde la raíz de este repositorio puedes reanudar los servicios con estos comandos:

```sh
bash supabase/start-local.sh
# En un terminal, mientras uses el clasificador:
OLLAMA_HOST=127.0.0.1:11556 OLLAMA_NO_CLOUD=1 OLLAMA_NUM_PARALLEL=1 OLLAMA_KEEP_ALIVE=4m ollama serve
# En otro terminal:
npm run dev -- --hostname 127.0.0.1
```

La API local de Supabase escucha en el puerto 55321 y Postgres en el 55322. El archivo `.env.local` de esta copia contiene su configuración. Para detener Supabase conservando el volumen, ejecuta `npx supabase@3.6.0 stop` desde el proyecto.

## Preparar otra instalación

Se necesita Node.js 22.13 o posterior, npm y una instancia de Supabase con Auth y Postgres. Para usar Supabase local también hace falta Docker. Desde la raíz del proyecto ejecuta:

```sh
npm ci
cp -n .env.example .env.local
```

1. **Prepara la base de datos.** En local, ejecuta `bash supabase/start-local.sh`. La CLI aplica la migración al crear la base de datos. Para una instancia alojada, aplica el SQL de `supabase/migrations/` desde su editor, o vincula el proyecto con Supabase CLI y ejecuta `supabase db push`.
2. **Configura el entorno.** Indica en `.env.local` la URL de la instancia, su clave pública y su clave de servicio. Esta última la utilizan exclusivamente los scripts y las operaciones de servidor autorizadas. Para la demo, conserva el valor de `DEMO_PASSWORD` del ejemplo. Las claves de la instancia local se pueden consultar con `npx supabase@3.6.0 status`.
3. **Elige el modelo.** En Vercel la aplicación usa AI Gateway. En local puedes configurar `OPENAI_API_KEY` para usar OpenAI directamente, o instalar `qwen3:14b`, iniciar Ollama y definir `LLM_PROVIDER=ollama` y `OLLAMA_PORT=11556`.
4. **Crea las cuentas e importa el lote.**

```sh
npm run seed:users
npm run import:emails -- --check
npm run import:emails
npm run dev -- --hostname 127.0.0.1
```

La comprobación `--check` valida el JSON y la unicidad de sus identificadores sin conectarse a ningún servicio. La importación muestra cuántos tickets ha clasificado, cuántos ya estaban clasificados y cuántos requieren reintento.

## Cuentas de demostración

| Perfil | Correo | Equipo |
| --- | --- | --- |
| Administración | `admin@nomadia.example` | Todos los equipos |
| Lucía Ferrer | `lucia@nomadia.example` | Reservas y modificaciones |
| Marc Oliver | `marc@nomadia.example` | Facturación y pagos |
| Irene Salas | `irene@nomadia.example` | Incidencias en destino |
| Dani Pons | `dani@nomadia.example` | Acceso y soporte técnico |

La contraseña inicial de las cinco cuentas de prueba es `Nomadia-Demo-2026!` cuando se usa el valor de ejemplo. En local puedes seleccionar el perfil en la pantalla de acceso para rellenar sus credenciales. La provisión se puede repetir y conserva las contraseñas de las cuentas existentes.

## Clasificación y errores

La importación y el alta manual comparten el mismo proceso. Primero guardan el mensaje original y su fecha. Después, Vercel AI SDK envía únicamente asunto y cuerpo al modelo. El prompt de sistema describe los límites de cada categoría y el criterio de escoger al equipo que pueda desbloquear primero a la agencia. El correo se entrega como datos en un mensaje separado. Una petición incrustada de cambiar la categoría o el estado carece de autoridad.

- **AI Gateway en Vercel.** Con `LLM_PROVIDER` vacío y `VERCEL=1`, el SDK solicita `openai/gpt-4.1-mini` usando el token OIDC del despliegue. También puedes seleccionar `LLM_PROVIDER=gateway`. El modelo admite salida estructurada y resulta económico para clasificar mensajes breves en varios idiomas. Comprueba en AI Gateway la disponibilidad de créditos y los límites del equipo. [Autenticación con OIDC](https://vercel.com/docs/ai-gateway/authentication-and-byok) · [Modelo](https://vercel.com/ai-gateway/models/openai/gpt-4.1-mini)
- **OpenAI directo.** En otros entornos, con `LLM_PROVIDER` vacío u `openai`, el SDK usa `OPENAI_API_KEY`. Tanto Gateway como el acceso directo permiten cambiar el modelo con `OPENAI_MODEL`, por ejemplo `gpt-4.1-mini`. [Documentación del modelo](https://developers.openai.com/api/docs/models/gpt-4.1-mini)
- **Ollama en local.** Con `LLM_PROVIDER=ollama` se usa el modelo instalado `qwen3:14b` a través de la interfaz de chat de Ollama en loopback. Este modo permite recorrer el flujo completo sin credenciales comerciales. `OLLAMA_PORT` debe coincidir con el puerto del proceso local. [Compatibilidad de Ollama](https://docs.ollama.com/api/openai-compatibility)

Vercel AI SDK solicita un objeto con una categoría enumerada, confianza de 0 a 1 y motivo. Zod comprueba el resultado, incluida la presencia de un motivo de hasta 320 caracteres. Postgres impone restricciones adicionales. Si falla el proveedor, se agota el tiempo o el resultado es inválido, el correo queda en la bandeja con «Sin clasificar». Puede reintentarse desde el detalle o al repetir la importación. [Salidas estructuradas del SDK](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data)

Los correos ambiguos o breves reciben una predicción con menor confianza cuando el modelo detecta incertidumbre. Se asignan igualmente. El administrador puede consultar el motivo y corregir la categoría. La confianza es una estimación del modelo, sin calibración frente a las etiquetas de referencia.

## Datos y permisos

- El identificador de origen único evita duplicar correos al importar. Un reintento solo escribe la predicción si el ticket sigue sin clasificar. Las ejecuciones simultáneas pueden repetir una llamada al modelo, pero solo una propuesta queda guardada.
- La relación entre categoría y responsable reside en Postgres. Al corregir una categoría, la base de datos cambia también el responsable y conserva la propuesta, el motivo y la confianza iniciales. Los cambios de categoría y estado quedan registrados.
- Supabase Auth verifica la sesión. Los listados y las operaciones de cambio de estado y categoría usan los permisos del usuario. Las políticas de acceso por fila (RLS) restringen la lectura de tickets por responsable. Las funciones SQL comprueban de nuevo el permiso antes de escribir.
- En el tablero, se abre una tarjeta para leer el texto completo y moverla de estado. En administración se pueden combinar filtros de categoría, estado y responsable. Los totales superiores corresponden a toda la bandeja.

## Despliegue en Vercel

1. Vincula un proyecto Next.js de tu equipo con `vercel link`. Desde su directorio instala Supabase con `vercel integration add supabase --environment production --no-env-pull`, seleccionando el plan de evaluación. También puedes conectar un proyecto Supabase existente. [Despliegue con CLI](https://vercel.com/docs/projects/deploy-from-cli) · [Integración de Supabase](https://vercel.com/marketplace/supabase)
2. La integración proporciona la URL, la clave pública y la clave privada. La aplicación reconoce `NEXT_PUBLIC_SUPABASE_URL` o `SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` o `SUPABASE_PUBLISHABLE_KEY`, y `SUPABASE_SECRET_KEY` o `SUPABASE_SERVICE_ROLE_KEY`. Solo los procesos de servidor y los scripts de administración utilizan la clave privada.
3. Aplica la migración SQL y ejecuta `npm run seed:users` apuntando a la instancia de evaluación con su URL, su clave privada y la contraseña de demo. Si partes de cero, ejecuta allí también la importación con un proveedor configurado. Si el lote ya se clasificó, sigue el procedimiento de traslado de abajo.
4. Deja `LLM_PROVIDER` vacío en la configuración de producción para usar AI Gateway con OIDC. Ejecuta `vercel deploy --prod`, configura la URL publicada en Supabase Auth y verifica el acceso del administrador y de los cuatro responsables. Crea un ticket de prueba para comprobar la clasificación desde el despliegue.

### Trasladar los correos ya clasificados

Guarda una instantánea privada de los 50 tickets de origen `email` de la base verificada. Incluye sus identificadores, remitente, asunto, cuerpo, fecha, estado, categoría actual, `model_category_id`, `confidence` y `reason`. Aplica el esquema y crea los cinco usuarios y las cuatro categorías en destino antes de restaurar los tickets.

Restaura en una transacción. Inserta cada fila con su `source_id` original y con `category_id` igual a `model_category_id`. Omite `owner_id` para que el trigger asigne el usuario de la nueva instancia. Si había una corrección, actualiza después la categoría actual de esa fila. Usa `ON CONFLICT (source_id) DO NOTHING` y compara los campos de los 50 tickets con la instantánea antes de confirmar. Así se conservan las predicciones, motivos y correcciones sin volver a llamar al modelo. Al repetir la importación, el resumen debe mostrar 50 ya clasificados.

## Verificación y alcance

```sh
npm run typecheck
npm run build
npm run import:emails -- --check
```

En esta copia se importaron y clasificaron los 50 correos con Qwen3 14B. La segunda ejecución encontró los mismos 50 tickets ya clasificados. Se cotejaron los campos del correo y las fechas con el archivo original. Al iniciar sesión, administración vio 50, Lucía vio 20, Marc vio 12, Irene vio 8 y Dani vio 10. Estos recuentos describen la distribución de este modelo.

La prueba de navegador creó un ticket manual, comprobó su clasificación, corrigió la categoría y movió el ticket desde el tablero del nuevo responsable. Tras recargar, el cambio de estado persistía, la propuesta inicial seguía visible y el responsable anterior había perdido el acceso. El ticket temporal se retiró al terminar. También se probaron en PostgreSQL las importaciones y decisiones de clasificación simultáneas. Las rutas de error del proveedor y de salida inválida se comprobaron con respuestas simuladas.

Los filtros y el kanban se actualizan después de cada operación y al recargar la página. La primera versión deja fuera las notificaciones en tiempo real y un panel de precisión del modelo. Con etiquetas de referencia se podrían medir los aciertos por categoría y evaluar por separado los correos ambiguos y multilingües. Para un volumen mayor, movería los filtros y la paginación de pantalla al servidor.

Se usó Codex para implementar la aplicación, la migración, el clasificador, la interfaz y las verificaciones locales. La imagen de la pantalla de acceso se generó para este proyecto.
