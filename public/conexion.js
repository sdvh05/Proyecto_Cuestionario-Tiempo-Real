const estado = document.querySelector('#estado');
const socket = io();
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
const espera = document.querySelector('#espera');
const aviso = document.querySelector('#aviso');
const panelRonda = document.querySelector('#ronda');
const tarjeta = document.querySelector('main');
const iniciar = document.querySelector('#iniciar');
const cerrar = document.querySelector('#cerrar');
const siguiente = document.querySelector('#siguiente');
siguiente.onclick = () => socket.emit('iniciar-ronda');
const tiempo = document.querySelector('#tiempo');
const opciones = document.querySelector('#opciones');
const resultados = document.querySelector('#resultados');
const portada = document.querySelector('#portada');
const vestibulo = document.querySelector('#vestibulo');
const salaActiva = document.querySelector('#sala-activa');
let reloj;
iniciar.onclick = () => socket.emit('iniciar-ronda');
cerrar.onclick = () => socket.emit('cerrar-ronda');

function limpiarRonda() {
  tarjeta.classList.remove('respuesta-correcta', 'respuesta-incorrecta');
  clearInterval(reloj);
  panelRonda.hidden = true;
  portada.hidden = false;
  vestibulo.hidden = false;
  salaActiva.hidden = true;
  iniciar.hidden = false;
  opciones.replaceChildren();
  resultados.replaceChildren();
  siguiente.hidden = true;
}

socket.on('pregunta', (datos) => {
  limpiarRonda();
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
  const fin = performance.now() + datos.segundos * 1000;
  function actualizarTiempo() {
    const segundos = Math.max(0, Math.ceil((fin - performance.now()) / 1000));
    tiempo.textContent = `Tiempo restante: ${segundos} s`;
  }
  actualizarTiempo();
  reloj = setInterval(actualizarTiempo, 250);
  datos.opciones.forEach((texto, indice) => {
    const elemento = document.createElement(rol === 'jugador' ? 'button' : 'p');
    const letra = document.createElement('span');
    letra.className = 'letra';
    letra.textContent = String.fromCharCode(65 + indice);
    elemento.append(letra, texto);
    if (rol === 'jugador') elemento.onclick = () => {
      if (!socket.connected) return;
      elemento.classList.add('elegida');
      for (const boton of opciones.children) boton.disabled = true;
      socket.emit('responder', { opcion: indice, rondaId: datos.rondaId });
    };
    opciones.append(elemento);
  });
});

socket.on('respuesta-recibida', () => {
  for (const boton of opciones.querySelectorAll('button')) boton.disabled = true;
  aviso.textContent = 'Respuesta recibida.';
});

socket.on('resultado-personal', (datos) => {
  if (rol !== 'jugador') return;
  tarjeta.classList.toggle('respuesta-correcta', datos.correcta);
  tarjeta.classList.toggle('respuesta-incorrecta', !datos.correcta);
  if (!datos.respondio) {
    aviso.textContent = 'La pregunta se cerró sin recibir tu respuesta.';
  } else {
    aviso.textContent = datos.correcta ? '¡Respuesta correcta!' : 'Respuesta incorrecta.';
  }
});

socket.on('ronda-cerrada', (datos) => {
  clearInterval(reloj);
  cerrar.hidden = true;
  siguiente.hidden = rol !== 'docente' || datos.terminada !== false;
  opciones.replaceChildren();
  aviso.textContent = '';
  tiempo.textContent = `Respuesta correcta: ${datos.correcta}`;
  if (datos.terminada) document.querySelector('#progreso').textContent = 'Cuestionario terminado · Clasificación final';
  resultados.replaceChildren();
  for (const jugador of datos.resultados) {
    const item = document.createElement('li');
    item.textContent = `${jugador.nombre} · ${jugador.puntos} pts`;
    resultados.append(item);
  }
});
const rol = location.pathname.split('/')[1];
if (rol === 'docente' || rol === 'jugador') {
  document.getElementById(rol).hidden = false;
}

crear.addEventListener('submit', (evento) => {
  evento.preventDefault();
  if (socket.connected) socket.emit('crear-sala', {
    clave: crear.elements.clave.value, cuestionarioId: document.querySelector('#cuestionario').value
  });
});

unirse.addEventListener('submit', (evento) => {
  evento.preventDefault();
  if (socket.connected) socket.emit('unirse', Object.fromEntries(new FormData(unirse)));
});

socket.on('aviso', (mensaje) => { aviso.textContent = mensaje; });

socket.on('sala-creada', (codigo) => {
  salaActiva.textContent = `Sala ${codigo}`;
  crear.reset();
  crear.hidden = true;
  document.querySelector('#editor').hidden = true;
  sala.hidden = false;
  document.querySelector('#codigo').textContent = codigo;
  aviso.textContent = '';
});

socket.on('lista-jugadores', (nombres) => {
  espera.hidden = nombres.length > 0;
  lista.replaceChildren(...nombres.map((nombre) => {
    const item = document.createElement('li');
    item.textContent = nombre;
    return item;
  }));
});

socket.on('ingreso-confirmado', (codigo) => {
  salaActiva.textContent = `Sala ${codigo}`;
  unirse.hidden = true;
  aviso.textContent = `Te uniste a la sala ${codigo}.`;
});

socket.on('sala-cerrada', () => {
  limpiarRonda();
  unirse.hidden = false;
  aviso.textContent = 'El docente cerró la sala.';
});

socket.on('connect', () => {
  estado.textContent = 'Conectado';
  for (const boton of document.querySelectorAll('button')) boton.disabled = false;
});

socket.on('disconnect', () => {
  limpiarRonda();
  estado.textContent = 'Desconectado';
  for (const boton of document.querySelectorAll('button')) boton.disabled = true;
  sala.hidden = true;
  crear.hidden = false;
  unirse.hidden = false;
  espera.hidden = false;
  lista.replaceChildren();
  aviso.textContent = '';
});

socket.on('connect_error', () => {
  estado.textContent = 'No se pudo conectar con el servidor.';
});
