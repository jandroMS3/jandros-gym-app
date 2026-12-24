// Applies pending migrations: `DATABASE_URL=... cargo run --example migrate`.
#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    let url = std::env::var("DATABASE_URL")?;
    let pool = sqlx::PgPool::connect(&url).await?;
    gym_api::migrate(&pool).await?;
    println!("migraciones aplicadas");
    Ok(())
}
