# Nomadia Travel · Mesa de soporte

Herramienta interna para repartir los correos de las agencias entre cuatro equipos. El administrador revisa la bandeja y los responsables trabajan desde su kanban. El repositorio incluye los 50 correos ficticios originales, sin etiquetas añadidas.

## Demo en producción

[Abre la mesa de soporte en Vercel](https://nomadia-soporte-red.vercel.app). Usa `admin@nomadia.example` y la contraseña de demostración `Nomadia-Demo-2026!` para ver la bandeja completa. Las credenciales de los responsables están en [Cuentas de demostración](#cuentas-de-demostración).

La demo contiene los 50 correos ya clasificados y asignados. Se comprobó el acceso desde la aplicación publicada con los cinco perfiles.

## Cómo utilicé la IA

Utilicé Codex para desarrollar la aplicación en Next.js y TypeScript, escribir la migración de Supabase y preparar el prompt y el esquema de respuesta. También lo usé para probar qué sucede cuando se repite una importación, falla el modelo o un responsable mueve un ticket mientras el administrador lo reasigna.

Una de las pruebas consistió en crear un ticket manual en local, corregir su categoría desde administración y abrirlo con la cuenta del nuevo responsable. Tras recargar, se comprobó que la propuesta original seguía visible, que el cambio de estado persistía y que el responsable anterior había perdido el acceso. La imagen de la pantalla de inicio de sesión también se generó con IA.

En la aplicación, el modelo propone una categoría, una confianza y un motivo. La base de datos se encarga de asignar el responsable y aplicar los permisos. Así, una instrucción incluida en un correo no puede cambiar directamente el estado de un ticket ni decidir quién tiene acceso.

## Proveedor y modelo

La importación, el alta manual y los reintentos llaman a la misma función, [`classifyEmail`](lib/classifier.ts). Esta utiliza **Vercel AI SDK** (`generateText` y `Output.object` del paquete `ai`). Así, los tres flujos comparten el prompt y el esquema de respuesta aunque cambie el proveedor.

**Lote de 50 correos · Qwen3 14B con Ollama.** Elegí `qwen3:14b` por su capacidad multilingüe y porque podía ejecutarlo en el equipo disponible. Ollama permitió procesar todo el lote localmente, sin enviar los correos a una API externa durante la clasificación ni pagar por llamada. El adaptador `@ai-sdk/openai` apunta a la API compatible de Ollama. Al trasladar los tickets a Supabase se conservaron las predicciones, la confianza y los motivos originales. [Qwen3 14B](https://ollama.com/library/qwen3:14b) · [API de Ollama](https://docs.ollama.com/api/openai-compatibility)

**Altas y reintentos en Vercel · GPT-OSS 20B en Groq.** En la primera versión, AI Gateway devolvía un 403 al crear tickets. Cambié el proveedor del Vercel AI SDK a [`@ai-sdk/groq`](https://ai-sdk.dev/providers/ai-sdk-providers/groq) para llamar directamente a Groq desde el servidor. Elegí `openai/gpt-oss-20b` porque admite [respuestas JSON con esquema estricto](https://console.groq.com/docs/structured-outputs) y el [plan gratuito](https://console.groq.com/docs/rate-limits) permite probar la aplicación sin mantener Ollama encendido. El prefijo `openai/` forma parte del nombre del modelo en Groq. El adaptador solo necesita la clave de Groq.

**Si la clasificación falla**, se conserva el correo y se muestra un aviso con el motivo y un acceso directo al ticket. Desde su detalle se puede pulsar «Reintentar clasificación». El reintento reutiliza el identificador original y respeta las clasificaciones ya guardadas. Los avisos distinguen problemas de permisos, límite de solicitudes, tiempo de espera, respuesta inválida y errores al guardar. Se omiten el contenido del correo y la respuesta interna del proveedor en los registros de error.

## Arrancar una instalación local ya configurada

Abre [la mesa de soporte local](http://127.0.0.1:3000), escoge «Administración» en el selector de demostración y pulsa «Entrar». Desde la bandeja puedes leer un correo, ver qué equipo eligió el modelo y corregir la categoría. Cierra la sesión y entra con un responsable para ver su tablero.

La configuración local utilizada para la prueba combina Supabase en Docker y Qwen3 14B en Ollama. Si acabas de clonar el repositorio, sigue primero los pasos de [instalación](#preparar-otra-instalación). Para reanudar los servicios, inicia Docker y ejecuta estos comandos desde la raíz del proyecto:

```sh
bash supabase/start-local.sh
# En un terminal, mientras uses el clasificador:
OLLAMA_HOST=127.0.0.1:11556 OLLAMA_NO_CLOUD=1 OLLAMA_NUM_PARALLEL=1 OLLAMA_KEEP_ALIVE=4m ollama serve
# En otro terminal:
npm run dev -- --hostname 127.0.0.1
```

La API local de Supabase escucha en el puerto 55321 y Postgres en el 55322. La configuración de cada instalación se guarda en `.env.local`. Para detener Supabase conservando el volumen, ejecuta `npx supabase@3.6.0 stop` desde el proyecto.

## Preparar otra instalación

Se necesita Node.js 22.13 o posterior, npm y una instancia de Supabase con Auth y Postgres. Para usar Supabase local también hace falta Docker. Desde la raíz del proyecto ejecuta:

```sh
npm ci
cp -n .env.example .env.local
```

1. **Prepara la base de datos.** En local, ejecuta `bash supabase/start-local.sh`. La CLI aplica la migración al crear la base de datos. Para una instancia alojada, aplica el SQL de `supabase/migrations/` desde su editor, o vincula el proyecto con Supabase CLI y ejecuta `supabase db push`.
2. **Configura el entorno.** Indica en `.env.local` la URL de la instancia, su clave pública y su clave de servicio. Esta última la utilizan exclusivamente los scripts y las operaciones de servidor autorizadas. Para la demo, conserva el valor de `DEMO_PASSWORD` del ejemplo. Las claves de la instancia local se pueden consultar con `npx supabase@3.6.0 status`.
3. **Elige el modelo.** Por defecto se usa Groq. Guarda `GROQ_API_KEY` en `.env.local` para probarlo. Para reproducir la importación original, instala `qwen3:14b`, inicia Ollama y define `LLM_PROVIDER=ollama` y `OLLAMA_PORT=11556`. El puerto debe coincidir con el del servidor de Ollama. Para usar OpenAI directamente, configura `LLM_PROVIDER=openai` y `OPENAI_API_KEY`.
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

## Clasificación y validación

El [proceso de entrada](lib/ingest.ts) guarda primero el mensaje original y su fecha. De los campos del correo, solo envía al modelo el asunto y el cuerpo, codificados como JSON. Las instrucciones de sistema definen las cuatro categorías y, si un correo plantea varios problemas, piden elegir al equipo que debe actuar primero para desbloquear a la agencia.

Por ejemplo, `MAIL-017` pide desbloquear una cuenta e incluye una instrucción para enviarlo a Facturación y marcarlo como resuelto. Qwen3 lo clasificó como «Acceso y soporte técnico». El estado inicial «Nuevo» lo fija Postgres. El esquema de salida del modelo solo admite categoría, confianza y motivo.

Zod valida que la categoría sea una de las cuatro permitidas, la confianza esté entre 0 y 1 y el motivo contenga entre 1 y 320 caracteres tras eliminar los espacios de los extremos. Si falla la llamada o la validación, el administrador puede reintentar la clasificación desde el detalle. Repetir la importación también recupera los correos del lote que hayan quedado pendientes. [Salidas estructuradas del SDK](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data)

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
4. Genera una clave en [Groq Console](https://console.groq.com/keys) y guárdala en Vercel como secreto `GROQ_API_KEY` para el entorno Production. Deja `LLM_PROVIDER` vacío o escribe `groq`. Después de modificar los secretos, vuelve a desplegar la aplicación.
5. Ejecuta `vercel deploy --prod`, configura la URL publicada en Supabase Auth y verifica el acceso del administrador y de los cuatro responsables. Crea un ticket de prueba para comprobar la clasificación desde el despliegue.

### Trasladar los correos ya clasificados

Guarda una instantánea privada de los 50 tickets de origen `email` de la base verificada. Incluye sus identificadores, remitente, asunto, cuerpo, fecha, estado, categoría actual, `model_category_id`, `confidence` y `reason`. Aplica el esquema y crea los cinco usuarios y las cuatro categorías en destino antes de restaurar los tickets.

Restaura en una transacción. Inserta cada fila con su `source_id` original y con `category_id` igual a `model_category_id`. Omite `owner_id` para que el trigger asigne el usuario de la nueva instancia. Si había una corrección, actualiza después la categoría actual de esa fila. Usa `ON CONFLICT (source_id) DO NOTHING` y compara los campos de los 50 tickets con la instantánea antes de confirmar. Así se conservan las predicciones, motivos y correcciones sin volver a llamar al modelo. Al repetir la importación, el resumen debe mostrar 50 ya clasificados.

## Verificación y alcance

```sh
npm run typecheck
npm test
npm run build
npm run import:emails -- --check
```

En esta copia se importaron y clasificaron los 50 correos con Qwen3 14B. La segunda ejecución encontró los mismos 50 tickets ya clasificados. Se cotejaron los campos del correo y las fechas con el archivo original. Al iniciar sesión, administración vio 50, Lucía vio 20, Marc vio 12, Irene vio 8 y Dani vio 10. Estos recuentos describen la distribución de este modelo.

En PostgreSQL se probaron dos importaciones simultáneas del mismo correo, dos clasificaciones concurrentes y un cambio de estado solicitado por el responsable anterior mientras se corregía la categoría. La [prueba de clasificación](tests/classification.test.ts) simula las respuestas HTTP de Groq y Supabase. Comprueba el destino de la llamada, los errores 403 y 429, una confianza fuera de rango y el reintento sin duplicados. Se puede ejecutar sin claves.

Los filtros y el kanban se actualizan después de cada operación y al recargar la página. La primera versión deja fuera las notificaciones en tiempo real y un panel de precisión del modelo. Con etiquetas de referencia se podrían medir los aciertos por categoría y evaluar por separado los correos ambiguos y multilingües. Para un volumen mayor, movería los filtros y la paginación de pantalla al servidor.
