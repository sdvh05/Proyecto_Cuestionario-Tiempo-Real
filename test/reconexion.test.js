const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setTimeout: esperar } = require('node:timers/promises');
const { randomBytes } = require('node:crypto');
// El cliente distribuido por Socket.IO usa el WebSocket nativo de Node 24.
const { io: conectar } = require('../node_modules/socket.io/client-dist/socket.io.js');

process.env.PORT = '0';
process.env.APP_HOST = '127.0.0.1';
process.env.CLAVE_DOCENTE = randomBytes(16).toString('hex');
process.env.TOLERANCIA_DOCENTE_SEGUNDOS = '1.5';
delete process.env.PGDATABASE;
const almacenamiento = require('../almacenamiento');
const guardados = new Map();
let fallos = 0;
let esperaGuardado;
// Se comprueba el contrato de guardado sin simular una base PostgreSQL real.
almacenamiento.guardarPartida = async (id, codigo, pregunta, finalizada, resultados, resumen) => {
  if (esperaGuardado) await esperaGuardado;
  if (fallos > 0) {
    fallos--;
    throw new Error('Fallo de guardado provocado por la prueba');
  }
  guardados.set(id, structuredClone({ id, codigo, pregunta, finalizada, resultados, resumen }));
};
const { iniciarServidor, io, server } = require('../server');
let url;
let cuestionarioId;
const clientes = new Set();

function evento(socket, nombre, condicion = () => true, limite = 7000) {
  return new Promise((resolve, reject) => {
    const temporizador = setTimeout(() => {
      socket.off(nombre, recibir);
      reject(new Error(`No llegó ${nombre}`));
    }, limite);
    function recibir(datos) {
      if (!condicion(datos)) return;
      clearTimeout(temporizador);
      socket.off(nombre, recibir);
      resolve(datos);
    }
    socket.on(nombre, recibir);
  });
}

async function cliente() {
  const socket = conectar(url, { transports: ['websocket'], reconnection: false, autoConnect: false, forceNew: true });
  clientes.add(socket);
  const listo = evento(socket, 'connect');
  socket.connect();
  await listo;
  return socket;
}

async function solicitar(socket, envio, datos, respuesta) {
  const recibido = evento(socket, respuesta);
  socket.emit(envio, datos);
  return recibido;
}

before(async () => {
  await iniciarServidor();
  url = `http://127.0.0.1:${server.address().port}`;
  const docente = await cliente();
  await solicitar(docente, 'listar-cuestionarios', process.env.CLAVE_DOCENTE, 'cuestionarios');
  const cuestionario = await solicitar(docente, 'guardar-cuestionario', {
    titulo: 'Prueba de diez preguntas',
    preguntas: Array.from({ length: 10 }, (_, i) => ({
      enunciado: `Pregunta ${i + 1}`, opciones: ['Correcta', 'B', 'C', 'D'], correcta: 0, segundos: i === 1 ? 10 : 5
    }))
  }, 'cuestionario-guardado');
  cuestionarioId = cuestionario.id;
  docente.disconnect();
});

after(async () => {
  for (const socket of clientes) socket.disconnect();
  await new Promise(resolve => io.close(resolve));
});

async function partida(t, cantidad = 2) {
  const docente = await cliente();
  const sesionDocente = await solicitar(docente, 'crear-sala', {
    clave: process.env.CLAVE_DOCENTE, cuestionarioId
  }, 'sesion');
  const jugadores = [];
  for (let i = 0; i < cantidad; i++) {
    const socket = await cliente();
    const sesion = await solicitar(socket, 'unirse', { codigo: sesionDocente.codigo, nombre: `Jugador ${i + 1}` }, 'sesion');
    jugadores.push({ socket, sesion });
  }
  const sala = { docente, sesionDocente, jugadores, codigo: sesionDocente.codigo };
  t.after(async () => {
    fallos = 0;
    esperaGuardado = null;
    // Recuperar también permite limpiar una sala cuyo docente desconectó la prueba.
    const limpieza = await cliente();
    const recuperada = new Promise(resolve => {
      limpieza.once('sesion-recuperada', () => resolve(true));
      limpieza.once('sesion-invalida', () => resolve(false));
    });
    limpieza.emit('recuperar-sesion', sesionDocente);
    if (await recuperada) await solicitar(limpieza, 'cerrar-sala', undefined, 'sala-cerrada');
    for (const socket of clientes) socket.disconnect();
    clientes.clear();
  });
  return sala;
}

async function iniciar(sala) {
  return solicitar(sala.docente, 'iniciar-ronda', undefined, 'pregunta');
}

async function responder(socket, pregunta, opcion = 0) {
  return solicitar(socket, 'responder', { rondaId: pregunta.rondaId, opcion }, 'respuesta-recibida');
}

async function desconectar(sala, indice) {
  const lista = evento(sala.docente, 'lista-jugadores', jugadores => !jugadores[indice].conectado);
  sala.jugadores[indice].socket.disconnect();
  return lista;
}

async function recuperar(sesion, respuesta = 'pregunta') {
  const socket = await cliente();
  const estado = await solicitar(socket, 'recuperar-sesion', sesion, respuesta);
  return { socket, estado };
}

function comprobarPuntos(puntos, aciertos = 1) {
  assert.ok(Number.isInteger(puntos) && puntos >= 750 * aciertos && puntos <= 1000 * aciertos,
    `Se esperaban entre ${750 * aciertos} y ${1000 * aciertos} puntos, se recibieron ${puntos}`);
}

test('1. Desconectar antes de responder permite cerrar al responder los conectados', async t => {
  const sala = await partida(t);
  const pregunta = await iniciar(sala);
  const lista = await desconectar(sala, 1);
  assert.equal(lista.length, 2);
  const cierre = evento(sala.docente, 'ronda-cerrada');
  await responder(sala.jugadores[0].socket, pregunta);
  const resultado = await cierre;
  comprobarPuntos(resultado.resultados[0].puntos);
  assert.equal(resultado.resultados[0].nombre, 'Jugador 1');
  assert.deepEqual(resultado.resultados[1], { nombre: 'Jugador 2', puntos: 0 });
});

test('2. Desconectar después de responder conserva la respuesta y el puntaje', async t => {
  const sala = await partida(t);
  const pregunta = await iniciar(sala);
  await responder(sala.jugadores[0].socket, pregunta);
  await desconectar(sala, 0);
  const cierre = evento(sala.docente, 'ronda-cerrada');
  await responder(sala.jugadores[1].socket, pregunta);
  for (const jugador of (await cierre).resultados) comprobarPuntos(jugador.puntos);
  const guardado = guardados.get(pregunta.rondaId);
  assert.ok(guardado.resultados.every(jugador => jugador.opcion === 0));
});

test('3. Un socket nuevo recupera pregunta, nombre y tiempo restante sin duplicar jugadores', async t => {
  const sala = await partida(t);
  const pregunta = await iniciar(sala);
  await desconectar(sala, 0);
  await esperar(120);
  const lista = evento(sala.docente, 'lista-jugadores', jugadores => jugadores[0].conectado);
  const { socket, estado } = await recuperar(sala.jugadores[0].sesion);
  assert.equal(estado.rondaId, pregunta.rondaId);
  assert.equal(estado.opcion, null);
  assert.ok(estado.restantesMs < pregunta.restantesMs - 80 && estado.restantesMs > 0);
  assert.equal((await lista).length, 2);
  const identidad = await solicitar(socket, 'recuperar-sesion', sala.jugadores[0].sesion, 'sesion-recuperada');
  assert.equal(identidad.nombre, 'Jugador 1');
  assert.equal(identidad.puntos, 0);
  await responder(socket, estado);
});

test('4. Reconectar tras el cierre recupera clasificación, selección y puntos', async t => {
  const sala = await partida(t);
  const pregunta = await iniciar(sala);
  await responder(sala.jugadores[0].socket, pregunta);
  await desconectar(sala, 0);
  const cierre = evento(sala.docente, 'ronda-cerrada');
  await responder(sala.jugadores[1].socket, pregunta, 1);
  const resultado = await cierre;
  const socket = await cliente();
  const seleccion = evento(socket, 'pregunta');
  const personal = evento(socket, 'resultado-personal');
  const identidad = evento(socket, 'sesion-recuperada');
  assert.deepEqual(await solicitar(socket, 'recuperar-sesion', sala.jugadores[0].sesion, 'ronda-cerrada'), resultado);
  assert.equal((await seleccion).opcion, 0);
  const puntos = resultado.resultados[0].puntos;
  comprobarPuntos(puntos);
  assert.equal((await identidad).puntos, puntos);
  assert.deepEqual(await personal, { respondio: true, correcta: true, puntosPregunta: puntos });
});

test('5. Reconectar no permite responder dos veces ni cambiar la opción registrada', async t => {
  const sala = await partida(t);
  const pregunta = await iniciar(sala);
  await responder(sala.jugadores[0].socket, pregunta);
  await desconectar(sala, 0);
  const { socket, estado } = await recuperar(sala.jugadores[0].sesion);
  assert.equal(estado.opcion, 0);
  assert.match(await solicitar(socket, 'responder', { rondaId: pregunta.rondaId, opcion: 1 }, 'aviso'), /ya fue registrada/);
  const cierre = evento(sala.docente, 'ronda-cerrada');
  await responder(sala.jugadores[1].socket, pregunta, 1);
  comprobarPuntos((await cierre).resultados[0].puntos);
});

test('6. Si todos se desconectan, el temporizador original cierra la pregunta', async t => {
  const sala = await partida(t, 3);
  const inicio = Date.now();
  const pregunta = await iniciar(sala);
  const cierre = evento(sala.docente, 'ronda-cerrada');
  for (const jugador of sala.jugadores) jugador.socket.disconnect();
  const resultado = await cierre;
  assert.ok(Date.now() - inicio >= 4800);
  assert.equal(resultado.resultados.length, 3);
  assert.ok(resultado.resultados.every(jugador => jugador.puntos === 0));
  assert.ok(guardados.has(pregunta.rondaId));
});

test('7. Recargar docente transfiere control, conserva la pregunta y revoca el socket anterior', async t => {
  const sala = await partida(t);
  const pregunta = await iniciar(sala);
  const reemplazada = evento(sala.docente, 'sesion-reemplazada');
  const { socket, estado } = await recuperar(sala.sesionDocente);
  await reemplazada;
  assert.equal(estado.rondaId, pregunta.rondaId);
  sala.docente.emit('cerrar-sala');
  sala.docente.emit('cerrar-ronda');
  await responder(sala.jugadores[0].socket, pregunta);
  assert.equal(guardados.has(pregunta.rondaId), false);
  await solicitar(socket, 'cerrar-ronda', undefined, 'ronda-cerrada');
});

test('8. El temporizador sigue sin docente y la reconexión cancela su vencimiento', async t => {
  const sala = await partida(t);
  await iniciar(sala);
  await esperar(4050);
  sala.docente.disconnect();
  const resultado = await evento(sala.jugadores[0].socket, 'ronda-cerrada');
  const { socket, estado } = await recuperar(sala.sesionDocente, 'ronda-cerrada');
  assert.deepEqual(estado, resultado);
  await esperar(1600);
  assert.equal((await solicitar(socket, 'iniciar-ronda', undefined, 'pregunta')).numero, 2);
});

test('9. Vencer la tolerancia guarda la pregunta, cierra la sala e invalida ambos tokens', async t => {
  const sala = await partida(t);
  const pregunta = await iniciar(sala);
  await responder(sala.jugadores[0].socket, pregunta);
  const cierre = evento(sala.jugadores[0].socket, 'sala-cerrada');
  sala.docente.disconnect();
  assert.match(await cierre, /no regresó/);
  comprobarPuntos(guardados.get(pregunta.rondaId).resultados[0].puntos);
  await recuperar(sala.sesionDocente, 'sesion-invalida');
  await recuperar(sala.jugadores[0].sesion, 'sesion-invalida');
  assert.match(await solicitar(sala.jugadores[1].socket, 'unirse', { codigo: sala.codigo, nombre: 'Nuevo' }, 'aviso'), /No hay una sala/);
});

test('10. Cierre voluntario guarda una vez y permite crear otra sala', async t => {
  const sala = await partida(t);
  const pregunta = await iniciar(sala);
  await responder(sala.jugadores[0].socket, pregunta);
  await solicitar(sala.docente, 'cerrar-sala', undefined, 'sala-cerrada');
  comprobarPuntos(guardados.get(pregunta.rondaId).resultados[0].puntos);
  await recuperar(sala.sesionDocente, 'sesion-invalida');
  await solicitar(sala.docente, 'crear-sala', { clave: process.env.CLAVE_DOCENTE, cuestionarioId }, 'sala-creada');
  await solicitar(sala.docente, 'cerrar-sala', undefined, 'sala-cerrada');
});

test('11–12. Diez preguntas con reconexiones acumulan puntos y entregan diez guardados', async t => {
  const sala = await partida(t);
  let resultado;
  const acumulados = [0, 0];
  for (let numero = 1; numero <= 10; numero++) {
    const pregunta = await iniciar(sala);
    assert.equal(pregunta.numero, numero);
    if (numero === 4 || numero === 8) {
      await desconectar(sala, 0);
      sala.jugadores[0].socket = (await recuperar(sala.jugadores[0].sesion)).socket;
    }
    const cierre = evento(sala.docente, 'ronda-cerrada');
    const personales = sala.jugadores.map(jugador => evento(jugador.socket, 'resultado-personal'));
    await responder(sala.jugadores[0].socket, pregunta);
    await responder(sala.jugadores[1].socket, pregunta, numero % 2);
    resultado = await cierre;
    for (const [indice, personal] of (await Promise.all(personales)).entries()) {
      comprobarPuntos(personal.puntosPregunta, indice === 0 || numero % 2 === 0 ? 1 : 0);
      acumulados[indice] += personal.puntosPregunta;
      assert.equal(resultado.resultados.find(j => j.nombre === `Jugador ${indice + 1}`).puntos, acumulados[indice]);
    }
  }
  assert.equal(resultado.terminada, true);
  comprobarPuntos(acumulados[0], 10);
  comprobarPuntos(acumulados[1], 5);
  const registros = [...guardados.values()].filter(registro => registro.codigo === sala.codigo);
  assert.equal(registros.length, 10);
  assert.equal(new Set(registros.map(r => r.resumen.partidaId)).size, 1);
  assert.deepEqual(registros.map(r => r.resumen.numero), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.ok(registros.every(r => r.resumen.total === 10 && r.finalizada instanceof Date));
  const { estado } = await recuperar(sala.sesionDocente, 'ronda-cerrada');
  assert.deepEqual(estado, resultado);
  assert.ok(!JSON.stringify(registros).includes('token'));
});

test('Seguridad: seudónimo, código y token de jugador no otorgan control docente', async t => {
  const sala = await partida(t);
  assert.match(sala.sesionDocente.token, /^[a-f0-9]{64}$/);
  const intruso = await cliente();
  assert.match(await solicitar(intruso, 'unirse', { codigo: sala.codigo, nombre: ' jugador 1 ' }, 'aviso'), /ya está en uso/);
  await solicitar(intruso, 'recuperar-sesion', { ...sala.jugadores[0].sesion, rol: 'docente' }, 'sesion-invalida');
  await solicitar(intruso, 'recuperar-sesion', { ...sala.sesionDocente, token: 'a'.repeat(64) }, 'sesion-invalida');
  await solicitar(intruso, 'recuperar-sesion', { codigo: sala.codigo, nombre: 'Jugador 1' }, 'sesion-invalida');
  intruso.emit('cerrar-sala');
  sala.jugadores[0].socket.emit('iniciar-ronda');
  const pregunta = await iniciar(sala);
  assert.equal(pregunta.numero, 1);
  assert.equal(pregunta.correcta, undefined);
  sala.jugadores[0].socket.emit('cerrar-ronda');
  sala.jugadores[0].socket.emit('cerrar-sala');
  await responder(sala.jugadores[0].socket, pregunta);
});

test('La última desconexión pendiente provoca cierre cuando los conectados ya respondieron', async t => {
  const sala = await partida(t, 3);
  const pregunta = await iniciar(sala);
  await responder(sala.jugadores[0].socket, pregunta);
  const cierre = evento(sala.docente, 'ronda-cerrada');
  sala.jugadores[1].socket.disconnect();
  sala.jugadores[2].socket.disconnect();
  comprobarPuntos((await cierre).resultados[0].puntos);
});

test('Reemplazar un socket de estudiante evita dos conexiones actuando como el mismo jugador', async t => {
  const sala = await partida(t);
  const pregunta = await iniciar(sala);
  const reemplazada = evento(sala.jugadores[0].socket, 'sesion-reemplazada');
  const { socket } = await recuperar(sala.jugadores[0].sesion);
  await reemplazada;
  sala.jugadores[0].socket.emit('responder', { rondaId: pregunta.rondaId, opcion: 1 });
  await responder(socket, pregunta);
  const estado = await solicitar(socket, 'recuperar-sesion', sala.jugadores[0].sesion, 'pregunta');
  assert.equal(estado.opcion, 0);
});

test('Recuperación de docente y estudiante en el vestíbulo', async t => {
  const sala = await partida(t);
  await desconectar(sala, 0);
  const { estado } = await recuperar(sala.jugadores[0].sesion, 'sesion-recuperada');
  assert.equal(estado.nombre, 'Jugador 1');
  sala.docente.disconnect();
  const { socket } = await recuperar(sala.sesionDocente, 'sesion-recuperada');
  assert.equal((await solicitar(socket, 'iniciar-ronda', undefined, 'pregunta')).numero, 1);
});

test('Un fallo de guardado conserva la sala para reintentar sin duplicar puntos', async t => {
  const sala = await partida(t);
  const pregunta = await iniciar(sala);
  await responder(sala.jugadores[0].socket, pregunta);
  fallos = 1;
  await solicitar(sala.docente, 'cerrar-ronda', undefined, 'aviso');
  const { socket, estado } = await recuperar(sala.sesionDocente);
  assert.equal(estado.cerrada, true);
  assert.equal(guardados.has(pregunta.rondaId), false);
  const puntos = (await solicitar(socket, 'cerrar-ronda', undefined, 'ronda-cerrada')).resultados[0].puntos;
  comprobarPuntos(puntos);
  await solicitar(socket, 'cerrar-sala', undefined, 'sala-cerrada');
  assert.equal(guardados.get(pregunta.rondaId).resultados[0].puntos, puntos);
});

test('Recuperación durante un guardado pendiente recibe después la clasificación', async t => {
  const sala = await partida(t);
  const pregunta = await iniciar(sala);
  await responder(sala.jugadores[0].socket, pregunta);
  let terminarGuardado;
  esperaGuardado = new Promise(resolve => { terminarGuardado = resolve; });
  t.after(() => terminarGuardado());
  sala.docente.emit('cerrar-ronda');
  const { socket, estado } = await recuperar(sala.jugadores[0].sesion);
  assert.equal(estado.cerrada, true);
  const cierre = evento(socket, 'ronda-cerrada');
  terminarGuardado();
  comprobarPuntos((await cierre).resultados[0].puntos);
});

test('Si vence la tolerancia con fallo de guardado, libera la sala y conserva rondas ya guardadas', async t => {
  const sala = await partida(t);
  const primera = await iniciar(sala);
  await solicitar(sala.docente, 'cerrar-ronda', undefined, 'ronda-cerrada');
  const segunda = await iniciar(sala);
  fallos = 1;
  const cierre = evento(sala.jugadores[0].socket, 'sala-cerrada');
  sala.docente.disconnect();
  assert.match(await cierre, /No se pudo guardar/);
  assert.ok(guardados.has(primera.rondaId));
  assert.equal(guardados.has(segunda.rondaId), false);
  await recuperar(sala.sesionDocente, 'sesion-invalida');
});

test('Recargar durante Cerrar sala permite reintentar si falla el guardado pendiente', async t => {
  const sala = await partida(t);
  const pregunta = await iniciar(sala);
  await responder(sala.jugadores[0].socket, pregunta);
  let terminarGuardado;
  esperaGuardado = new Promise(resolve => { terminarGuardado = resolve; });
  fallos = 1;
  sala.docente.emit('cerrar-sala');
  let recuperada;
  try {
    recuperada = await recuperar(sala.sesionDocente);
    assert.equal(recuperada.estado.cerrada, true);
  } finally {
    terminarGuardado();
  }
  await evento(recuperada.socket, 'aviso', mensaje => mensaje.includes('Cerrar sala'));
  assert.equal(guardados.has(pregunta.rondaId), false);
  await solicitar(recuperada.socket, 'cerrar-sala', undefined, 'sala-cerrada');
  comprobarPuntos(guardados.get(pregunta.rondaId).resultados[0].puntos);
});

test('Un estudiante conserva puntos y puede volver a una pregunta posterior', async t => {
  const sala = await partida(t);
  const primera = await iniciar(sala);
  await responder(sala.jugadores[0].socket, primera);
  await desconectar(sala, 0);
  await solicitar(sala.docente, 'cerrar-ronda', undefined, 'ronda-cerrada');
  const segunda = await iniciar(sala);
  await responder(sala.jugadores[1].socket, segunda);
  // Recuperar el docente espera una clasificación que ya pudo llegar.
  const tercero = await recuperar(sala.sesionDocente, 'ronda-cerrada');
  sala.docente = tercero.socket;
  const tercera = await iniciar(sala);
  const { socket, estado } = await recuperar(sala.jugadores[0].sesion);
  assert.equal(estado.numero, 3);
  assert.equal(estado.opcion, null);
  await responder(socket, tercera);
  const resultado = await solicitar(sala.docente, 'cerrar-ronda', undefined, 'ronda-cerrada');
  const puntosPrimera = guardados.get(primera.rondaId).resultados.find(j => j.nombre === 'Jugador 1').puntosPregunta;
  const puntosTercera = guardados.get(tercera.rondaId).resultados.find(j => j.nombre === 'Jugador 1').puntosPregunta;
  comprobarPuntos(puntosPrimera);
  comprobarPuntos(puntosTercera);
  assert.equal(resultado.resultados.find(j => j.nombre === 'Jugador 1').puntos, puntosPrimera + puntosTercera);
});

test('La rapidez otorga de 1000 a 750 puntos y el cliente no decide el puntaje', async t => {
  const sala = await partida(t, 5);
  let ahora = Date.now();
  t.mock.method(Date, 'now', () => ahora);
  const inicio = ahora;
  const pregunta = await iniciar(sala);
  const cierre = evento(sala.docente, 'ronda-cerrada');
  const personales = sala.jugadores.map(jugador => evento(jugador.socket, 'resultado-personal'));
  for (const [indice, transcurrido] of [0, 1250, 2500, 3750, 4999].entries()) {
    ahora = inicio + transcurrido;
    const recibida = await solicitar(sala.jugadores[indice].socket, 'responder', {
      rondaId: pregunta.rondaId, opcion: 0, puntos: 999999, puntosPregunta: 999999, restantesMs: 5000
    }, 'respuesta-recibida');
    // La confirmación de recepción no permite deducir si la respuesta fue correcta.
    assert.deepEqual(recibida, { opcion: 0 });
  }
  const esperados = [1000, 938, 875, 813, 750];
  assert.deepEqual((await cierre).resultados.map(j => j.puntos), esperados);
  assert.deepEqual((await Promise.all(personales)).map(j => j.puntosPregunta), esperados);
  assert.deepEqual(guardados.get(pregunta.rondaId).resultados.map(j => j.puntosPregunta), esperados);

  // La siguiente pregunta dura diez segundos: a mitad del plazo corresponden 875.
  const segunda = await iniciar(sala);
  assert.equal(segunda.segundos, 10);
  ahora += 5000;
  await responder(sala.jugadores[0].socket, segunda);
  await responder(sala.jugadores[1].socket, segunda, 1);
  const personalesSegunda = sala.jugadores.map(j => evento(j.socket, 'resultado-personal'));
  const resultado = await solicitar(sala.docente, 'cerrar-ronda', undefined, 'ronda-cerrada');
  assert.deepEqual((await Promise.all(personalesSegunda)).map(j => j.puntosPregunta), [875, 0, 0, 0, 0]);
  assert.equal(resultado.resultados.find(j => j.nombre === 'Jugador 1').puntos, 1875);
  assert.equal(resultado.resultados.find(j => j.nombre === 'Jugador 2').puntos, 938);
});

test('Reconectar y reintentar un guardado conserva exactamente los puntos ganados al responder', async t => {
  const sala = await partida(t);
  let ahora = Date.now();
  t.mock.method(Date, 'now', () => ahora);
  const pregunta = await iniciar(sala);
  ahora += 1000;
  await responder(sala.jugadores[0].socket, pregunta);
  ahora += 2000;
  await desconectar(sala, 0);
  const { socket, estado } = await recuperar(sala.jugadores[0].sesion);
  assert.equal(estado.puntosPregunta, undefined);
  assert.equal(estado.correcta, undefined);
  assert.match(await solicitar(socket, 'responder', { rondaId: pregunta.rondaId, opcion: 0 }, 'aviso'), /ya fue registrada/);
  fallos = 1;
  await solicitar(sala.docente, 'cerrar-ronda', undefined, 'aviso');
  ahora += 1000;
  const personal = evento(socket, 'resultado-personal');
  const resultado = await solicitar(sala.docente, 'cerrar-ronda', undefined, 'ronda-cerrada');
  assert.equal(resultado.resultados[0].puntos, 950);
  assert.equal((await personal).puntosPregunta, 950);
  await solicitar(sala.docente, 'cerrar-sala', undefined, 'sala-cerrada');
  assert.equal(guardados.get(pregunta.rondaId).resultados[0].puntos, 950);
});

test('Las respuestas al vencer el plazo o después se rechazan y valen cero', async t => {
  const sala = await partida(t);
  let ahora = Date.now();
  t.mock.method(Date, 'now', () => ahora);
  const pregunta = await iniciar(sala);
  ahora += 5000;
  assert.match(await solicitar(sala.jugadores[0].socket, 'responder', {
    rondaId: pregunta.rondaId, opcion: 0
  }, 'aviso'), /terminó/);
  ahora += 1000;
  assert.match(await solicitar(sala.jugadores[1].socket, 'responder', {
    rondaId: pregunta.rondaId, opcion: 0
  }, 'aviso'), /terminó/);
  const personal = evento(sala.jugadores[0].socket, 'resultado-personal');
  const resultado = await solicitar(sala.docente, 'cerrar-ronda', undefined, 'ronda-cerrada');
  assert.deepEqual(resultado.resultados.map(j => j.puntos), [0, 0]);
  assert.deepEqual(await personal, { respondio: false, correcta: false, puntosPregunta: 0 });
});

test('Las rutas HTTP sirven la interfaz y los scripts actualizados', async () => {
  for (const ruta of ['/docente', '/jugador', '/conexion.js', '/cuestionario.js']) {
    const respuesta = await fetch(url + ruta);
    assert.equal(respuesta.status, 200);
    const contenido = await respuesta.text();
    assert.ok(contenido.length > 0);
    if (ruta === '/docente') assert.ok(contenido.includes('id="participantes"'));
  }
});
