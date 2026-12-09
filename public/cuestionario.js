const selectorCuestionario = document.querySelector('#cuestionario');
const editor = document.querySelector('#editor');
const formularioCuestionario = document.querySelector('#guardar-cuestionario');
const preguntasEditor = document.querySelector('#preguntas-editor');
const estadoEditor = document.querySelector('#estado-editor');
let ultimoCuestionario;

function agregarPregunta() {
  const numero = preguntasEditor.children.length + 1;
  if (numero > 100) return;
  const campo = document.createElement('fieldset');
  campo.innerHTML = `
    <legend>Pregunta ${numero}</legend>
    <label>Enunciado <textarea name="enunciado" maxlength="500" required></textarea></label>
    <label>Opción A <input name="opcion" maxlength="200" required></label>
    <label>Opción B <input name="opcion" maxlength="200" required></label>
    <label>Opción C <input name="opcion" maxlength="200" required></label>
    <label>Opción D <input name="opcion" maxlength="200" required></label>
    <label>Respuesta correcta
      <select name="correcta" required>
        <option value="">Elige la respuesta</option>
        <option value="0">A</option><option value="1">B</option>
        <option value="2">C</option><option value="3">D</option>
      </select>
    </label>
    <label>Tiempo en segundos <input name="segundos" type="number" min="5" max="300" value="20" required></label>
  `;
  preguntasEditor.append(campo);
  document.querySelector('#agregar-pregunta').disabled = numero >= 100;
}

for (let i = 0; i < 10; i++) agregarPregunta();
document.querySelector('#agregar-pregunta').onclick = agregarPregunta;
document.querySelector('#cargar-cuestionarios').onclick = () => {
  if (crear.elements.clave.reportValidity() && socket.connected) {
    socket.emit('listar-cuestionarios', crear.elements.clave.value);
  }
};
socket.on('cuestionarios', cuestionarios => {
  const seleccionado = ultimoCuestionario || selectorCuestionario.value;
  selectorCuestionario.replaceChildren(new Option('Selecciona un cuestionario', ''));
  for (const cuestionario of cuestionarios) {
    selectorCuestionario.add(new Option(`${cuestionario.titulo} · ${cuestionario.cantidad} preguntas`, cuestionario.id));
  }
  selectorCuestionario.value = seleccionado;
  editor.hidden = Boolean(sesion);
  if (!cuestionarios.length) editor.open = true;
});
formularioCuestionario.addEventListener('submit', evento => {
  evento.preventDefault();
  if (!socket.connected) return;
  estadoEditor.textContent = 'Guardando…';
  const preguntas = [...preguntasEditor.children].map(campo => ({
    enunciado: campo.querySelector('textarea').value,
    opciones: [...campo.querySelectorAll('[name="opcion"]')].map(input => input.value),
    correcta: Number(campo.querySelector('select').value),
    segundos: Number(campo.querySelector('[name="segundos"]').value)
  }));
  socket.emit('guardar-cuestionario', { titulo: formularioCuestionario.elements.titulo.value, preguntas });
});
socket.on('cuestionario-guardado', cuestionario => {
  ultimoCuestionario = cuestionario.id;
  estadoEditor.textContent = `Guardado: ${cuestionario.titulo}. Ya puedes crear la sala.`;
  editor.open = false;
});
socket.on('aviso', () => { estadoEditor.textContent = ''; });
socket.on('disconnect', () => {
  editor.hidden = true;
  estadoEditor.textContent = '';
});
