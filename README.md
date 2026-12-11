# Nomadia Travel · Mesa de soporte

Herramienta interna para repartir los correos de las agencias entre cuatro equipos. El administrador revisa la bandeja y los responsables trabajan desde su kanban. El repositorio incluye los 50 correos ficticios originales, sin etiquetas añadidas.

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
3. **Elige el modelo.** Para OpenAI, configura `OPENAI_API_KEY`. Para Ollama, instala `qwen3:14b`, inicia el servicio como en el ejemplo anterior y usa `LLM_PROVIDER=ollama` y `OLLAMA_PORT=11556`.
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

- **OpenAI en Vercel.** Con `LLM_PROVIDER=openai` y `OPENAI_API_KEY` se usa `gpt-4.1-mini` por defecto. Se eligió para una decisión multilingüe breve con salida estructurada y un coste bajo por mensaje. Se puede cambiar con `OPENAI_MODEL`. [Documentación del modelo](https://developers.openai.com/api/docs/models/gpt-4.1-mini)
- **Ollama en local.** Con `LLM_PROVIDER=ollama` se usa el modelo instalado `qwen3:14b` a través de la interfaz de chat de Ollama en loopback. Este modo permite recorrer el flujo completo sin credenciales comerciales. `OLLAMA_PORT` debe coincidir con el puerto del proceso local. [Compatibilidad de Ollama](https://docs.ollama.com/api/openai-compatibility)

Vercel AI SDK solicita un objeto con una categoría enumerada, confianza de 0 a 1 y motivo. Zod comprueba el resultado, incluida la presencia de un motivo de hasta 320 caracteres. Postgres impone restricciones adicionales. Si falla el proveedor, se agota el tiempo o el resultado es inválido, el correo queda en la bandeja con «Sin clasificar». Puede reintentarse desde el detalle o al repetir la importación. [Salidas estructuradas del SDK](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data)

Los correos ambiguos o breves reciben una predicción con menor confianza cuando el modelo detecta incertidumbre. Se asignan igualmente. El administrador puede consultar el motivo y corregir la categoría. La confianza es una estimación del modelo, sin calibración frente a las etiquetas de referencia.

## Datos y permisos

- El identificador de origen único evita duplicar correos al importar. Un reintento solo escribe la predicción si el ticket sigue sin clasificar. Las ejecuciones simultáneas pueden repetir una llamada al modelo, pero solo una propuesta queda guardada.
- La relación entre categoría y responsable reside en Postgres. Al corregir una categoría, la base de datos cambia también el responsable y conserva la propuesta, el motivo y la confianza iniciales. Los cambios de categoría y estado quedan registrados.
- Supabase Auth verifica la sesión. Los listados y las operaciones de cambio de estado y categoría usan los permisos del usuario. Las políticas de acceso por fila (RLS) restringen la lectura de tickets por responsable. Las funciones SQL comprueban de nuevo el permiso antes de escribir.
- En el tablero, se abre una tarjeta para leer el texto completo y moverla de estado. En administración se pueden combinar filtros de categoría, estado y responsable. Los totales superiores corresponden a toda la bandeja.

## Despliegue en Vercel

Usa un proyecto Supabase de evaluación, aplica su migración, configura las variables listadas en `.env.example` y ejecuta la provisión e importación contra esa instancia. En Vercel selecciona Next.js y configura la URL de Supabase, su clave pública, la clave de servicio, `OPENAI_API_KEY` y, si procede, `OPENAI_MODEL`. Usa `LLM_PROVIDER=openai` en el despliegue. Configura la URL del sitio en Supabase Auth y comprueba el acceso de ambos roles.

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
