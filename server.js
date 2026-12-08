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
  const resultados = [...ronda.participantes.values()].map(({ nombre, opcion, puntos }) => ({
    nombre, opcion,
    puntos: puntos + (opcion === ronda.pregunta.correcta ? 1 : 0)
  })).sort((a, b) => b.puntos - a.puntos);
  ronda.guardado = (async () => {
    try {
      await guardarPartida(ronda.id, codigo, ronda.pregunta, ronda.finalizada, resultados, {
        partidaId: ronda.partidaId, titulo: ronda.titulo, numero: ronda.numero, total: ronda.total
      });
      ronda.publicada = true;
      for (const jugador of ronda.participantes.values()) {
        if (jugador.opcion === ronda.pregunta.correcta) jugador.puntos++;
      }
      if (salas.get(codigo)?.ronda === ronda) {
        io.to(codigo).emit('ronda-cerrada', {
          correcta: ronda.pregunta.opciones[ronda.pregunta.correcta],
          indiceCorrecta: ronda.pregunta.correcta,
          numero: ronda.numero, total: ronda.total, terminada: ronda.numero === ronda.total,
          resultados: resultados.map(({ nombre, puntos }) => ({ nombre, puntos }))
        });
        for (const [id, jugador] of ronda.participantes) {
          io.to(id).emit('resultado-personal', {
            respondio: jugador.opcion !== null,
            correcta: jugador.opcion === ronda.pregunta.correcta
          });
        }
      }
      return true;
    } catch (error) {
      console.error('Guardado de partida:', error.message);
      if (salas.get(codigo)?.ronda === ronda) {
        io.to(salas.get(codigo).docente).emit('aviso', 'Falló el guardado. Pulsa Cerrar pregunta para reintentar.');
      }
      return false;
    } finally {
      ronda.guardando = false;
    }
  })();
  return ronda.guardado;
}

function liberarSala(codigo) {
  const sala = salas.get(codigo);
  if (!sala) return;
  salas.delete(codigo);
  if (sala.ronda) clearTimeout(sala.ronda.temporizador);
  io.to(codigo).emit('sala-cerrada');
  for (const id of [sala.docente, ...sala.jugadores.keys()]) {
    const participante = io.sockets.sockets.get(id);
    if (participante) {
      delete participante.data.codigo;
      participante.leave(codigo);
    }
  }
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
      if (!socket.connected) return;
      let codigo;
      do {
        codigo = String(randomInt(100000, 1000000));
      } while (salas.has(codigo));
      salas.set(codigo, { docente: socket.id, jugadores: new Map(), cuestionario, indice: -1, partidaId: randomUUID() });
      socket.data.codigo = codigo;
      socket.join(codigo);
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
    socket.data.codigo = datos.codigo;
    socket.join(datos.codigo);
    sala.jugadores.set(socket.id, nombre);
    socket.emit('ingreso-confirmado', datos.codigo);
    io.to(sala.docente).emit('lista-jugadores', [...sala.jugadores.values()]);
  });

  socket.on('iniciar-ronda', () => {
    const codigo = socket.data.codigo;
    const sala = salas.get(codigo);
    if (!sala || sala.docente !== socket.id || sala.cerrando) return;
    if (sala.ronda && !sala.ronda.publicada) return;
    if (sala.indice + 1 >= sala.cuestionario.preguntas.length) return;
    if (!sala.jugadores.size) return socket.emit('aviso', 'Espera a que entre un jugador.');
    const participantes = sala.ronda?.participantes || new Map();
    if (!sala.ronda) {
      for (const [id, nombre] of sala.jugadores) participantes.set(id, { nombre, opcion: null, puntos: 0 });
    }
    for (const jugador of participantes.values()) jugador.opcion = null;
    const preguntaActual = sala.cuestionario.preguntas[++sala.indice];
    const milisegundos = preguntaActual.segundos * 1000;
    const ronda = {
      id: randomUUID(), participantes, limite: Date.now() + milisegundos, cerrada: false,
      pregunta: preguntaActual, numero: sala.indice + 1, total: sala.cuestionario.preguntas.length,
      partidaId: sala.partidaId, titulo: sala.cuestionario.titulo
    };
    sala.ronda = ronda;
    ronda.temporizador = setTimeout(() => cerrarRonda(codigo, ronda), milisegundos);
    io.to(codigo).emit('pregunta', {
      pregunta: preguntaActual.enunciado, opciones: preguntaActual.opciones, segundos: preguntaActual.segundos,
      numero: ronda.numero, total: ronda.total, rondaId: ronda.id
    });
  });

  socket.on('responder', (datos) => {
    const sala = salas.get(socket.data.codigo);
    const ronda = sala?.ronda;
    const jugador = ronda?.participantes.get(socket.id);
    if (!jugador) return;
    const opcion = datos?.opcion;
    if (datos?.rondaId !== ronda.id) {
      return socket.emit('aviso', 'Esa respuesta pertenece a otra pregunta.');
    }
    if (ronda.cerrada || Date.now() >= ronda.limite) return socket.emit('aviso', 'La ronda terminó.');
    if (jugador.opcion !== null) return socket.emit('aviso', 'Tu respuesta ya fue registrada.');
    if (!Number.isInteger(opcion) || opcion < 0 || opcion >= ronda.pregunta.opciones.length) return;
    jugador.opcion = opcion;
    socket.emit('respuesta-recibida');
    if ([...ronda.participantes.values()].every(participante => participante.opcion !== null)) {
      cerrarRonda(socket.data.codigo, ronda);
    }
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
      return socket.emit('aviso', 'No se pudo guardar la pregunta. Pulsa Cerrar sala para reintentar.');
    }
    if (salas.get(codigo) === sala) liberarSala(codigo);
  });

  socket.on('disconnect', () => {
    const codigo = socket.data.codigo;
    const sala = salas.get(codigo);
    if (!sala) return;
    if (sala.docente === socket.id) {
      liberarSala(codigo);
      return;
    }
    sala.jugadores.delete(socket.id);
    io.to(sala.docente).emit('lista-jugadores', [...sala.jugadores.values()]);
  });
});

comprobarBase().then(() => {
  server.listen(port, host, () => {
    console.log(`Servidor disponible en http://${host}:${server.address().port}`);
    if (claveTemporal) console.log(`Clave docente temporal: ${claveDocente}`);
  });
}).catch(error => {
  console.error('Error al conectar con PostgreSQL:', error.message);
  process.exit(1);
});
