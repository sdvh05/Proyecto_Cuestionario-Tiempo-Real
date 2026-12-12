# Contexto del cuestionario en tiempo real

## Objetivo

Construir un cuestionario web para Sistemas Operativos II. El docente crea una sala y comparte el código. Los jugadores se unen desde sus dispositivos. El servidor controla el tiempo, valida las respuestas y calcula los puntajes. La entrega incluye una prueba con diez clientes independientes.

## Stack y forma de trabajo

- Desarrollo en VS Code desde la carpeta del repositorio del equipo.
- Node.js 24 LTS, Express y Socket.IO para el backend y los eventos de partida.
- HTML, CSS y JavaScript para las vistas de docente y jugador.
- PostgreSQL 16 con el paquete `pg` para cuestionarios, partidas y resultados.
- Ubuntu Server en VirtualBox para el despliegue. Nginx recibe el tráfico HTTP y el servicio de la aplicación se administrará con systemd.

## Punto de partida confirmado

- SSH desde PowerShell a la VM funciona.
- La cuenta `cuestionario_app` se conecta a la base `cuestionario`.
- En la VM, `~/prueba-express` contiene un prototipo de diagnóstico. Express escucha en `127.0.0.1:3000` y `/api/health` ejecuta `SELECT 1`.
- En casa se comprobó el juego desde la PC y el teléfono a través de WEB_CASA, Nginx y Socket.IO. En la universidad se verificó previamente la página de Nginx desde dos dispositivos.
- El instalador habilita `cuestionario.service` con usuario Linux sin privilegios. Se confirmó la instalación del servicio en Ubuntu. El usuario también confirmó que, después de ejecutar `sudo reboot`, pudo abrir la aplicación y consultar el historial de la sala `989620`.
- La aplicación permite guardar cuestionarios de diez o más preguntas en PostgreSQL, crear salas y acumular puntos. El servidor valida el tiempo y las respuestas. Cuando todos los jugadores conectados responden y queda al menos uno conectado, cierra la pregunta y permite avanzar manualmente. Si todos se desconectan, mantiene el temporizador original.
- El cierre explícito de sala está preparado en el repositorio y pendiente de confirmación de su prueba en Ubuntu. El 8 de diciembre de 2026 se ejecutaron los scripts de respaldo y restauración en Ubuntu. Se recuperaron un cuestionario, once preguntas terminadas y clasificaciones con sus puntajes en una base de pruebas.
- La configuración reproducible de la VM está en [README_VM.md](README_VM.md).
- Se confirmó que `cuestionario_app` carece de permisos sudo. UFW está activo con entrada denegada por defecto y reglas de acceso para SSH en 22/tcp y HTTP en 80/tcp. La web y Socket.IO siguieron respondiendo por WEB desde la PC tras activarlo. El usuario informó que funcionan el teléfono y una segunda sesión SSH con el firewall activo.
- Se confirmó la recuperación automática del servicio tras SIGKILL. El PID cambió de 1582 a 2069, `NRestarts` aumentó de 0 a 1 y el servicio volvió a `active/running` en cinco segundos según journalctl. La web y Socket.IO respondieron por WEB después de recuperarse. El historial original de `989620` conservó sus diez preguntas y la última clasificación de Eztib con 8 puntos, coincidiendo con la última clasificación consultada en la base restaurada.

## Próximo paso

Revisar el informe editable y el manual ya preparados en `output/documentos/Informe_tecnico_cuestionario.docx` y `output/pdf/Manual_administracion_cuestionario.pdf`. Completar la competencia con diez dispositivos o sesiones cliente independientes, el video y la entrega reproducible. El PDF excluye diez pestañas de un mismo navegador; se pueden preparar perfiles o instancias aisladas, documentando los equipos utilizados. El usuario confirmó los permisos del operador. El monitoreo de tres jugadores ya fue analizado y las desconexiones se verificaron automáticamente contra la VM por Nginx y PostgreSQL, incluyendo los 120 segundos reales de tolerancia docente. Conservar las evidencias de reinicio, permisos, recuperación y respaldo. La guía operativa y el alcance de cada prueba están en `README_VM.md`.

## Reconexión implementada localmente (8 de diciembre de 2026)

- `server.js` conserva jugadores por identificador interno independiente del socket, con conexión, respuesta y puntos. Entrega tokens aleatorios distintos a docente y jugadores; solo el token correspondiente recupera esa sesión. Los seudónimos repetidos se rechazan y los tokens no se incluyen en listas ni resultados.
- `public/conexion.js` conserva la sesión por rol y pestaña en `sessionStorage`. Al volver a conectar pide al servidor la vista vigente: espera, pregunta con tiempo restante y selección, clasificación o podio. La respuesta ya registrada permanece bloqueada. Recuperar con otro socket revoca el control de la conexión anterior.
- El docente dispone de 120 segundos de tolerancia configurable con `TOLERANCIA_DOCENTE_SEGUNDOS`. Los temporizadores siguen aunque esté ausente. Al vencer se intenta guardar y se libera la sala; un fallo puede dejar sin guardar la última pregunta, pero no borra resultados anteriores. El cierre voluntario permite reintentar si falla PostgreSQL, incluso después de recargar durante el guardado.
- La lista de jugadores permanece visible para el docente durante la partida. Se mantienen la interfaz y el stack; `almacenamiento.js`, el esquema, las dependencias y los archivos de despliegue no cambian.
- Las salas activas y los tokens siguen en memoria de Node. Recuperar tras reiniciar el proceso no forma parte del alcance. El navegador debe conservar los datos de la pestaña y la misma dirección de acceso.
- `npm.cmd test` ejecutó **22 pruebas satisfactorias** en Windows / Node.js 24.11.0: desconexiones, recuperación con sockets nuevos, permisos, vencimiento, cierre, diez preguntas completas, errores de guardado, rutas HTTP y contrato SQL. Pasaron además las comprobaciones de sintaxis y `git diff --check`.
- Las pruebas iniciales capturan los datos del guardado y verifican la consulta existente con un `Pool` de prueba. En la revisión del 9 de diciembre de 2026 se repitieron las 22 pruebas y se verificó en Chrome la recarga del jugador tras responder, el bloqueo de su selección, la recuperación de la clasificación, la recarga del docente, el avance y el cierre. El despliegue y la comprobación de la reconexión en Ubuntu siguen pendientes.
- En esa revisión se completaron diez preguntas con PostgreSQL 15 temporal en Windows, reconexiones de jugador y docente y puntajes finales de 10 y 5. Se recuperó el historial tras reiniciar Node y se comprobó un registro por pregunta y la exclusión de tokens en los datos guardados. Los archivos de despliegue y operador coinciden con los de main.

## Mascota y puntuación por rapidez (11 de diciembre de 2026)

- La VM sirve la interfaz actualizada con la mascota original en CSS y la paleta verde de la interfaz, junto a la pregunta del docente; feliz o triste al revelar la respuesta del jugador y neutral de nuevo en la siguiente pregunta. El botón de iniciar queda debajo del código de sala. La inspección visual se realizó localmente en Chrome.
- Los aciertos suman de 750 a 1000 puntos mediante `Math.round(750 + 250 * tiempoRestante / tiempoTotal)`. Se usan el plazo y la hora de recepción del servidor. Error, ausencia o respuesta fuera del plazo suman cero. Los puntos se fijan al responder, se muestran al revelar el resultado y se acumulan una sola vez después de guardar correctamente. El historial conserva el total y `puntosPregunta` en JSON, sin migrar el esquema ni recalcular resultados antiguos.
- Pasaron las 25 pruebas locales de `npm.cmd test`, incluyendo valores exactos de la fórmula, duración variable, reinicio entre preguntas, plazos, manipulación del puntaje y conservación tras reconexión y reintento de guardado. Esas pruebas automatizadas de almacenamiento usan un sustituto en memoria. La prueba posterior de desconexión contra Ubuntu verificó además puntos acumulados, resultados personales e historial real en PostgreSQL.
- En Chrome se completaron diez preguntas con dos jugadores contra un servidor local aislado sin PostgreSQL. Se verificaron el mensaje de puntos, la clasificación y el podio, la recarga con puntaje conservado, los estados de la mascota, el botón debajo del código y el ajuste a 320 y 390 píxeles sin desbordamiento horizontal.

## Evidencias de monitoreo y desconexión (11 de diciembre de 2026, Honduras)

- El usuario completó una partida rápida con tres jugadores y aportó 60 muestras en 302 segundos. El servicio permaneció activo con PID 1271 y cero reinicios. RSS del proceso: 72.54–73.17 MiB; CPU durante la captura: 0.099 % de un núcleo en promedio; swap sin uso y unos 20 GB libres. El original está en `evidencias/monitoreo-tres-jugadores-20261211.log`. Esta carga de tres jugadores no acredita la competencia obligatoria con diez.
- La sala técnica `134893`, con tres clientes Socket.IO independientes, completó diez preguntas por WEB_CASA y Nginx. Se verificaron salida antes y después de responder, corte del transporte, regreso con identidad y respuesta, reloj sin reiniciar, rechazo del segundo intento, cierre anticipado, temporizador cuando todos salen, recuperación del docente, puntos e historial por pregunta. Clasificación final: Tecnica A 8989, Tecnica B 7985 y Tecnica C 6985.
- La sala técnica `772933` verificó el vencimiento real de la tolerancia docente: cierre a los 120000 ms, rechazo de las sesiones antiguas e historial de la pregunta conservado en PostgreSQL. Ambas salas quedaron cerradas; el cuestionario técnico y sus resultados permanecen identificados como pruebas.
- El registro automatizado está en `evidencias/desconexion-vm-20261211.json`. Su alcance son los sockets y la recuperación de sesiones contra la VM; no se cortó físicamente el Wi-Fi del teléfono ni se probó concurrencia con diez participantes. Los permisos del operador se registran como confirmación manual del usuario.

## Instrucciones para la asistencia en VS Code

Lee este archivo, `README_VM.md` y el README principal. Revisa los archivos existentes antes de proponer cambios. Explica lo que encontraste y plantea el primer paso con una prueba concreta. Avanza despacio y explica cada cambio. El usuario aclaró que la docente autorizó la asistencia de IA guiada por el stack del proyecto. Mantén las credenciales fuera del repositorio. El usuario realiza los commits y pushes, salvo cuando solicite que la asistencia los ejecute.
