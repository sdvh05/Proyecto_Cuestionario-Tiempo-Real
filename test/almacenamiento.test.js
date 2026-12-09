const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { runInNewContext } = require('node:vm');

test('El almacenamiento existente envía resultados y metadatos a una consulta parametrizada e idempotente', async () => {
  const consultas = [];
  const respuesta = { finalizada: new Date(), detalle: { resultados: [{ nombre: 'Ana', opcion: 0, puntos: 3 }] } };
  class PoolPrueba {
    on() {}
    async query(sql, parametros) {
      consultas.push({ sql, parametros });
      return { rows: [respuesta] };
    }
  }
  const contexto = {
    require: nombre => {
      assert.equal(nombre, 'pg');
      return { Pool: PoolPrueba };
    },
    process: { env: { PGDATABASE: 'solo_contrato_de_prueba' } },
    module: { exports: {} }, console
  };
  runInNewContext(readFileSync(require.resolve('../almacenamiento'), 'utf8'), contexto);
  const almacenamiento = contexto.module.exports;
  const pregunta = { enunciado: 'Prueba', opciones: ['A', 'B', 'C', 'D'], correcta: 0, segundos: 5 };
  await almacenamiento.guardarPartida('id-ronda', '123456', pregunta, respuesta.finalizada,
    respuesta.detalle.resultados, { partidaId: 'id-partida', titulo: 'Título', numero: 3, total: 10 });
  assert.match(consultas[0].sql, /VALUES \(\$1,\$2,\$3,\$4,\$5\) ON CONFLICT \(id\) DO NOTHING/);
  assert.equal(consultas[0].parametros[0], 'id-ronda');
  assert.equal(consultas[0].parametros[1], '123456');
  const detalle = JSON.parse(consultas[0].parametros[4]);
  assert.deepEqual(detalle.resultados, respuesta.detalle.resultados);
  assert.equal(detalle.partidaId, 'id-partida');
  assert.equal(detalle.numero, 3);
  assert.equal(detalle.total, 10);
  assert.equal((await almacenamiento.historial('123456'))[0], respuesta);
  assert.equal(consultas[1].parametros[0], '123456');
});
