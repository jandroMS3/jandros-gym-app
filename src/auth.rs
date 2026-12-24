use axum::{
    Json,
    extract::{Request, State},
    http::{HeaderMap, HeaderValue, StatusCode, header},
    middleware::Next,
    response::{IntoResponse, Response},
};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use hmac::{Hmac, KeyInit, Mac};
use serde::Deserialize;
use serde_json::json;
use sha2::Sha256;
use subtle::ConstantTimeEq;

use crate::{
    AppState,
    error::{AppError, AppResult},
};

const COOKIE_NAME: &str = "gym_session";
const SESSION_DAYS: i64 = 90;
const MAX_FAILURES: i64 = 10;
const FAILURE_WINDOW_MINUTES: i32 = 15;

type HmacSha256 = Hmac<Sha256>;

fn sign(secret: &[u8], payload: &str) -> String {
    let mut mac = HmacSha256::new_from_slice(secret).expect("HMAC accepts any key length");
    mac.update(payload.as_bytes());
    URL_SAFE_NO_PAD.encode(mac.finalize().into_bytes())
}

fn issue_token(secret: &[u8], now: i64) -> String {
    let expires = (now + SESSION_DAYS * 86_400).to_string();
    let signature = sign(secret, &expires);
    format!("{expires}.{signature}")
}

fn token_is_valid(secret: &[u8], token: &str, now: i64) -> bool {
    let Some((expires, signature)) = token.split_once('.') else {
        return false;
    };
    let Ok(expires_at) = expires.parse::<i64>() else {
        return false;
    };
    let expected = sign(secret, expires);
    expected.as_bytes().ct_eq(signature.as_bytes()).into() && expires_at > now
}

fn session_cookie(state: &AppState, value: &str, max_age: i64) -> HeaderValue {
    let secure = if state.secure_cookie { "; Secure" } else { "" };
    HeaderValue::from_str(&format!(
        "{COOKIE_NAME}={value}; HttpOnly; SameSite=Lax; Path=/; Max-Age={max_age}{secure}"
    ))
    .expect("cookie is valid ASCII")
}

fn cookie_value(headers: &HeaderMap) -> Option<&str> {
    headers
        .get_all(header::COOKIE)
        .iter()
        .filter_map(|v| v.to_str().ok())
        .flat_map(|v| v.split(';'))
        .filter_map(|pair| pair.trim().split_once('='))
        .find(|(name, _)| *name == COOKIE_NAME)
        .map(|(_, value)| value)
}

fn is_authenticated(state: &AppState, headers: &HeaderMap) -> bool {
    cookie_value(headers)
        .is_some_and(|token| token_is_valid(&state.secret, token, chrono::Utc::now().timestamp()))
}

pub async fn require_auth(
    State(state): State<AppState>,
    request: Request,
    next: Next,
) -> Response {
    if is_authenticated(&state, request.headers()) {
        next.run(request).await
    } else {
        AppError::Unauthorized.into_response()
    }
}

#[derive(Deserialize)]
pub struct LoginBody {
    pin: String,
}

pub async fn login(
    State(state): State<AppState>,
    Json(body): Json<LoginBody>,
) -> AppResult<Response> {
    let recent_failures: i64 = sqlx::query_scalar(
        "SELECT COUNT(*) FROM login_failures WHERE created_at > now() - make_interval(mins => $1)",
    )
    .bind(FAILURE_WINDOW_MINUTES)
    .fetch_one(&state.pool)
    .await?;
    if recent_failures >= MAX_FAILURES {
        return Err(AppError::TooManyAttempts);
    }

    let pin_matches: bool = body.pin.as_bytes().ct_eq(state.pin.as_bytes()).into();
    if !pin_matches {
        sqlx::query("INSERT INTO login_failures DEFAULT VALUES")
            .execute(&state.pool)
            .await?;
        sqlx::query("DELETE FROM login_failures WHERE created_at < now() - interval '1 day'")
            .execute(&state.pool)
            .await?;
        return Err(AppError::Unauthorized);
    }

    let token = issue_token(&state.secret, chrono::Utc::now().timestamp());
    let mut response = (StatusCode::OK, Json(json!({ "ok": true }))).into_response();
    response.headers_mut().append(
        header::SET_COOKIE,
        session_cookie(&state, &token, SESSION_DAYS * 86_400),
    );
    Ok(response)
}

pub async fn logout(State(state): State<AppState>) -> Response {
    let mut response = (StatusCode::OK, Json(json!({ "ok": true }))).into_response();
    response
        .headers_mut()
        .append(header::SET_COOKIE, session_cookie(&state, "", 0));
    response
}

pub async fn me(State(state): State<AppState>, headers: HeaderMap) -> Response {
    if is_authenticated(&state, &headers) {
        Json(json!({ "authenticated": true })).into_response()
    } else {
        AppError::Unauthorized.into_response()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_roundtrip_and_expiry() {
        let token = issue_token(b"secret", 1_000);
        assert!(token_is_valid(b"secret", &token, 1_001));
        assert!(!token_is_valid(b"other", &token, 1_001));
        assert!(!token_is_valid(b"secret", &token, 1_000 + SESSION_DAYS * 86_400 + 1));
        assert!(!token_is_valid(b"secret", "garbage", 1_001));
    }
}
