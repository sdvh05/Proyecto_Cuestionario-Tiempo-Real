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
- La aplicación permite guardar cuestionarios de diez o más preguntas en PostgreSQL, crear salas y acumular puntos. El servidor valida el tiempo y las respuestas. Cuando todos responden, cierra la pregunta y permite avanzar manualmente.
- El cierre explícito de sala está preparado en el repositorio y pendiente de confirmación de su prueba en Ubuntu. El 8 de diciembre de 2026 se ejecutaron los scripts de respaldo y restauración en Ubuntu. Se recuperaron un cuestionario, once preguntas terminadas y clasificaciones con sus puntajes en una base de pruebas.
- La configuración reproducible de la VM está en [README_VM.md](README_VM.md).

## Próximo paso

Comparar el historial restaurado con el original y probar el cierre de sala. Después reunir evidencias del reinicio, permisos, monitoreo y una competencia con diez clientes independientes. La guía operativa y los comandos están en `README_VM.md`.

## Instrucciones para la asistencia en VS Code

Lee este archivo, `README_VM.md` y el README principal. Revisa los archivos existentes antes de proponer cambios. Explica lo que encontraste y plantea el primer paso con una prueba concreta. Avanza despacio y explica cada cambio. El usuario aclaró que la docente autorizó la asistencia de IA guiada por el stack del proyecto. Mantén las credenciales fuera del repositorio. El usuario realiza los commits y pushes, salvo cuando solicite que la asistencia los ejecute.
