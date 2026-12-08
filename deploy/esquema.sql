BEGIN;
CREATE SCHEMA IF NOT EXISTS juego AUTHORIZATION cuestionario_app;
SET LOCAL ROLE cuestionario_app;
CREATE TABLE IF NOT EXISTS juego.preguntas (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    enunciado text NOT NULL UNIQUE,
    opciones text[] NOT NULL CHECK (cardinality(opciones) = 4),
    correcta integer NOT NULL CHECK (correcta BETWEEN 0 AND 3)
);
CREATE TABLE IF NOT EXISTS juego.partidas (
    id uuid PRIMARY KEY,
    codigo text NOT NULL,
    pregunta_id integer NOT NULL REFERENCES juego.preguntas(id),
    finalizada timestamptz NOT NULL,
    detalle jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS partidas_codigo_fecha ON juego.partidas (codigo, finalizada DESC);
ALTER TABLE juego.partidas ALTER COLUMN pregunta_id DROP NOT NULL;
CREATE TABLE IF NOT EXISTS juego.cuestionarios (
    id uuid PRIMARY KEY,
    titulo text NOT NULL,
    preguntas jsonb NOT NULL CHECK (jsonb_array_length(preguntas) BETWEEN 10 AND 100),
    creado timestamptz NOT NULL DEFAULT now()
);
COMMIT;
