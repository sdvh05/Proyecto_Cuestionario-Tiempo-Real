const { Pool } = require('pg');
const inicial = require('./pregunta.json');

const pool = process.env.PGDATABASE ? new Pool({ connectionTimeoutMillis: 5000 }) : null;
const cuestionariosLocales = new Map();
pool?.on('error', error => console.error('PostgreSQL:', error.message));

async function cargarPregunta() {
  if (!pool) return inicial;
  await pool.query(
    'INSERT INTO juego.preguntas (enunciado, opciones, correcta) VALUES ($1,$2,$3) ON CONFLICT (enunciado) DO NOTHING',
    [inicial.enunciado, inicial.opciones, inicial.correcta]
  );
  const { rows } = await pool.query('SELECT * FROM juego.preguntas WHERE enunciado = $1', [inicial.enunciado]);
  return rows[0];
}

async function guardarPartida(id, codigo, pregunta, finalizada, resultados, resumen = {}) {
  if (!pool) return;
  await pool.query(
    'INSERT INTO juego.partidas (id, codigo, pregunta_id, finalizada, detalle) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (id) DO NOTHING',
    [id, codigo, pregunta.id ?? null, finalizada, JSON.stringify({ pregunta, resultados, ...resumen })]
  );
}

async function historial(codigo) {
  if (!pool) throw new Error('PostgreSQL no está configurado');
  const { rows } = await pool.query(
    'SELECT finalizada, detalle FROM juego.partidas WHERE codigo = $1 ORDER BY finalizada DESC', [codigo]
  );
  return rows;
}

async function guardarCuestionario(cuestionario) {
  if (!pool) {
    cuestionariosLocales.set(cuestionario.id, cuestionario);
    return;
  }
  await pool.query(
    'INSERT INTO juego.cuestionarios (id, titulo, preguntas) VALUES ($1,$2,$3)',
    [cuestionario.id, cuestionario.titulo, JSON.stringify(cuestionario.preguntas)]
  );
}

async function listarCuestionarios() {
  if (!pool) return [...cuestionariosLocales.values()].map(({ id, titulo, preguntas }) => ({ id, titulo, cantidad: preguntas.length }));
  const { rows } = await pool.query(
    'SELECT id, titulo, jsonb_array_length(preguntas) AS cantidad FROM juego.cuestionarios ORDER BY creado DESC, id'
  );
  return rows;
}

async function obtenerCuestionario(id) {
  if (!pool) return cuestionariosLocales.get(id);
  const { rows } = await pool.query('SELECT id, titulo, preguntas FROM juego.cuestionarios WHERE id = $1', [id]);
  return rows[0];
}

module.exports = { cargarPregunta, guardarPartida, historial, guardarCuestionario, listarCuestionarios, obtenerCuestionario };
