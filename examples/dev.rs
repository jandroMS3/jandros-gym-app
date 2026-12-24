// Local dev server: `cargo run --example dev` (reads .env, applies migrations).
#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    tracing_subscriber::fmt().init();

    let state = gym_api::AppState::from_env()?;
    gym_api::migrate(&state.pool).await?;

    let listener = tokio::net::TcpListener::bind("127.0.0.1:3001").await?;
    println!("API escuchando en http://127.0.0.1:3001");
    axum::serve(listener, gym_api::router(state)).await?;
    Ok(())
}
