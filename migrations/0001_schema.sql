CREATE TABLE workouts (
    id          SERIAL PRIMARY KEY,
    day_number  INT  NOT NULL UNIQUE,
    name        TEXT NOT NULL
);

CREATE TABLE exercises (
    id          SERIAL PRIMARY KEY,
    workout_id  INT  NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
    position    INT  NOT NULL,
    name        TEXT NOT NULL,
    -- the same slug across days groups the history of one movement
    slug        TEXT NOT NULL,
    sets        INT  NOT NULL,
    rep_min     INT  NOT NULL,
    rep_max     INT  NOT NULL,
    per_side    BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (workout_id, position)
);
CREATE INDEX exercises_slug_idx ON exercises(slug);

CREATE TABLE sessions (
    id           SERIAL PRIMARY KEY,
    workout_id   INT  NOT NULL REFERENCES workouts(id),
    performed_at DATE NOT NULL DEFAULT CURRENT_DATE,
    notes        TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessions_performed_idx ON sessions(performed_at DESC, id DESC);

CREATE TABLE set_logs (
    id          SERIAL PRIMARY KEY,
    session_id  INT  NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    exercise_id INT  NOT NULL REFERENCES exercises(id),
    set_number  INT  NOT NULL CHECK (set_number > 0),
    side        TEXT CHECK (side IN ('L', 'R')),
    weight_kg   DOUBLE PRECISION NOT NULL CHECK (weight_kg >= 0),
    reps        INT  NOT NULL CHECK (reps >= 0)
);
CREATE UNIQUE INDEX set_logs_unique_idx
    ON set_logs(session_id, exercise_id, set_number, COALESCE(side, ''));

CREATE TABLE login_failures (
    id         SERIAL PRIMARY KEY,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
