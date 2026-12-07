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
- En casa, la PC y el teléfono recibieron `{"status":"ok","database":"ok"}` a través de VirtualBox y Nginx. En la universidad se verificó previamente la página de Nginx desde dos dispositivos. La aplicación definitiva y Socket.IO quedan pendientes.
- La configuración reproducible de la VM está en [README_VM.md](README_VM.md).

## Próximo paso

Revisar la estructura que ya existe en el repositorio. Identificar qué falta para una primera prueba que permita al docente crear una sala y a un jugador unirse desde otro navegador con un código. Para esa prueba, la sala puede vivir en memoria. Después agregar una pregunta, validar el tiempo y la respuesta en el servidor, y guardar el resultado en PostgreSQL.

## Instrucciones para la asistencia en VS Code

Lee este archivo, `README_VM.md` y el README principal. Revisa los archivos existentes antes de proponer cambios. Explica lo que encontraste y plantea el primer paso con una prueba concreta. Avanza despacio y explica cada cambio. El enunciado penaliza los proyectos generados con ayuda de IA. Limita la asistencia a lo que autorice el docente. Mantén las credenciales fuera del repositorio. El usuario hace los commits y pushes manualmente. Si los solicita, proporciona los comandos.
