const estado = document.querySelector('#estado');
const socket = io({ autoConnect: false });
const rol = location.pathname.split('/')[1];
const claveSesion = `cuestionario-sesion-${rol}`;
let sesion;
let recuperando = false;
let preguntaActual;
let respuestaPendiente = false;
try {
  sesion = JSON.parse(sessionStorage.getItem(claveSesion));
} catch {
  sesion = null;
}

function guardarSesion(datos) {
  sesion = datos;
  try {
    if (datos) sessionStorage.setItem(claveSesion, JSON.stringify(datos));
    else sessionStorage.removeItem(claveSesion);
  } catch {
    aviso.textContent = 'El navegador no permite guardar la sesión. No se podrá recuperar después de recargar.';
  }
}
const crear = document.querySelector('#crear');
const consultar = document.querySelector('#consultar');
const historial = document.querySelector('#historial');
consultar.addEventListener('submit', evento => {
  evento.preventDefault();
  historial.replaceChildren();
  aviso.textContent = '';
  if (socket.connected) socket.emit('consultar-historial', Object.fromEntries(new FormData(consultar)));
  consultar.elements.clave.value = '';
});
socket.on('historial', partidas => {
  historial.replaceChildren();
  if (!partidas.length) historial.textContent = 'Sin partidas terminadas para ese código.';
  for (const { finalizada, detalle } of partidas) {
    const titulo = document.createElement('h3');
    titulo.textContent = new Date(finalizada).toLocaleString('es-HN');
    const enunciado = document.createElement('p');
    enunciado.textContent = detalle.titulo
      ? `${detalle.titulo} · Pregunta ${detalle.numero} de ${detalle.total} · ${detalle.pregunta.enunciado}`
      : detalle.pregunta.enunciado;
    const ranking = document.createElement('ol');
    for (const jugador of detalle.resultados) {
      const item = document.createElement('li');
      item.textContent = `${jugador.nombre} · ${jugador.puntos} pts`;
      ranking.append(item);
    }
    historial.append(titulo, enunciado, ranking);
  }
});
const unirse = document.querySelector('#unirse');
const sala = document.querySelector('#sala');
const lista = document.querySelector('#lista');
const participantes = document.querySelector('#participantes');
const espera = document.querySelector('#espera');
const aviso = document.querySelector('#aviso');
const panelRonda = document.querySelector('#ronda');
const tarjeta = document.querySelector('main');
const mascota = document.querySelector('#mascota');
const iniciar = document.querySelector('#iniciar');
const cerrar = document.querySelector('#cerrar');
const siguiente = document.querySelector('#siguiente');
siguiente.onclick = () => { if (socket.connected && !recuperando) socket.emit('iniciar-ronda'); };
const tiempo = document.querySelector('#tiempo');
const opciones = document.querySelector('#opciones');
const resultados = document.querySelector('#resultados');
const clasificacion = document.querySelector('#clasificacion');
const podio = document.querySelector('#podio');
const puestos = document.querySelector('#puestos');
const portada = document.querySelector('#portada');
const vestibulo = document.querySelector('#vestibulo');
const salaActiva = document.querySelector('#sala-activa');
const accionesSala = document.querySelector('#acciones-sala');
const cerrarSala = document.querySelector('#cerrar-sala');
cerrarSala.onclick = () => {
  if (socket.connected && !recuperando && confirm('¿Cerrar la sala para todos? La pregunta actual se cerrará y se guardarán sus resultados.')) {
    cerrarSala.disabled = true;
    aviso.textContent = 'Cerrando sala…';
    socket.emit('cerrar-sala');
  }
};
let reloj;
iniciar.onclick = () => { if (socket.connected && !recuperando) socket.emit('iniciar-ronda'); };
cerrar.onclick = () => { if (socket.connected && !recuperando) socket.emit('cerrar-ronda'); };

function actualizarControles() {
  const bloqueado = !socket.connected || recuperando;
  for (const boton of document.querySelectorAll('button')) boton.disabled = bloqueado;
  for (const boton of opciones.querySelectorAll('button')) {
    boton.disabled = bloqueado || !preguntaActual || preguntaActual.cerrada ||
      preguntaActual.opcion !== null || respuestaPendiente;
  }
  document.querySelector('#agregar-pregunta').disabled = bloqueado ||
    document.querySelector('#preguntas-editor').children.length >= 100;
}

function actualizarMascota(estado = 'neutral', hablando = false) {
  mascota.dataset.estado = estado;
  mascota.dataset.hablando = String(hablando);
  const expresiones = { neutral: 'atenta', feliz: 'feliz', triste: 'triste' };
  mascota.setAttribute('aria-label', `Mascota del cuestionario, ${expresiones[estado]}`);
}

function limpiarRonda() {
  actualizarMascota();
  preguntaActual = null;
  respuestaPendiente = false;
  tarjeta.classList.remove('respuesta-correcta', 'respuesta-incorrecta');
  clearInterval(reloj);
  panelRonda.hidden = true;
  portada.hidden = false;
  vestibulo.hidden = false;
  salaActiva.hidden = true;
  iniciar.hidden = false;
  opciones.replaceChildren();
  resultados.replaceChildren();
  clasificacion.hidden = true;
  podio.hidden = true;
  puestos.replaceChildren();
  siguiente.hidden = true;
}

socket.on('pregunta', (datos) => {
  limpiarRonda();
  preguntaActual = datos;
  actualizarMascota('neutral', rol === 'docente' && !datos.cerrada);
  panelRonda.hidden = false;
  portada.hidden = true;
  vestibulo.hidden = true;
  salaActiva.hidden = false;
  iniciar.hidden = true;
  cerrar.hidden = rol !== 'docente';
  aviso.textContent = '';
  document.querySelector('#progreso').textContent = `Pregunta ${datos.numero || 1} de ${datos.total || 1}`;
  document.querySelector('#pregunta').textContent = datos.pregunta;
  document.querySelector('#pregunta').focus();
  const fin = performance.now() + datos.restantesMs;
  function actualizarTiempo() {
    const segundos = Math.max(0, Math.ceil((fin - performance.now()) / 1000));
    tiempo.textContent = `Tiempo restante: ${segundos} s`;
    if (segundos === 0) {
      mascota.dataset.hablando = 'false';
      preguntaActual.cerrada = true;
      actualizarControles();
      clearInterval(reloj);
    }
  }
  actualizarTiempo();
  if (!datos.cerrada) reloj = setInterval(actualizarTiempo, 250);
  datos.opciones.forEach((texto, indice) => {
    const elemento = document.createElement(rol === 'jugador' ? 'button' : 'p');
    const letra = document.createElement('span');
    letra.className = 'letra';
    letra.textContent = String.fromCharCode(65 + indice);
    elemento.append(letra, texto);
    elemento.classList.toggle('elegida', rol === 'jugador' && datos.opcion === indice);
    if (rol === 'jugador') elemento.onclick = () => {
      if (!socket.connected || recuperando || datos.cerrada || datos.opcion !== null || respuestaPendiente) return;
      respuestaPendiente = true;
      elemento.classList.add('elegida');
      for (const boton of opciones.children) boton.disabled = true;
      socket.emit('responder', { opcion: indice, rondaId: datos.rondaId });
    };
    opciones.append(elemento);
  });
  if (datos.opcion !== null && rol === 'jugador') aviso.textContent = 'Respuesta recibida.';
  actualizarControles();
});

socket.on('respuesta-recibida', (datos) => {
  if (preguntaActual) preguntaActual.opcion = datos.opcion;
  respuestaPendiente = false;
  actualizarControles();
  aviso.textContent = 'Respuesta recibida.';
});

socket.on('resultado-personal', (datos) => {
  if (rol !== 'jugador') return;
  actualizarMascota(datos.correcta ? 'feliz' : 'triste');
  tarjeta.classList.toggle('respuesta-correcta', datos.correcta);
  tarjeta.classList.toggle('respuesta-incorrecta', !datos.correcta);
  if (!datos.respondio) {
    aviso.textContent = 'La pregunta se cerró sin recibir tu respuesta.';
  } else {
    aviso.textContent = datos.correcta
      ? `¡Respuesta correcta! +${datos.puntosPregunta} puntos` : 'Respuesta incorrecta. +0 puntos';
  }
});

socket.on('ronda-cerrada', (datos) => {
  mascota.dataset.hablando = 'false';
  if (preguntaActual) preguntaActual.cerrada = true;
  clearInterval(reloj);
  cerrar.hidden = true;
  siguiente.hidden = rol !== 'docente' || datos.terminada !== false;
  for (const [indice, opcion] of [...opciones.children].entries()) {
    if (opcion.tagName === 'BUTTON') opcion.disabled = true;
    const correcta = indice === datos.indiceCorrecta;
    opcion.classList.toggle('opcion-correcta', correcta);
    opcion.classList.toggle('opcion-incorrecta', !correcta && opcion.classList.contains('elegida'));
    opcion.querySelector('.estado-opcion')?.remove();
    if (correcta || opcion.classList.contains('elegida')) {
      const etiqueta = document.createElement('span');
      etiqueta.className = 'estado-opcion';
      etiqueta.textContent = correcta ? 'Respuesta correcta' : 'Tu respuesta';
      opcion.append(etiqueta);
    }
  }
  aviso.textContent = '';
  tiempo.textContent = `Respuesta correcta: ${datos.correcta}`;
  if (datos.terminada) document.querySelector('#progreso').textContent = 'Cuestionario terminado · Clasificación final';
  resultados.replaceChildren();
  clasificacion.hidden = false;
  document.querySelector('#titulo-clasificacion').textContent = datos.terminada
    ? 'Clasificación completa' : 'Clasificación acumulada';
  for (const jugador of datos.resultados) {
    const item = document.createElement('li');
    item.value = datos.resultados.findIndex(resultado => resultado.puntos === jugador.puntos) + 1;
    item.textContent = `${jugador.nombre} · ${jugador.puntos} pts`;
    resultados.append(item);
  }
  puestos.replaceChildren();
  podio.hidden = !datos.terminada;
  if (datos.terminada) {
    for (const [indice, jugador] of datos.resultados.slice(0, 3).entries()) {
      const puesto = datos.resultados.findIndex(resultado => resultado.puntos === jugador.puntos) + 1;
      const item = document.createElement('li');
      item.value = puesto;
      const posicion = document.createElement('span');
      posicion.className = 'posicion-podio';
      posicion.textContent = `${puesto}.º puesto`;
      const nombre = document.createElement('strong');
      nombre.textContent = jugador.nombre;
      const puntos = document.createElement('span');
      puntos.className = 'puntos-podio';
      puntos.textContent = `${jugador.puntos} pts`;
      item.append(posicion, nombre, puntos);
      if (indice === 0) item.classList.add('primero');
      puestos.append(item);
    }
    document.querySelector('#titulo-podio').focus();
  }
});
if (rol === 'docente' || rol === 'jugador') {
  document.getElementById(rol).hidden = false;
}

crear.addEventListener('submit', (evento) => {
  evento.preventDefault();
  if (socket.connected && !recuperando) socket.emit('crear-sala', {
    clave: crear.elements.clave.value, cuestionarioId: document.querySelector('#cuestionario').value
  });
});

unirse.addEventListener('submit', (evento) => {
  evento.preventDefault();
  if (socket.connected && !recuperando) socket.emit('unirse', Object.fromEntries(new FormData(unirse)));
});

socket.on('aviso', (mensaje) => {
  aviso.textContent = mensaje;
  cerrarSala.disabled = !socket.connected;
});

function mostrarSalaDocente(codigo) {
  salaActiva.textContent = `Sala ${codigo}`;
  accionesSala.hidden = false;
  crear.reset();
  crear.hidden = true;
  document.querySelector('#editor').hidden = true;
  sala.hidden = false;
  participantes.hidden = false;
  document.querySelector('#codigo').textContent = codigo;
  aviso.textContent = '';
}
socket.on('sala-creada', mostrarSalaDocente);

socket.on('lista-jugadores', (jugadores) => {
  espera.hidden = jugadores.length > 0;
  lista.replaceChildren(...jugadores.map((jugador) => {
    const item = document.createElement('li');
    item.textContent = `${jugador.nombre} · ${jugador.conectado ? 'Conectado' : 'Desconectado'} · ${jugador.puntos} pts`;
    return item;
  }));
});

function mostrarSalaJugador(codigo, nombre) {
  salaActiva.textContent = `Sala ${codigo} · ${nombre}`;
  unirse.hidden = true;
  aviso.textContent = `Te uniste a la sala ${codigo}.`;
}
socket.on('ingreso-confirmado', codigo => mostrarSalaJugador(codigo, unirse.elements.nombre.value));

function volverAlIngreso(mensaje) {
  guardarSesion(null);
  recuperando = false;
  limpiarRonda();
  accionesSala.hidden = true;
  cerrarSala.disabled = false;
  sala.hidden = true;
  participantes.hidden = true;
  crear.hidden = false;
  lista.replaceChildren();
  espera.hidden = false;
  unirse.hidden = false;
  aviso.textContent = mensaje;
  actualizarControles();
}
socket.on('sala-cerrada', volverAlIngreso);
socket.on('sesion', guardarSesion);
socket.on('sesion-recuperada', datos => {
  recuperando = false;
  estado.textContent = 'Conectado';
  limpiarRonda();
  if (rol === 'docente') mostrarSalaDocente(datos.codigo);
  else mostrarSalaJugador(datos.codigo, datos.nombre);
  actualizarControles();
});
socket.on('sesion-invalida', mensaje => {
  estado.textContent = 'Conectado';
  volverAlIngreso(mensaje);
});
socket.on('sesion-reemplazada', () => volverAlIngreso('La sesión se recuperó en otra conexión. Continúa allí.'));

socket.on('connect', () => {
  estado.textContent = 'Conectado';
  if (sesion) {
    recuperando = true;
    estado.textContent = 'Recuperando sesión…';
    socket.emit('recuperar-sesion', sesion);
  }
  actualizarControles();
});

socket.on('disconnect', () => {
  estado.textContent = 'Desconectado · Intentando reconectar…';
  actualizarControles();
});

socket.on('connect_error', () => {
  estado.textContent = 'No se pudo conectar. Reintentando…';
});
socket.connect();
