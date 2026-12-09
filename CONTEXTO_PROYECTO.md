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
- El instalador habilita `cuestionario.service` con usuario Linux sin privilegios. Se confirmó la instalación del servicio en Ubuntu. Falta registrar la prueba de reinicio de la VM y la consulta de un resultado anterior.
- La aplicación permite guardar cuestionarios de diez o más preguntas en PostgreSQL, crear salas y acumular puntos. El servidor valida el tiempo y las respuestas. En la versión local actual, cuando todos los jugadores conectados responden y queda al menos uno conectado, cierra la pregunta y permite avanzar manualmente. Si todos se desconectan, mantiene el temporizador original.
- El cierre explícito de sala está preparado en el repositorio y pendiente de confirmación de su prueba en Ubuntu. El 8 de diciembre de 2026 se ejecutaron los scripts de respaldo y restauración en Ubuntu. Se recuperaron un cuestionario, once preguntas terminadas y clasificaciones con sus puntajes en una base de pruebas.
- La configuración reproducible de la VM está en [README_VM.md](README_VM.md).

## Próximo paso

Revisar los cambios de reconexión y ejecutar la comprobación manual de la interfaz descrita en `README.md`. Después desplegar con el procedimiento existente y verificar los mismos escenarios por Nginx con PostgreSQL real en Ubuntu. No se hicieron commits, pushes ni despliegues durante esta implementación local.

Comparar también el historial restaurado con el original y reunir evidencias del reinicio, permisos, monitoreo y una competencia con diez clientes independientes. La guía operativa y los comandos están en `README_VM.md`.

## Reconexión implementada localmente (8 de diciembre de 2026)

- `server.js` conserva jugadores por identificador interno independiente del socket, con conexión, respuesta y puntos. Entrega tokens aleatorios distintos a docente y jugadores; solo el token correspondiente recupera esa sesión. Los seudónimos repetidos se rechazan y los tokens no se incluyen en listas ni resultados.
- `public/conexion.js` conserva la sesión por rol y pestaña en `sessionStorage`. Al volver a conectar pide al servidor la vista vigente: espera, pregunta con tiempo restante y selección, clasificación o podio. La respuesta ya registrada permanece bloqueada. Recuperar con otro socket revoca el control de la conexión anterior.
- El docente dispone de 120 segundos de tolerancia configurable con `TOLERANCIA_DOCENTE_SEGUNDOS`. Los temporizadores siguen aunque esté ausente. Al vencer se intenta guardar y se libera la sala; un fallo puede dejar sin guardar la última pregunta, pero no borra resultados anteriores. El cierre voluntario permite reintentar si falla PostgreSQL, incluso después de recargar durante el guardado.
- La lista de jugadores permanece visible para el docente durante la partida. Se mantienen la interfaz y el stack; `almacenamiento.js`, el esquema, las dependencias y los archivos de despliegue no cambian.
- Las salas activas y los tokens siguen en memoria de Node. Recuperar tras reiniciar el proceso no forma parte del alcance. El navegador debe conservar los datos de la pestaña y la misma dirección de acceso.
- `npm.cmd test` ejecutó **22 pruebas satisfactorias** en Windows / Node.js 24.11.0: desconexiones, recuperación con sockets nuevos, permisos, vencimiento, cierre, diez preguntas completas, errores de guardado, rutas HTTP y contrato SQL. Pasaron además las comprobaciones de sintaxis y `git diff --check`.
- No se probó PostgreSQL real: las pruebas capturan los datos del guardado y verifican la consulta existente con un `Pool` de prueba. Tampoco se probó la interfaz en navegador real, porque no estaba disponible en la herramienta de esta sesión. La matriz del README distingue estas limitaciones y las verificaciones pendientes en Ubuntu.

## Instrucciones para la asistencia en VS Code

Lee este archivo, `README_VM.md` y el README principal. Revisa los archivos existentes antes de proponer cambios. Explica lo que encontraste y plantea el primer paso con una prueba concreta. Avanza despacio y explica cada cambio. El usuario aclaró que la docente autorizó la asistencia de IA guiada por el stack del proyecto. Mantén las credenciales fuera del repositorio. El usuario realiza los commits y pushes, salvo cuando solicite que la asistencia los ejecute.
