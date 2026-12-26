# appGYM

App personal para registrar entrenamientos (peso y repeticiones por serie), con histórico y progreso.

- Durante el entrenamiento: temporizador de descanso configurable y borradores guardados en el navegador.
- Progreso: récords personales y sugerencias informativas al completar el rango de repeticiones.
- Datos: exportación del historial completo a CSV o JSON.
- **Backend:** Rust (Axum + sqlx) como Vercel Function (`api/index.rs`), lógica en `src/`.
- **Base de datos:** Postgres (Neon). Migraciones y datos iniciales en `migrations/`.
- **Frontend:** Vite + React + Tailwind + Recharts en `web/`.
- **Login:** un único PIN (`APP_PIN`) y cookie firmada.

## Desarrollo local

```sh
docker run -d --name appgym-pg -e POSTGRES_PASSWORD=gym -e POSTGRES_DB=gym -p 5433:5432 postgres:17
cp .env.example .env            # ajusta APP_PIN y SESSION_SECRET
cargo run --example dev         # API en :3001, aplica migraciones al arrancar
cd web && npm install && npm run dev   # http://localhost:5173 (proxy de /api)
```

## Variables de entorno

| Variable | Descripción |
| --- | --- |
| `DATABASE_URL` | Cadena de conexión de Postgres (en Neon, la del pooler) |
| `APP_PIN` | PIN/contraseña de acceso. Usa algo largo: es lo único que protege tus datos |
| `SESSION_SECRET` | Cadena aleatoria de 32+ caracteres para firmar la cookie |
| `COOKIE_SECURE` | `false` solo en local sobre HTTP |

## Despliegue en Vercel

1. Crea la base de datos (Vercel → Storage → Neon) y copia `DATABASE_URL`.
2. Aplica las migraciones: `DATABASE_URL=... cargo run --example migrate`.
3. Define `DATABASE_URL`, `APP_PIN` y `SESSION_SECRET` en el proyecto de Vercel.
4. `vercel deploy --prod`.

El runtime de Rust de Vercel está en beta. Si diera problemas, el mismo crate puede servirse con `axum::serve` en cualquier host (ver `examples/dev.rs`).
