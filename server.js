const { createServer } = require('node:http');
const { randomBytes, randomInt, randomUUID } = require('node:crypto');
const { comprobarBase, guardarPartida, historial, guardarCuestionario, listarCuestionarios, obtenerCuestionario } = require('./almacenamiento');
const path = require('node:path');
const express = require('express');
const { Server } = require('socket.io');

const host = process.env.APP_HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3001);
const app = express();
const server = createServer(app);
const io = new Server(server);
const salas = new Map();
// Las sesiones viven solamente mientras este proceso de Node siga funcionando.
const toleranciaDocente = Number(process.env.TOLERANCIA_DOCENTE_SEGUNDOS || 120);
if (!Number.isFinite(toleranciaDocente) || toleranciaDocente <= 0 || toleranciaDocente > 86400) {
  throw new Error('TOLERANCIA_DOCENTE_SEGUNDOS debe ser mayor que 0 y no superar 86400.');
}

function listaJugadores(sala) {
  if (!sala.docente) return;
  io.to(sala.docente).emit('lista-jugadores', [...sala.jugadores.values()].map(jugador => ({
    nombre: jugador.nombre, conectado: jugador.conectado, puntos: jugador.puntos
  })));
}

function datosPregunta(ronda, jugador) {
  return {
    pregunta: ronda.pregunta.enunciado, opciones: ronda.pregunta.opciones,
    segundos: ronda.pregunta.segundos, restantesMs: Math.max(0, ronda.limite - Date.now()),
    numero: ronda.numero, total: ronda.total, rondaId: ronda.id,
    cerrada: ronda.cerrada, opcion: jugador?.opcion ?? null
  };
}

function resultadoPersonal(ronda, jugador) {
  return {
    respondio: jugador.opcion !== null, correcta: jugador.opcion === ronda.pregunta.correcta,
    puntosPregunta: jugador.puntosPregunta
  };
}

function cerrarSiRespondieron(codigo, sala) {
  const ronda = sala.ronda;
  if (!ronda || ronda.cerrada) return;
  const conectados = [...ronda.participantes.values()].filter(jugador => jugador.conectado);
  // Sin jugadores conectados se respeta el temporizador original.
  if (conectados.length && conectados.every(jugador => jugador.opcion !== null)) cerrarRonda(codigo, ronda);
}

function reemplazarConexion(id, codigo, nuevoSocket) {
  if (!id || id === nuevoSocket.id) return;
  const anterior = io.sockets.sockets.get(id);
  if (!anterior) return;
  delete anterior.data.codigo;
  delete anterior.data.jugadorId;
  anterior.leave(codigo);
  anterior.emit('sesion-reemplazada');
}

function validarCuestionario(datos) {
  if (typeof datos?.titulo !== 'string' || !datos.titulo.trim() || datos.titulo.length > 120) {
    throw new Error('Escribe un título de hasta 120 caracteres.');
  }
  if (!Array.isArray(datos.preguntas) || datos.preguntas.length < 10 || datos.preguntas.length > 100) {
    throw new Error('El cuestionario debe tener entre 10 y 100 preguntas.');
  }
  const preguntas = datos.preguntas.map((p, indice) => {
    if (typeof p?.enunciado !== 'string' || !p.enunciado.trim() || p.enunciado.length > 500 ||
        !Array.isArray(p.opciones) || p.opciones.length !== 4 ||
        p.opciones.some(o => typeof o !== 'string' || !o.trim() || o.length > 200) ||
        !Number.isInteger(p.correcta) || p.correcta < 0 || p.correcta > 3 ||
        !Number.isInteger(p.segundos) || p.segundos < 5 || p.segundos > 300) {
      throw new Error(`Revisa la pregunta ${indice + 1}: cuatro opciones, respuesta correcta y tiempo de 5 a 300 segundos.`);
    }
    return { enunciado: p.enunciado.trim(), opciones: p.opciones.map(o => o.trim()), correcta: p.correcta, segundos: p.segundos };
  });
  return { id: randomUUID(), titulo: datos.titulo.trim(), preguntas };
}

function cerrarRonda(codigo, ronda) {
  if (ronda.guardando) return ronda.guardado;
  if (ronda.publicada) return Promise.resolve(true);
  clearTimeout(ronda.temporizador);
  ronda.cerrada = true;
  ronda.finalizada ??= new Date();
  ronda.guardando = true;
  const resultados = [...ronda.participantes.values()].map(({ nombre, opcion, puntos, puntosPregunta }) => ({
    nombre, opcion, puntosPregunta,
    puntos: puntos + puntosPregunta
  })).sort((a, b) => b.puntos - a.puntos);
  ronda.guardado = (async () => {
    try {
      await guardarPartida(ronda.id, codigo, ronda.pregunta, ronda.finalizada, resultados, {
        partidaId: ronda.partidaId, titulo: ronda.titulo, numero: ronda.numero, total: ronda.total
      });
      ronda.publicada = true;
      for (const jugador of ronda.participantes.values()) {
        jugador.puntos += jugador.puntosPregunta;
      }
      ronda.resultado = {
        correcta: ronda.pregunta.opciones[ronda.pregunta.correcta],
        indiceCorrecta: ronda.pregunta.correcta,
        numero: ronda.numero, total: ronda.total, terminada: ronda.numero === ronda.total,
        resultados: resultados.map(({ nombre, puntos }) => ({ nombre, puntos }))
      };
      if (salas.get(codigo)?.ronda === ronda) {
        io.to(codigo).emit('ronda-cerrada', ronda.resultado);
        for (const jugador of ronda.participantes.values()) {
          if (jugador.socketId) io.to(jugador.socketId).emit('resultado-personal', resultadoPersonal(ronda, jugador));
        }
        listaJugadores(salas.get(codigo));
      }
      return true;
    } catch (error) {
      console.error('Guardado de partida:', error.message);
      if (salas.get(codigo)?.ronda === ronda && salas.get(codigo).docente) {
        io.to(salas.get(codigo).docente).emit('aviso', 'Falló el guardado. Pulsa Cerrar pregunta para reintentar.');
      }
      return false;
    } finally {
      ronda.guardando = false;
    }
  })();
  return ronda.guardado;
}

function liberarSala(codigo, motivo = 'El docente cerró la sala.') {
  const sala = salas.get(codigo);
  if (!sala) return;
  salas.delete(codigo);
  clearTimeout(sala.temporizadorDocente);
  if (sala.ronda) clearTimeout(sala.ronda.temporizador);
  io.to(codigo).emit('sala-cerrada', motivo);
  for (const id of [sala.docente, ...[...sala.jugadores.values()].map(jugador => jugador.socketId)]) {
    const participante = io.sockets.sockets.get(id);
    if (participante) {
      delete participante.data.codigo;
      delete participante.data.jugadorId;
      participante.leave(codigo);
    }
  }
}

async function vencerTolerancia(codigo, sala) {
  if (salas.get(codigo) !== sala || sala.docente) return;
  sala.expirada = true;
  sala.cerrando = true;
  const guardada = !sala.ronda || await cerrarRonda(codigo, sala.ronda);
  // Un fallo de PostgreSQL no retiene indefinidamente una sala abandonada.
  // Las rondas que ya fueron guardadas permanecen en el historial.
  if (salas.get(codigo) === sala) liberarSala(codigo, guardada
    ? 'La sala se cerró porque el docente no regresó a tiempo.'
    : 'La sala se cerró por ausencia del docente. No se pudo guardar la última pregunta.');
}
const claveTemporal = !process.env.CLAVE_DOCENTE;
const claveDocente = process.env.CLAVE_DOCENTE || randomBytes(9).toString('base64url');

app.use(express.static(path.join(__dirname, 'public')));
app.get(['/docente', '/jugador'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

io.on('connection', (socket) => {
  console.log(`Cliente conectado: ${socket.id}`);
  socket.on('listar-cuestionarios', async (clave) => {
    if (clave !== claveDocente) return socket.emit('aviso', 'La clave docente es incorrecta.');
    socket.data.docente = true;
    try {
      socket.emit('cuestionarios', await listarCuestionarios());
    } catch (error) {
      console.error('Listado de cuestionarios:', error.message);
      socket.emit('aviso', 'No se pudieron cargar los cuestionarios.');
    }
  });
  socket.on('guardar-cuestionario', async (datos) => {
    if (!socket.data.docente) return socket.emit('aviso', 'Carga tus cuestionarios con la clave docente primero.');
    if (socket.data.guardandoCuestionario) return;
    socket.data.guardandoCuestionario = true;
    try {
      const cuestionario = validarCuestionario(datos);
      await guardarCuestionario(cuestionario);
      socket.emit('cuestionario-guardado', { id: cuestionario.id, titulo: cuestionario.titulo });
      socket.emit('cuestionarios', await listarCuestionarios());
    } catch (error) {
      console.error('Guardado de cuestionario:', error.message);
      socket.emit('aviso', 'No se pudo guardar. ' + (error.code ? 'Revisa PostgreSQL.' : error.message));
    } finally {
      socket.data.guardandoCuestionario = false;
    }
  });
  socket.on('consultar-historial', async (datos) => {
    if (datos?.clave !== claveDocente) return socket.emit('aviso', 'La clave docente es incorrecta.');
    if (typeof datos.codigo !== 'string' || !/^\d{6}$/.test(datos.codigo)) return socket.emit('aviso', 'Escribe un código de seis dígitos.');
    try {
      socket.emit('historial', await historial(datos.codigo));
    } catch (error) {
      console.error('Consulta de historial:', error.message);
      socket.emit('aviso', 'Historial no disponible. Revisa la conexión con PostgreSQL.');
    }
  });

  socket.on('crear-sala', async (datos) => {
    if (socket.data.codigo || socket.data.creandoSala) return;
    const clave = datos?.clave;
    if (clave !== claveDocente) {
      return socket.emit('aviso', 'La clave docente es incorrecta.');
    }
    socket.data.creandoSala = true;
    try {
      if (typeof datos?.cuestionarioId !== 'string' || !/^[a-f0-9-]{36}$/i.test(datos.cuestionarioId)) {
        return socket.emit('aviso', 'Selecciona un cuestionario guardado.');
      }
      const cuestionario = await obtenerCuestionario(datos.cuestionarioId);
      if (!cuestionario) return socket.emit('aviso', 'No se encontró el cuestionario.');
      validarCuestionario(cuestionario);
      if (!socket.connected || socket.data.codigo) return;
      let codigo;
      do {
        codigo = String(randomInt(100000, 1000000));
      } while (salas.has(codigo));
      const token = randomBytes(32).toString('hex');
      salas.set(codigo, { docente: socket.id, tokenDocente: token, jugadores: new Map(), cuestionario, indice: -1, partidaId: randomUUID() });
      socket.data.codigo = codigo;
      socket.join(codigo);
      socket.emit('sesion', { rol: 'docente', codigo, token });
      socket.emit('sala-creada', codigo);
    } catch (error) {
      console.error('Creación de sala:', error.message);
      socket.emit('aviso', 'No se pudo cargar el cuestionario.');
    } finally {
      socket.data.creandoSala = false;
    }
  });

  socket.on('unirse', (datos) => {
    if (socket.data.codigo) return;
    const sala = salas.get(datos?.codigo);
    const nombre = typeof datos?.nombre === 'string' ? datos.nombre.trim() : '';
    if (!sala) return socket.emit('aviso', 'No hay una sala abierta con ese código.');
    if (sala.cerrando) return socket.emit('aviso', 'La sala se está cerrando.');
    if (sala.ronda) return socket.emit('aviso', 'La ronda ya comenzó.');
    if (!nombre || nombre.length > 32) {
      return socket.emit('aviso', 'Escribe un seudónimo de 1 a 32 caracteres.');
    }
    if ([...sala.jugadores.values()].some(jugador => jugador.nombre.toLocaleLowerCase('es') === nombre.toLocaleLowerCase('es'))) {
      return socket.emit('aviso', 'Ese seudónimo ya está en uso. Para recuperar tu lugar utiliza la pestaña original.');
    }
    const id = randomUUID();
    const token = randomBytes(32).toString('hex');
    socket.data.codigo = datos.codigo;
    socket.data.jugadorId = id;
    socket.join(datos.codigo);
    sala.jugadores.set(id, { nombre, token, socketId: socket.id, conectado: true, opcion: null, puntos: 0, puntosPregunta: 0 });
    socket.emit('sesion', { rol: 'jugador', codigo: datos.codigo, token });
    socket.emit('ingreso-confirmado', datos.codigo);
    listaJugadores(sala);
  });

  socket.on('recuperar-sesion', (datos) => {
    const sala = salas.get(datos?.codigo);
    const rechazar = () => socket.emit('sesion-invalida', 'La sesión ya no está disponible. La sala pudo cerrar o el servidor reiniciarse.');
    if (!sala || sala.expirada || typeof datos.token !== 'string' || !/^[a-f0-9]{64}$/.test(datos.token)) return rechazar();
    if (socket.data.codigo && socket.data.codigo !== datos.codigo) return rechazar();
    let jugador;
    if (datos.rol === 'docente' && datos.token === sala.tokenDocente) {
      if (!sala.docente && Date.now() >= sala.limiteDocente) return rechazar();
      if (socket.data.jugadorId) return rechazar();
      reemplazarConexion(sala.docente, datos.codigo, socket);
      clearTimeout(sala.temporizadorDocente);
      sala.docente = socket.id;
      sala.limiteDocente = null;
    } else if (datos.rol === 'jugador') {
      const entrada = [...sala.jugadores.entries()].find(([, participante]) => participante.token === datos.token);
      if (!entrada || sala.docente === socket.id || (socket.data.jugadorId && socket.data.jugadorId !== entrada[0])) return rechazar();
      jugador = entrada[1];
      reemplazarConexion(jugador.socketId, datos.codigo, socket);
      jugador.socketId = socket.id;
      jugador.conectado = true;
      socket.data.jugadorId = entrada[0];
    } else return rechazar();
    socket.data.codigo = datos.codigo;
    socket.join(datos.codigo);
    socket.emit('sesion-recuperada', { codigo: datos.codigo, nombre: jugador?.nombre, puntos: jugador?.puntos });
    listaJugadores(sala);
    if (sala.ronda) {
      socket.emit('pregunta', datosPregunta(sala.ronda, jugador));
      if (sala.ronda.publicada) {
        socket.emit('ronda-cerrada', sala.ronda.resultado);
        if (jugador) socket.emit('resultado-personal', resultadoPersonal(sala.ronda, jugador));
      } else if (sala.ronda.cerrada) {
        socket.emit('aviso', datos.rol === 'docente'
          ? 'Pregunta cerrada. Si el guardado no termina, pulsa Cerrar pregunta para reintentar.'
          : 'Pregunta cerrada. Esperando la clasificación.');
      }
    }
  });

  socket.on('iniciar-ronda', () => {
    const codigo = socket.data.codigo;
    const sala = salas.get(codigo);
    if (!sala || sala.docente !== socket.id || sala.cerrando) return;
    if (sala.ronda && !sala.ronda.publicada) return;
    if (sala.indice + 1 >= sala.cuestionario.preguntas.length) return;
    if (!sala.jugadores.size) return socket.emit('aviso', 'Espera a que entre un jugador.');
    const participantes = sala.jugadores;
    for (const jugador of participantes.values()) {
      jugador.opcion = null;
      jugador.puntosPregunta = 0;
    }
    const preguntaActual = sala.cuestionario.preguntas[++sala.indice];
    const milisegundos = preguntaActual.segundos * 1000;
    const ronda = {
      id: randomUUID(), participantes, limite: Date.now() + milisegundos, cerrada: false,
      pregunta: preguntaActual, numero: sala.indice + 1, total: sala.cuestionario.preguntas.length,
      partidaId: sala.partidaId, titulo: sala.cuestionario.titulo
    };
    sala.ronda = ronda;
    ronda.temporizador = setTimeout(() => cerrarRonda(codigo, ronda), milisegundos);
    io.to(codigo).emit('pregunta', datosPregunta(ronda));
  });

  socket.on('responder', (datos) => {
    const recibida = Date.now();
    const sala = salas.get(socket.data.codigo);
    const ronda = sala?.ronda;
    const jugador = ronda?.participantes.get(socket.data.jugadorId);
    if (!jugador || jugador.socketId !== socket.id || !jugador.conectado) return;
    const opcion = datos?.opcion;
    if (datos?.rondaId !== ronda.id) {
      return socket.emit('aviso', 'Esa respuesta pertenece a otra pregunta.');
    }
    if (ronda.cerrada || recibida >= ronda.limite) return socket.emit('aviso', 'La ronda terminó.');
    if (jugador.opcion !== null) return socket.emit('aviso', 'Tu respuesta ya fue registrada.');
    if (!Number.isInteger(opcion) || opcion < 0 || opcion >= ronda.pregunta.opciones.length) return;
    jugador.opcion = opcion;
    const duracion = ronda.pregunta.segundos * 1000;
    const proporcionRestante = Math.min(1, (ronda.limite - recibida) / duracion);
    // El puntaje se fija al recibir la respuesta, sin revelar el acierto hasta el cierre.
    jugador.puntosPregunta = opcion === ronda.pregunta.correcta
      ? Math.round(750 + 250 * proporcionRestante) : 0;
    socket.emit('respuesta-recibida', { opcion });
    cerrarSiRespondieron(socket.data.codigo, sala);
  });

  socket.on('cerrar-ronda', () => {
    const sala = salas.get(socket.data.codigo);
    if (sala?.docente === socket.id && sala.ronda) cerrarRonda(socket.data.codigo, sala.ronda);
  });

  socket.on('cerrar-sala', async () => {
    const codigo = socket.data.codigo;
    const sala = salas.get(codigo);
    if (!sala || sala.docente !== socket.id || sala.cerrando) return;
    sala.cerrando = true;
    if (sala.ronda && !await cerrarRonda(codigo, sala.ronda)) {
      sala.cerrando = false;
      if (sala.docente) io.to(sala.docente).emit('aviso', 'No se pudo guardar la pregunta. Pulsa Cerrar sala para reintentar.');
      return;
    }
    if (salas.get(codigo) === sala) liberarSala(codigo);
  });

  socket.on('disconnect', () => {
    const codigo = socket.data.codigo;
    const sala = salas.get(codigo);
    if (!sala) return;
    if (sala.docente === socket.id) {
      sala.docente = null;
      sala.limiteDocente = Date.now() + toleranciaDocente * 1000;
      sala.temporizadorDocente = setTimeout(() => vencerTolerancia(codigo, sala), toleranciaDocente * 1000);
      return;
    }
    const jugador = sala.jugadores.get(socket.data.jugadorId);
    if (!jugador || jugador.socketId !== socket.id) return;
    jugador.conectado = false;
    jugador.socketId = null;
    listaJugadores(sala);
    cerrarSiRespondieron(codigo, sala);
  });
});

async function iniciarServidor() {
  await comprobarBase();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  console.log(`Servidor disponible en http://${host}:${server.address().port}`);
  if (claveTemporal) console.log(`Clave docente temporal: ${claveDocente}`);
  return server;
}

if (require.main === module) iniciarServidor().catch(error => {
  console.error('Error al conectar con PostgreSQL:', error.message);
  process.exit(1);
});

module.exports = { iniciarServidor, io, server };
