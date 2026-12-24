use tower::ServiceBuilder;
use vercel_runtime::{Error, axum::VercelLayer};

#[tokio::main]
async fn main() -> Result<(), Error> {
    tracing_subscriber::fmt()
        .with_ansi(false)
        .without_time()
        .init();

    let state = gym_api::AppState::from_env()?;
    let app = ServiceBuilder::new()
        .layer(VercelLayer::new())
        .service(gym_api::router(state));
    vercel_runtime::run(app).await
}
