pub mod api;
pub mod auth;
pub mod error;

use std::time::Duration;

use axum::{
    Router, middleware,
    routing::{get, post},
};
use sqlx::{PgPool, postgres::PgPoolOptions};

#[derive(Clone)]
pub struct AppState {
    pub pool: PgPool,
    pub pin: String,
    pub secret: Vec<u8>,
    pub secure_cookie: bool,
}

impl AppState {
    // Required env: DATABASE_URL, APP_PIN, SESSION_SECRET. COOKIE_SECURE=false disables the Secure flag for local HTTP dev.
    pub fn from_env() -> Result<Self, String> {
        let var = |name: &str| std::env::var(name).map_err(|_| format!("falta la variable {name}"));
        let secret = var("SESSION_SECRET")?;
        if secret.len() < 32 {
            return Err("SESSION_SECRET debe tener al menos 32 caracteres".into());
        }
        let pool = PgPoolOptions::new()
            .max_connections(2)
            .acquire_timeout(Duration::from_secs(10))
            .connect_lazy(&var("DATABASE_URL")?)
            .map_err(|e| e.to_string())?;
        Ok(Self {
            pool,
            pin: var("APP_PIN")?,
            secret: secret.into_bytes(),
            secure_cookie: std::env::var("COOKIE_SECURE").map_or(true, |v| v != "false"),
        })
    }
}

pub async fn migrate(pool: &PgPool) -> Result<(), sqlx::migrate::MigrateError> {
    sqlx::migrate!("./migrations").run(pool).await
}

pub fn router(state: AppState) -> Router {
    let protected = Router::new()
        .route("/api/workouts", get(api::list_workouts))
        .route("/api/workouts/{id}/last", get(api::last_performance))
        .route(
            "/api/sessions",
            get(api::list_sessions).post(api::create_session),
        )
        .route(
            "/api/sessions/{id}",
            get(api::get_session)
                .put(api::update_session)
                .delete(api::delete_session),
        )
        .route("/api/exercises", get(api::list_exercises))
        .route(
            "/api/exercises/{slug}/progress",
            get(api::exercise_progress),
        )
        .route("/api/export", get(api::export_data))
        .route_layer(middleware::from_fn_with_state(
            state.clone(),
            auth::require_auth,
        ));

    Router::new()
        .route("/api/health", get(api::health))
        .route("/api/login", post(auth::login))
        .route("/api/logout", post(auth::logout))
        .route("/api/me", get(auth::me))
        .merge(protected)
        .with_state(state)
}
