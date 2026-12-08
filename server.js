const { createServer } = require('node:http');
const { randomBytes, randomInt } = require('node:crypto');
const path = require('node:path');
const express = require('express');
const { Server } = require('socket.io');

const host = '127.0.0.1';
const port = Number(process.env.PORT || 3001);
const app = express();
const server = createServer(app);
const io = new Server(server);
const salas = new Map();
const claveTemporal = !process.env.CLAVE_DOCENTE;
const claveDocente = process.env.CLAVE_DOCENTE || randomBytes(9).toString('base64url');

app.use(express.static(path.join(__dirname, 'public')));
app.get(['/docente', '/jugador'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

io.on('connection', (socket) => {
  console.log(`Cliente conectado: ${socket.id}`);

  socket.on('crear-sala', (clave) => {
    if (socket.data.codigo) return;
    if (clave !== claveDocente) {
      return socket.emit('aviso', 'La clave docente es incorrecta.');
    }
    let codigo;
    do {
      codigo = String(randomInt(100000, 1000000));
    } while (salas.has(codigo));
    salas.set(codigo, { docente: socket.id, jugadores: new Map() });
    socket.data.codigo = codigo;
    socket.emit('sala-creada', codigo);
  });

  socket.on('unirse', (datos) => {
    if (socket.data.codigo) return;
    const sala = salas.get(datos?.codigo);
    const nombre = typeof datos?.nombre === 'string' ? datos.nombre.trim() : '';
    if (!sala) return socket.emit('aviso', 'No hay una sala abierta con ese código.');
    if (!nombre || nombre.length > 32) {
      return socket.emit('aviso', 'Escribe un seudónimo de 1 a 32 caracteres.');
    }
    socket.data.codigo = datos.codigo;
    sala.jugadores.set(socket.id, nombre);
    socket.emit('ingreso-confirmado', datos.codigo);
    io.to(sala.docente).emit('lista-jugadores', [...sala.jugadores.values()]);
  });

  socket.on('disconnect', () => {
    const codigo = socket.data.codigo;
    const sala = salas.get(codigo);
    if (!sala) return;
    if (sala.docente === socket.id) {
      salas.delete(codigo);
      for (const id of sala.jugadores.keys()) {
        const jugador = io.sockets.sockets.get(id);
        if (jugador) {
          delete jugador.data.codigo;
          jugador.emit('sala-cerrada');
        }
      }
      return;
    }
    sala.jugadores.delete(socket.id);
    io.to(sala.docente).emit('lista-jugadores', [...sala.jugadores.values()]);
  });
});

server.listen(port, host, () => {
  console.log(`Servidor disponible en http://${host}:${server.address().port}`);
  if (claveTemporal) console.log(`Clave docente temporal: ${claveDocente}`);
});
