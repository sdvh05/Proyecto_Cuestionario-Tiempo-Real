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

## Documentos de entrega

- [Informe técnico editable en Word](output/documentos/Informe_tecnico_cuestionario.docx): portada, arquitectura, configuración de la VM, ocho temas de investigación, pruebas, resultados y capturas comentadas.
- [Manual de administración en PDF](output/pdf/Manual_administracion_cuestionario.pdf): acceso SSH, servicios, despliegue, monitoreo, respaldos, restauración y diagnóstico.
- [Guía de estudio para la defensa](GUIA_DEFENSA.md): explicación rápida del stack, administración del servidor, comandos, evidencias y preguntas de repaso.

Los documentos reúnen las evidencias disponibles al 11 de diciembre de 2026. Distinguen la medición con tres jugadores de la proyección orientativa para diez y omiten la captura que mostraba una clave docente real. El informe en Word permite corregir el contenido antes de exportarlo a PDF.

## Desarrollo local

Ejecuta `npm ci` y `npm start`. Abre `http://127.0.0.1:3001/docente` y usa la clave temporal que imprime el servidor. Carga tus cuestionarios, crea uno de al menos diez preguntas y abre una sala. El jugador entra por `http://127.0.0.1:3001/jugador`.

En Windows, usa `npm.cmd` si PowerShell restringe la ejecución de `npm.ps1`. El modo local sin `PGDATABASE` conserva los cuestionarios y salas en memoria. En Ubuntu, el servicio usa PostgreSQL y conserva los cuestionarios y resultados. Los comandos de despliegue, cierre de sala, respaldo y restauración están en [README_VM.md](README_VM.md).

## Puntuación por rapidez

Cada respuesta correcta suma entre **750 y 1000 puntos**, según el tiempo que queda cuando el servidor la recibe:

```text
puntos = redondear(750 + 250 × tiempo_restante / tiempo_total)
```

Al inicio corresponde un máximo de 1000 puntos; a mitad del tiempo, 875; cerca del final, 750. Una respuesta incorrecta, ausente o fuera del plazo suma cero. El tiempo y los puntos los calcula el servidor. El puntaje queda fijado al responder y se revela al cerrar la pregunta con el mensaje `¡Respuesta correcta! +N puntos`. La clasificación y el podio acumulan esos puntos. Recargar, desconectarse o reintentar un guardado no vuelve a sumarlos. Cada nueva pregunta reinicia su puntaje individual y la mascota vuelve a su estado neutral.

Los resultados nuevos guardan también `puntosPregunta` en el JSON del historial. El esquema SQL se conserva y los resultados anteriores mantienen su puntuación original.

## Desconexión y recuperación de la partida

- El docente ve la lista de jugadores con su conexión y puntos tanto en la espera como durante las preguntas y la clasificación.
- Un jugador desconectado conserva su seudónimo, respuesta y puntos. La pregunta termina anticipadamente cuando todos los jugadores **conectados** han respondido. Si no queda ninguno conectado, termina con el temporizador original.
- Al recargar o recuperar la conexión, el navegador solicita automáticamente su sesión. Recupera la espera, la pregunta con el tiempo que realmente queda, o la clasificación y el podio. Una respuesta registrada continúa bloqueada.
- La desconexión del docente inicia una tolerancia de **120 segundos**, contados desde que Socket.IO detecta la desconexión. Las preguntas siguen con su tiempo original. Si vuelve dentro del plazo, recupera el control y se cancela ese vencimiento.
- Al vencer el plazo se intenta guardar la pregunta actual y se cierra la sala. Si falla ese guardado, se registra el error, se avisa a los jugadores y se libera la sala; los resultados ya guardados permanecen. El cierre voluntario conserva su comportamiento: si falla el guardado, permite reintentar.

El servidor genera un identificador interno por jugador y un token aleatorio de 32 bytes para cada sesión de jugador o docente. El ID del socket solo señala su conexión actual. El token docente es distinto de los tokens de los jugadores y no se publica en listas, clasificaciones ni historial. Conocer el código y un seudónimo no permite recuperar una sesión. Se rechazan seudónimos repetidos en la misma sala, incluso si su jugador está desconectado.

El navegador guarda `{ rol, codigo, token }` en `sessionStorage`, separado por rol y pestaña. La recuperación funciona en la misma pestaña y dirección de la aplicación; conserva el token al recargar y durante pérdidas de red. Cerrar la pestaña, borrar sus datos o cambiar de navegador/dirección puede perder esa sesión. Si dos conexiones presentan el mismo token, la más reciente recibe el control y la anterior deja la sala. Los tokens se eliminan del navegador al cerrar la sala o recibir una sesión inválida. No se almacena la clave docente.

Las salas y sesiones activas siguen viviendo en memoria: **reiniciar Node.js no recupera partidas activas**. PostgreSQL mantiene los cuestionarios y los resultados de las preguntas guardadas. Sin `PGDATABASE`, las partidas funcionan como demostración, pero los resultados no se guardan ni se pueden consultar en el historial.

### Configurar la tolerancia local

En PowerShell, desde la raíz de este repositorio:

```powershell
$env:TOLERANCIA_DOCENTE_SEGUNDOS = '120'
npm.cmd start
```

La variable admite un número mayor que cero y hasta 86400 segundos; si no existe, usa 120. Para probar el vencimiento más rápido puedes usar `10` antes de arrancar. Cambiarla requiere reiniciar el proceso; hazlo antes de abrir salas. Para volver al valor predeterminado, usa `Remove-Item Env:TOLERANCIA_DOCENTE_SEGUNDOS` en esa terminal. No hace falta modificar Nginx ni systemd.

## Pruebas locales

Con Node.js 24, desde la raíz del repositorio:

```powershell
npm.cmd ci
npm.cmd test
```

Las pruebas usan `node:test`, el cliente ya distribuido por Socket.IO y el WebSocket nativo de Node, sin dependencias adicionales. Arrancan un servidor aislado en un puerto libre, con una clave aleatoria y tolerancia de 1.5 segundos. No usan las credenciales ni la base del entorno. Las preguntas usadas para comprobar el temporizador duran cinco segundos.

Verificación del 8 de diciembre de 2026 en Windows con Node.js 24.11.0: **22 pruebas superadas, cero fallos**. También pasaron `node --check` para los tres archivos JavaScript modificados y `git diff --check`.

| Escenario solicitado | Evidencia local automatizada |
|---|---|
| 1. Estudiante sale antes de responder | Conserva su registro; los conectados pueden cerrar anticipadamente |
| 2. Estudiante sale después de responder | La respuesta y su puntaje se incluyen en el resultado |
| 3. Recarga durante la pregunta | Un nuevo socket con el token recupera la misma pregunta y menos tiempo restante |
| 4. Regreso después de terminar | Recupera clasificación, selección y resultado personal |
| 5. Segundo intento tras reconectar | El servidor rechaza cambiar la respuesta |
| 6. Desconexiones simultáneas | Sin jugadores conectados espera el temporizador; con conectados que respondieron cierra |
| 7. Recarga del docente | Transfiere control a un nuevo socket y revoca el anterior |
| 8. Pérdida temporal del docente | El reloj sigue; al regresar recibe la clasificación y se cancela el vencimiento |
| 9. Vencimiento de tolerancia | Intenta guardar, libera sala y rechaza los tokens antiguos |
| 10. Cierre voluntario | Guarda y permite crear otra sala; también prueba fallo de guardado y reintento tras recargar |
| 11. Cuestionario de diez preguntas | Completa diez rondas con reconexiones y verifica la suma de los puntos de cada respuesta |
| 12. Persistencia existente | Comprueba los diez datos entregados al guardado y el contrato SQL; **no verifica PostgreSQL real** |

Las pruebas también cubren recuperación en la espera y en una pregunta posterior, conexiones duplicadas, intentos de suplantación, guardado pendiente, errores de almacenamiento y las rutas HTTP. El guardado se sustituye por un registro de prueba en memoria; una prueba separada ejecuta `almacenamiento.js` con un `Pool` de prueba y revisa la consulta parametrizada e idempotente. Esto no demuestra escritura ni lectura en un servidor PostgreSQL.

En la revisión del 9 de diciembre de 2026 se repitieron las 22 pruebas sobre la combinación del PR y el commit del operador. También se verificó en Chrome la recarga del jugador después de responder, el bloqueo de la selección, la recuperación de la clasificación, la recarga del docente, el avance y el cierre.

Se completó además una partida de diez preguntas contra PostgreSQL 15 temporal, con reconexiones de jugador y docente, puntajes finales de 10 y 5, un registro por pregunta e historial recuperado después de reiniciar Node. Se comprobó que los tokens de sesión quedan excluidos del historial. Esta prueba adicional usó PostgreSQL real en Windows.

El 11 de diciembre se completó una prueba automática adicional por WEB_CASA, Nginx y PostgreSQL de la VM. Dos sesiones de jugador completaron diez preguntas con recuperación de selección, reconexión docente, respuestas únicas, clasificación guardada y cierre de la sala técnica `371483`.

El 11 de diciembre de 2026, la puntuación por rapidez superó **25 pruebas locales**: las 22 existentes adaptadas a la nueva escala de 750 a 1000 y tres escenarios adicionales. Se comprobaron los valores exactos de 1000, 938, 875, 813 y 750, la normalización para preguntas de cinco y diez segundos, los ceros por error o ausencia, el rechazo al vencer el plazo, los intentos de enviar puntajes desde el cliente y la conservación exacta del puntaje tras reconectar y reintentar un guardado.

También se completaron diez preguntas en Chrome con dos jugadores: mensaje de puntos por respuesta, clasificación y podio acumulados, recuperación del puntaje al recargar, mascota feliz/triste y neutral entre preguntas, botón de inicio debajo del código y ausencia de desbordamiento horizontal a 320 y 390 píxeles. Esta comprobación usó un servidor local aislado sin PostgreSQL.

El 11 de diciembre, una prueba adicional contra la VM completó diez preguntas con tres clientes Socket.IO en la sala técnica `134893`. Verificó salidas antes y después de responder, cierre del transporte, recuperación con la misma selección y puntos, rechazo del segundo intento, tiempo original cuando todos salen, recuperación del docente e historial real en PostgreSQL. Otra sala técnica, `772933`, verificó el cierre tras 120000 ms sin docente, las sesiones invalidadas y el resultado guardado. Ambas quedaron cerradas. La evidencia está en [el registro de desconexión](evidencias/desconexion-vm-20261211.json). Se comprobaron además las rutas de la interfaz actualizada. El usuario confirmó el funcionamiento de los permisos del operador y aportó [el monitoreo de tres jugadores](evidencias/monitoreo-tres-jugadores-20261211.log), analizado en `README_VM.md`.

**Pendiente para la entrega:** competencia con diez dispositivos o sesiones cliente independientes y sus evidencias, revisión final del informe y el manual ya preparados, video y entrega reproducible. El PDF excluye diez pestañas de un mismo navegador. Las pruebas automatizadas contra la VM verifican el cierre de sockets; la prueba física de cortar el Wi-Fi de un teléfono queda fuera de ese registro. Las 25 pruebas de `npm test` usan almacenamiento de prueba; las salas técnicas anteriores sí usaron PostgreSQL real. Los puntajes de 10 y 5 documentados en pruebas anteriores corresponden a la escala anterior.

### Comprobación manual en navegador

1. Ejecuta `npm.cmd start`, abre `/docente`, usa la clave temporal y crea un cuestionario de diez preguntas. Usa 30–60 segundos por pregunta para tener tiempo de comprobar las recargas. Abre `/jugador` en dos pestañas independientes y únelas con seudónimos diferentes.
2. Inicia la pregunta. Desconecta la red de una pestaña de jugador desde las herramientas del navegador; espera a que el docente la marque **Desconectado**. Responde desde la otra: debe aparecer la clasificación. Repite después de que el jugador que sale ya haya respondido y comprueba su puntaje.
3. En otra pregunta, pulsa F5 en un jugador antes de responder: debe regresar sin pedir código ni nombre y con menos tiempo. Responde, vuelve a recargar y verifica que conserva la opción elegida y no habilita otra respuesta. Mantén al otro jugador sin responder para que la pregunta siga abierta.
4. Deja desconectado un jugador hasta la clasificación y reconéctalo. Comprueba su selección y puntos. Avanza a otra pregunta y verifica que puede responder normalmente. Repite desconectando a todos sin responder: la pregunta debe esperar su tiempo original.
5. Pulsa F5 en el docente durante la espera, una pregunta y la clasificación. Debe conservar el código, la lista y los controles correspondientes. Repite perdiendo temporalmente su red: los jugadores deben continuar y el docente debe recuperar el estado actual al volver dentro de la tolerancia.
6. Para comprobar el vencimiento, desconecta al docente y espera más que la tolerancia desde que el servidor detecta su salida. Los jugadores deben volver al ingreso con el motivo del cierre. Al regresar, el docente debe recibir sesión no disponible. Puedes preparar previamente un servidor con tolerancia de diez segundos para acortar la prueba.
7. Crea otra sala y usa **Cerrar sala**, confirma y verifica que todos vuelven al ingreso. Comprueba también el cierre desde la espera y la clasificación. Completa después las diez preguntas para revisar el podio y la puntuación acumulada.
8. En un entorno de prueba con PostgreSQL configurado, consulta los resultados por código, compara respuestas y puntos, y repite después de reiniciar Node. Se espera recuperar el historial, no la sala activa. Sigue los pendientes de [README_VM.md](README_VM.md) para la verificación en Ubuntu.

## Archivos de esta mejora

- `server.js`: identidades y tokens de sesión, control exclusivo por conexión, estado de jugadores, reconstrucción de la vista, cierre anticipado y vencimiento del docente. Exporta el arranque para las pruebas; `npm start` mantiene el arranque habitual.
- `public/conexion.js`: sesión por pestaña, reconexión automática, selección y reloj restaurados, estados de jugadores y controles bloqueados mientras se recupera la sesión.
- `public/cuestionario.js`: mantiene oculto el editor cuando ya existe una sesión de sala.
- `public/index.html`: ubica la lista de participantes fuera del vestíbulo para verla durante toda la partida, conservando los estilos existentes.
- `package.json` y `test/`: comando y pruebas de integración, permisos y contrato del almacenamiento.
- `README.md`, `README_VM.md` y `CONTEXTO_PROYECTO.md`: comportamiento, pruebas y pendientes de despliegue.

`almacenamiento.js`, el esquema PostgreSQL, las dependencias y los archivos de despliegue permanecen sin cambios.
