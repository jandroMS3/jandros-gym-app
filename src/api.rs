use std::collections::{BTreeMap, HashSet};

use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
};
use chrono::NaiveDate;
use serde::{Deserialize, Serialize};
use sqlx::{FromRow, PgPool};

use crate::{
    AppState,
    error::{AppError, AppResult},
};

#[derive(Serialize, FromRow)]
pub struct Exercise {
    id: i32,
    workout_id: i32,
    position: i32,
    name: String,
    slug: String,
    sets: i32,
    rep_min: i32,
    rep_max: i32,
    per_side: bool,
}

#[derive(Serialize, FromRow)]
struct WorkoutRow {
    id: i32,
    day_number: i32,
    name: String,
}

#[derive(Serialize)]
pub struct Workout {
    id: i32,
    day_number: i32,
    name: String,
    exercises: Vec<Exercise>,
}

pub async fn list_workouts(State(state): State<AppState>) -> AppResult<Json<Vec<Workout>>> {
    let workouts: Vec<WorkoutRow> =
        sqlx::query_as("SELECT id, day_number, name FROM workouts ORDER BY day_number")
            .fetch_all(&state.pool)
            .await?;
    let exercises: Vec<Exercise> = sqlx::query_as(
        "SELECT id, workout_id, position, name, slug, sets, rep_min, rep_max, per_side
         FROM exercises ORDER BY workout_id, position",
    )
    .fetch_all(&state.pool)
    .await?;

    let mut by_workout: BTreeMap<i32, Vec<Exercise>> = BTreeMap::new();
    for exercise in exercises {
        by_workout
            .entry(exercise.workout_id)
            .or_default()
            .push(exercise);
    }
    Ok(Json(
        workouts
            .into_iter()
            .map(|w| Workout {
                exercises: by_workout.remove(&w.id).unwrap_or_default(),
                id: w.id,
                day_number: w.day_number,
                name: w.name,
            })
            .collect(),
    ))
}

#[derive(Serialize, FromRow)]
pub struct SetEntry {
    set_number: i32,
    side: Option<String>,
    weight_kg: f64,
    reps: i32,
}

#[derive(FromRow)]
struct LastRow {
    exercise_id: i32,
    performed_at: NaiveDate,
    best_weight: f64,
    #[sqlx(flatten)]
    entry: SetEntry,
}

#[derive(Serialize)]
pub struct LastPerformance {
    exercise_id: i32,
    performed_at: NaiveDate,
    best_weight: f64,
    sets: Vec<SetEntry>,
}

// Most recent logged sets for each exercise of a workout. Exercises sharing a
// slug (e.g. curls on days 2 and 5) reuse each other's history.
pub async fn last_performance(
    State(state): State<AppState>,
    Path(workout_id): Path<i32>,
) -> AppResult<Json<Vec<LastPerformance>>> {
    let rows: Vec<LastRow> = sqlx::query_as(
        "SELECT e.id AS exercise_id, last.performed_at,
                records.best_weight, l.set_number, l.side, l.weight_kg, l.reps
         FROM exercises e
         JOIN LATERAL (
             SELECT s.id, s.performed_at
             FROM sessions s
             JOIN set_logs sl ON sl.session_id = s.id
             JOIN exercises e2 ON e2.id = sl.exercise_id
             WHERE e2.slug = e.slug
             ORDER BY s.performed_at DESC, s.id DESC
             LIMIT 1
         ) last ON TRUE
         JOIN LATERAL (
             SELECT MAX(best.weight_kg)::float8 AS best_weight
             FROM set_logs best
             JOIN exercises be ON be.id = best.exercise_id
             WHERE be.slug = e.slug
         ) records ON TRUE
         JOIN set_logs l ON l.session_id = last.id
         JOIN exercises le ON le.id = l.exercise_id AND le.slug = e.slug
         WHERE e.workout_id = $1
         ORDER BY e.position, l.set_number, l.side",
    )
    .bind(workout_id)
    .fetch_all(&state.pool)
    .await?;

    let mut result: Vec<LastPerformance> = Vec::new();
    for row in rows {
        match result.last_mut() {
            Some(last) if last.exercise_id == row.exercise_id => last.sets.push(row.entry),
            _ => result.push(LastPerformance {
                exercise_id: row.exercise_id,
                performed_at: row.performed_at,
                best_weight: row.best_weight,
                sets: vec![row.entry],
            }),
        }
    }
    Ok(Json(result))
}

#[derive(Deserialize)]
pub struct SetInput {
    exercise_id: i32,
    set_number: i32,
    side: Option<String>,
    weight_kg: f64,
    reps: i32,
}

#[derive(Deserialize)]
pub struct SessionInput {
    workout_id: i32,
    performed_at: Option<NaiveDate>,
    notes: Option<String>,
    sets: Vec<SetInput>,
}

async fn validate_sets(pool: &PgPool, workout_id: i32, sets: &[SetInput]) -> AppResult<()> {
    if sets.is_empty() {
        return Err(AppError::BadRequest("no hay series que guardar".into()));
    }
    let valid_ids: HashSet<i32> =
        sqlx::query_scalar("SELECT id FROM exercises WHERE workout_id = $1")
            .bind(workout_id)
            .fetch_all(pool)
            .await?
            .into_iter()
            .collect();
    for set in sets {
        let side_ok = matches!(set.side.as_deref(), None | Some("L") | Some("R"));
        let valid = valid_ids.contains(&set.exercise_id)
            && set.set_number > 0
            && side_ok
            && set.weight_kg.is_finite()
            && (0.0..=1000.0).contains(&set.weight_kg)
            && (0..=1000).contains(&set.reps);
        if !valid {
            return Err(AppError::BadRequest("serie inválida".into()));
        }
    }
    Ok(())
}

async fn insert_sets(
    tx: &mut sqlx::PgConnection,
    session_id: i32,
    sets: &[SetInput],
) -> AppResult<()> {
    for set in sets {
        sqlx::query(
            "INSERT INTO set_logs (session_id, exercise_id, set_number, side, weight_kg, reps)
             VALUES ($1, $2, $3, $4, $5, $6)",
        )
        .bind(session_id)
        .bind(set.exercise_id)
        .bind(set.set_number)
        .bind(set.side.as_deref())
        .bind(set.weight_kg)
        .bind(set.reps)
        .execute(&mut *tx)
        .await?;
    }
    Ok(())
}

#[derive(Serialize)]
pub struct Created {
    id: i32,
}

pub async fn create_session(
    State(state): State<AppState>,
    Json(input): Json<SessionInput>,
) -> AppResult<(StatusCode, Json<Created>)> {
    validate_sets(&state.pool, input.workout_id, &input.sets).await?;

    let mut tx = state.pool.begin().await?;
    let id: i32 = sqlx::query_scalar(
        "INSERT INTO sessions (workout_id, performed_at, notes)
         VALUES ($1, COALESCE($2, CURRENT_DATE), $3) RETURNING id",
    )
    .bind(input.workout_id)
    .bind(input.performed_at)
    .bind(input.notes.as_deref().filter(|n| !n.trim().is_empty()))
    .fetch_one(&mut *tx)
    .await?;
    insert_sets(&mut tx, id, &input.sets).await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(Created { id })))
}

#[derive(Serialize, FromRow)]
pub struct SessionSummary {
    id: i32,
    workout_id: i32,
    workout_name: String,
    day_number: i32,
    performed_at: NaiveDate,
    notes: Option<String>,
    total_sets: i64,
    volume: f64,
}

#[derive(Deserialize)]
pub struct Pagination {
    limit: Option<i64>,
    offset: Option<i64>,
}

const SESSION_SUMMARY_SELECT: &str =
    "SELECT s.id, s.workout_id, w.name AS workout_name, w.day_number, s.performed_at, s.notes,
            COUNT(l.id) AS total_sets,
            COALESCE(SUM(l.weight_kg * l.reps), 0)::float8 AS volume
     FROM sessions s
     JOIN workouts w ON w.id = s.workout_id
     LEFT JOIN set_logs l ON l.session_id = s.id";

pub async fn list_sessions(
    State(state): State<AppState>,
    Query(page): Query<Pagination>,
) -> AppResult<Json<Vec<SessionSummary>>> {
    let sql = format!(
        "{SESSION_SUMMARY_SELECT}
         GROUP BY s.id, w.id
         ORDER BY s.performed_at DESC, s.id DESC
         LIMIT $1 OFFSET $2"
    );
    let rows = sqlx::query_as(sql.as_str())
        .bind(page.limit.unwrap_or(50).clamp(1, 200))
        .bind(page.offset.unwrap_or(0).max(0))
        .fetch_all(&state.pool)
        .await?;
    Ok(Json(rows))
}

#[derive(Serialize, FromRow)]
pub struct SessionSet {
    exercise_id: i32,
    exercise_name: String,
    slug: String,
    set_number: i32,
    side: Option<String>,
    weight_kg: f64,
    reps: i32,
}

#[derive(Serialize)]
pub struct SessionDetail {
    #[serde(flatten)]
    summary: SessionSummary,
    sets: Vec<SessionSet>,
}

pub async fn get_session(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> AppResult<Json<SessionDetail>> {
    let sql = format!("{SESSION_SUMMARY_SELECT} WHERE s.id = $1 GROUP BY s.id, w.id");
    let summary: SessionSummary = sqlx::query_as(sql.as_str())
        .bind(id)
        .fetch_one(&state.pool)
        .await?;
    let sets: Vec<SessionSet> = sqlx::query_as(
        "SELECT l.exercise_id, e.name AS exercise_name, e.slug, l.set_number, l.side,
                l.weight_kg, l.reps
         FROM set_logs l
         JOIN exercises e ON e.id = l.exercise_id
         WHERE l.session_id = $1
         ORDER BY e.position, l.set_number, l.side",
    )
    .bind(id)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(SessionDetail { summary, sets }))
}

#[derive(Serialize, FromRow)]
struct ExportWorkout {
    id: i32,
    day_number: i32,
    name: String,
}

#[derive(Serialize, FromRow)]
struct ExportExercise {
    id: i32,
    workout_id: i32,
    position: i32,
    name: String,
    slug: String,
    sets: i32,
    rep_min: i32,
    rep_max: i32,
    per_side: bool,
}

#[derive(Serialize, FromRow)]
struct ExportSessionRow {
    id: i32,
    workout_id: i32,
    workout_name: String,
    day_number: i32,
    performed_at: NaiveDate,
    notes: Option<String>,
}

#[derive(FromRow)]
struct ExportSetRow {
    session_id: i32,
    #[sqlx(flatten)]
    set: SessionSet,
}

#[derive(Serialize)]
struct ExportSession {
    #[serde(flatten)]
    session: ExportSessionRow,
    sets: Vec<SessionSet>,
}

#[derive(Serialize)]
pub struct DataExport {
    workouts: Vec<ExportWorkout>,
    exercises: Vec<ExportExercise>,
    sessions: Vec<ExportSession>,
}

pub async fn export_data(State(state): State<AppState>) -> AppResult<Json<DataExport>> {
    let workouts = sqlx::query_as("SELECT id, day_number, name FROM workouts ORDER BY day_number")
        .fetch_all(&state.pool)
        .await?;
    let exercises = sqlx::query_as(
        "SELECT id, workout_id, position, name, slug, sets, rep_min, rep_max, per_side
         FROM exercises ORDER BY workout_id, position",
    )
    .fetch_all(&state.pool)
    .await?;
    let session_rows: Vec<ExportSessionRow> = sqlx::query_as(
        "SELECT s.id, s.workout_id, w.name AS workout_name, w.day_number,
                s.performed_at, s.notes
         FROM sessions s
         JOIN workouts w ON w.id = s.workout_id
         ORDER BY s.performed_at DESC, s.id DESC",
    )
    .fetch_all(&state.pool)
    .await?;
    let set_rows: Vec<ExportSetRow> = sqlx::query_as(
        "SELECT l.session_id, l.exercise_id, e.name AS exercise_name, e.slug,
                l.set_number, l.side, l.weight_kg, l.reps
         FROM set_logs l
         JOIN exercises e ON e.id = l.exercise_id
         ORDER BY l.session_id, e.position, l.set_number, l.side",
    )
    .fetch_all(&state.pool)
    .await?;

    let mut sets_by_session: BTreeMap<i32, Vec<SessionSet>> = BTreeMap::new();
    for row in set_rows {
        sets_by_session
            .entry(row.session_id)
            .or_default()
            .push(row.set);
    }
    let sessions = session_rows
        .into_iter()
        .map(|session| ExportSession {
            sets: sets_by_session.remove(&session.id).unwrap_or_default(),
            session,
        })
        .collect();

    Ok(Json(DataExport {
        workouts,
        exercises,
        sessions,
    }))
}

pub async fn update_session(
    State(state): State<AppState>,
    Path(id): Path<i32>,
    Json(input): Json<SessionInput>,
) -> AppResult<Json<Created>> {
    let workout_id: i32 = sqlx::query_scalar("SELECT workout_id FROM sessions WHERE id = $1")
        .bind(id)
        .fetch_one(&state.pool)
        .await?;
    if workout_id != input.workout_id {
        return Err(AppError::BadRequest(
            "no se puede cambiar el día de una sesión".into(),
        ));
    }
    validate_sets(&state.pool, workout_id, &input.sets).await?;

    let mut tx = state.pool.begin().await?;
    sqlx::query(
        "UPDATE sessions SET performed_at = COALESCE($2, performed_at), notes = $3 WHERE id = $1",
    )
    .bind(id)
    .bind(input.performed_at)
    .bind(input.notes.as_deref().filter(|n| !n.trim().is_empty()))
    .execute(&mut *tx)
    .await?;
    sqlx::query("DELETE FROM set_logs WHERE session_id = $1")
        .bind(id)
        .execute(&mut *tx)
        .await?;
    insert_sets(&mut tx, id, &input.sets).await?;
    tx.commit().await?;
    Ok(Json(Created { id }))
}

pub async fn delete_session(
    State(state): State<AppState>,
    Path(id): Path<i32>,
) -> AppResult<StatusCode> {
    let result = sqlx::query("DELETE FROM sessions WHERE id = $1")
        .bind(id)
        .execute(&state.pool)
        .await?;
    if result.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Serialize, FromRow)]
pub struct ExerciseOption {
    slug: String,
    name: String,
}

pub async fn list_exercises(State(state): State<AppState>) -> AppResult<Json<Vec<ExerciseOption>>> {
    let rows = sqlx::query_as(
        "SELECT slug, (array_agg(name ORDER BY workout_id, position))[1] AS name
         FROM exercises GROUP BY slug ORDER BY MIN(workout_id), MIN(position)",
    )
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(rows))
}

#[derive(Serialize, FromRow)]
pub struct ProgressPoint {
    session_id: i32,
    performed_at: NaiveDate,
    max_weight: f64,
    est_1rm: f64,
    volume: f64,
    total_reps: i64,
}

pub async fn exercise_progress(
    State(state): State<AppState>,
    Path(slug): Path<String>,
) -> AppResult<Json<Vec<ProgressPoint>>> {
    let rows = sqlx::query_as(
        "SELECT s.id AS session_id, s.performed_at,
                MAX(l.weight_kg)::float8 AS max_weight,
                MAX(l.weight_kg * (1.0 + l.reps::float8 / 30.0))::float8 AS est_1rm,
                SUM(l.weight_kg * l.reps)::float8 AS volume,
                SUM(l.reps)::int8 AS total_reps
         FROM set_logs l
         JOIN exercises e ON e.id = l.exercise_id
         JOIN sessions s ON s.id = l.session_id
         WHERE e.slug = $1
         GROUP BY s.id
         ORDER BY s.performed_at, s.id",
    )
    .bind(slug)
    .fetch_all(&state.pool)
    .await?;
    Ok(Json(rows))
}

pub async fn health() -> &'static str {
    "ok"
}
