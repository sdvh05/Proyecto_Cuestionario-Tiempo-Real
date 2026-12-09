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
- La aplicación permite guardar cuestionarios de diez o más preguntas en PostgreSQL, crear salas y acumular puntos. El servidor valida el tiempo y las respuestas. Cuando todos responden, cierra la pregunta y permite avanzar manualmente.
- El cierre explícito de sala está preparado en el repositorio y pendiente de confirmación de su prueba en Ubuntu. El 8 de diciembre de 2026 se ejecutaron los scripts de respaldo y restauración en Ubuntu. Se recuperaron un cuestionario, once preguntas terminadas y clasificaciones con sus puntajes en una base de pruebas.
- La configuración reproducible de la VM está en [README_VM.md](README_VM.md).
- Se confirmó que `cuestionario_app` carece de permisos sudo. UFW está activo con entrada denegada por defecto y reglas de acceso para SSH en 22/tcp y HTTP en 80/tcp. La web y Socket.IO siguieron respondiendo por WEB desde la PC tras activarlo. El usuario informó que funcionan el teléfono y una segunda sesión SSH con el firewall activo.
- Se confirmó la recuperación automática del servicio tras SIGKILL. El PID cambió de 1582 a 2069, `NRestarts` aumentó de 0 a 1 y el servicio volvió a `active/running` en cinco segundos según journalctl. La web y Socket.IO respondieron por WEB después de recuperarse. El historial original de `989620` conservó sus diez preguntas y la última clasificación de Eztib con 8 puntos, coincidiendo con la última clasificación consultada en la base restaurada.

## Próximo paso

Instalar y verificar el perfil operador mediante `configurar-operador.sh` después de desplegar. Están preparadas la política de sudo con operaciones concretas, la preparación de versiones con `.\deploy\web-casa.ps1 -Preparar` y su activación por el operador. También está preparado `monitorear.sh` para registrar recursos y conexiones durante la competencia con diez clientes independientes. Estas pruebas siguen pendientes de confirmación en la VM. Probar el cierre de sala y conservar las evidencias del reinicio y del historial ya comprobados. La guía operativa y los comandos están en `README_VM.md`.

## Instrucciones para la asistencia en VS Code

Lee este archivo, `README_VM.md` y el README principal. Revisa los archivos existentes antes de proponer cambios. Explica lo que encontraste y plantea el primer paso con una prueba concreta. Avanza despacio y explica cada cambio. El usuario aclaró que la docente autorizó la asistencia de IA guiada por el stack del proyecto. Mantén las credenciales fuera del repositorio. El usuario realiza los commits y pushes, salvo cuando solicite que la asistencia los ejecute.
