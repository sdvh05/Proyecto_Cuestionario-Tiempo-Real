const estado = document.querySelector('#estado');
const socket = io();
const crear = document.querySelector('#crear');
const unirse = document.querySelector('#unirse');
const sala = document.querySelector('#sala');
const lista = document.querySelector('#lista');
const espera = document.querySelector('#espera');
const aviso = document.querySelector('#aviso');
const rol = location.pathname.split('/')[1];
if (rol === 'docente' || rol === 'jugador') {
  document.getElementById(rol).hidden = false;
}

crear.addEventListener('submit', (evento) => {
  evento.preventDefault();
  if (socket.connected) socket.emit('crear-sala', crear.elements.clave.value);
});

unirse.addEventListener('submit', (evento) => {
  evento.preventDefault();
  if (socket.connected) socket.emit('unirse', Object.fromEntries(new FormData(unirse)));
});

socket.on('aviso', (mensaje) => { aviso.textContent = mensaje; });

socket.on('sala-creada', (codigo) => {
  crear.reset();
  crear.hidden = true;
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
  unirse.hidden = true;
  aviso.textContent = `Te uniste a la sala ${codigo}.`;
});

socket.on('sala-cerrada', () => {
  unirse.hidden = false;
  aviso.textContent = 'El docente cerró la sala.';
});

socket.on('connect', () => {
  estado.textContent = 'Conectado';
  for (const boton of document.querySelectorAll('button')) boton.disabled = false;
});

socket.on('disconnect', () => {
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
