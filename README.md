# Proyecto Cuestionario en Tiempo Real

Proyecto de Sistemas Operativos II. El docente crea una sala con un código
y los jugadores se unen desde sus navegadores para responder preguntas
en tiempo real.

## Integrantes

- Jorge Luis Aguirre
- Steve Valladares

## Stack

| Componente                  | Tecnología                                             |
| --------------------------- | ------------------------------------------------------ |
| Frontend                    | HTML, CSS y JavaScript                                 |
| Backend                     | Node.js 24 LTS y Express                               |
| Comunicación en tiempo real | Socket.IO                                              |
| Base de datos               | PostgreSQL 16 y `pg`                                   |
| Infraestructura             | Ubuntu Server 24.04 LTS en VirtualBox, Nginx y systemd |

## Máquina virtual

Consulta la [guía de configuración de la VM](README_VM.md) para ver la
configuración de red, las pruebas realizadas y los pendientes del despliegue.

El [contexto del proyecto](CONTEXTO_PROYECTO.md) resume el estado actual
y el siguiente paso de desarrollo.

## Desarrollo local

Ejecuta `npm ci` y `npm start`. Abre `http://127.0.0.1:3001/docente` y usa la clave temporal que imprime el servidor. Carga tus cuestionarios, crea uno de al menos diez preguntas y abre una sala. El jugador entra por `http://127.0.0.1:3001/jugador`.

En Windows, usa `npm.cmd` si PowerShell restringe la ejecución de `npm.ps1`. El modo local sin `PGDATABASE` conserva los cuestionarios y salas en memoria. En Ubuntu, el servicio usa PostgreSQL y conserva los cuestionarios y resultados. Los comandos de despliegue, cierre de sala, respaldo y restauración están en [README_VM.md](README_VM.md).
