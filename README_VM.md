# Máquina virtual del cuestionario

La aplicación ya se desplegó en Ubuntu y se comprobó el acceso desde la PC y el teléfono por WEB_CASA. Se ejecutó un respaldo y se recuperaron resultados en una base de pruebas en Ubuntu. Las pruebas de reinicio y concurrencia de la entrega siguen pendientes de evidencia en la VM.

| Parámetro | Configuración comprobada |
|---|---|
| VM y hostname | `Server_Kahoot` en VirtualBox, `kahootserver` en Ubuntu |
| Sistema operativo | Ubuntu Server 24.04.3 LTS de 64 bits |
| ISO | `ubuntu-24.04.3-live-server-amd64.iso` |
| Hardware | 2 CPU virtuales, 4096 MB de RAM y 30 GB de disco |
| Arranque e instalación | EFI desactivado, instalación manual |
| Almacenamiento | Raíz ext4 de casi 30 GB, sin LVM |
| Red | Adaptador 1 en NAT, `enp0s3` por DHCP, IP observada `10.0.2.15/24`, puerta de enlace `10.0.2.2` |
| Servicios | OpenSSH, Nginx y PostgreSQL 16.15 |
| Runtime | Node.js 24.23.0 en `/opt/node-v24.23.0-linux-x64`, npm 11.21.3 |
| Base de desarrollo | `cuestionario`, rol `cuestionario_app`, conexión local a `127.0.0.1` |

Se probó adaptador puente, pero la VM no recibió IPv4 por DHCP. Con NAT obtuvo IP, acceso a repositorios y conectividad mediante las reglas siguientes. Las IP Wi-Fi son direcciones de Windows observadas durante las pruebas. Al cambiar de red, comprueba la IPv4 del adaptador Wi-Fi con `ipconfig` y actualiza la IP anfitrión de la regla correspondiente si cambió.

| Regla TCP | IP y puerto anfitrión | IP y puerto invitado |
|---|---|---|
| `SSH` | `127.0.0.1:2222` | `10.0.2.15:22` |
| `WEB` (universidad, observada el 8 de diciembre de 2026) | `172.16.254.167:8080` | `10.0.2.15:80` |
| `WEB_CASA` | `192.168.3.120:8082` | `10.0.2.15:80` |

## Pruebas comprobadas

- Desde PowerShell, `ssh -p 2222 sdvh31@127.0.0.1` abrió una sesión en Ubuntu.
- En la universidad, Nginx mostró su página inicial desde Windows y un teléfono en el mismo Wi-Fi.
- En casa, Windows y el teléfono abrieron `http://192.168.3.120:8082/api/health` y recibieron `{"status":"ok","database":"ok"}`.
- El sitio `default` de Nginx reenvía `/api/health` a Express en `127.0.0.1:3000`. Express ejecuta `SELECT 1` en PostgreSQL. La prueba requiere que el proceso se ejecute manualmente en `~/prueba-express` y tenga las variables `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` y `PGPASSWORD` configuradas. La contraseña se introduce localmente.

## Pendientes de la entrega

- Verificar el arranque del servicio y consultar los resultados guardados después de reiniciar la VM.
- Definir una IP estable para la demo, revisar firewall y permisos, y comprobar SSH desde otra computadora autorizada. La regla SSH actual está limitada al anfitrión Windows.
- Comparar los resultados restaurados con el historial original, verificar la persistencia tras reiniciar y completar la prueba con diez clientes independientes en la red de la universidad.

[ISO oficial de Ubuntu Server](https://releases.ubuntu.com/24.04/)

## Servicio y resultados en WEB_CASA

1. Termina cualquier partida activa. Si el despliegue anterior sigue ejecutando Node en primer plano, pulsa Ctrl+C en esa terminal.
2. Desde PowerShell, en la raíz del repositorio, ejecuta `.\deploy\web-casa.ps1`. El instalador copia la aplicación a Ubuntu, prepara el esquema `juego` de la base `cuestionario` y habilita el servicio `cuestionario.service` para el arranque. Requiere el rol PostgreSQL existente `cuestionario_app` y autenticación local `peer` por socket Unix para la cuenta Linux del mismo nombre.
3. En Ubuntu, consulta la clave docente con `sudo cat /etc/cuestionario.env`. El instalador la genera una vez y el archivo es de lectura exclusiva para root. Puedes cerrar SSH después de instalar.
4. Abre `http://192.168.3.120:8082/docente` y crea una sala. Anota el código antes de jugar desde `/jugador`. Al cerrar la pregunta, el servidor guarda en PostgreSQL la pregunta utilizada, las opciones y la clasificación antes de mostrar el resultado.
5. Tras terminar la ronda, reinicia el servicio con `sudo systemctl restart cuestionario`. Abre de nuevo la vista docente, despliega **Consultar resultados anteriores** e introduce la clave y el código. Comprueba que se conservan los nombres y puntos. Para verificar el arranque automático, repite la consulta después de reiniciar Ubuntu.

Para inspeccionar la unidad usa `systemctl status cuestionario --no-pager`, `systemctl is-enabled cuestionario` y `sudo journalctl -u cuestionario -n 50 --no-pager`. La aplicación escucha en `127.0.0.1:3001`. Las salas abiertas viven en memoria. PostgreSQL conserva las rondas terminadas. En Windows, ejecutar Node sin `PGDATABASE` mantiene el modo de demostración en memoria.

### Crear y jugar cuestionarios

Actualiza Ubuntu ejecutando otra vez `.\deploy\web-casa.ps1` desde Windows. El esquema se actualiza conservando los resultados anteriores.

El mismo script sirve para las redes de casa y universidad. Nginx reconoce el acceso por dirección IPv4. En la universidad usa `http://172.16.254.167:8080/docente` y `/jugador` mientras esa sea la IP de Windows. Al cambiar de IP, actualiza la regla NAT `WEB` en VirtualBox. El puerto `8082` corresponde a `WEB_CASA`.

1. En la vista docente, introduce la clave y pulsa **Cargar mis cuestionarios**.
2. Abre **Crear cuestionario**, completa el título y al menos diez preguntas. Cada pregunta tiene cuatro opciones, una respuesta correcta y un tiempo de 5 a 300 segundos. Pulsa **Guardar cuestionario**.
3. Selecciona el cuestionario guardado y pulsa **Crear sala**. Cuando entren los jugadores, pulsa **Iniciar cuestionario**.
4. Tras cada pregunta se conserva la vista de las cuatro opciones y se destaca la correcta. La selección equivocada del jugador se marca en rojo suave. Se muestra la clasificación acumulada. Cada acierto suma un punto. El docente puede cerrar una pregunta antes de tiempo y pulsar **Siguiente pregunta** cuando aparezca la clasificación.
5. La última pregunta muestra un podio de hasta tres participantes y la clasificación completa. Los empates comparten puesto. El docente puede usar **Cerrar sala** al terminar. Los cuestionarios guardados y los resultados de cada pregunta quedan en PostgreSQL. Puedes recuperar los resultados por código en **Consultar resultados anteriores**. Las rondas anteriores de una sola pregunta siguen disponibles allí.

### Cerrar una sala

El docente dispone de **Cerrar sala** durante la espera, las preguntas y la clasificación. Tras confirmar, el servidor cierra y guarda la pregunta activa antes de liberar la sala. Si PostgreSQL falla, muestra un aviso y permite reintentar. Los jugadores vuelven al formulario de ingreso. Los resultados ya guardados se consultan por código. El docente puede crear otra sala desde la misma página.

La versión local actual conserva la sala durante 120 segundos desde que Socket.IO detecta la desconexión del docente. Una recarga o reconexión en la misma pestaña recupera su control y la vista actual; los temporizadores siguen funcionando. Si no regresa, se intenta guardar la pregunta abierta y se libera la sala. Ante un fallo de ese guardado se informa del error y se conservan los resultados ya guardados. Usa **Cerrar sala** para finalizar voluntariamente con posibilidad de reintentar el guardado. Este nuevo comportamiento todavía requiere despliegue y comprobación en Ubuntu.

El avance entre preguntas continúa siendo manual. El cierre anticipado considera solamente a los jugadores conectados y exige que al menos uno siga conectado; si todos salen, se respeta el temporizador original. Los desconectados conservan sus respuestas y puntos y pueden recuperar su sesión desde la misma pestaña. El docente ve el estado de conexión durante toda la partida.

### Pendientes de reconexión en Ubuntu

El 8 de diciembre de 2026 se ejecutaron 22 pruebas automatizadas locales en Windows, con resultado satisfactorio. Usaron sockets reales y almacenamiento de prueba en memoria; no se verificó PostgreSQL real ni se accedió a la VM. La comprobación visual en navegador sigue pendiente. Consulta la matriz y los pasos manuales en [README.md](README.md).

Después de revisar y desplegar los cambios con el procedimiento existente:

- Repetir las recargas de estudiante y docente, y las pérdidas de red, desde PC y teléfono a través de Nginx. Registrar el tiempo entre el corte de red y su detección por Socket.IO; la tolerancia empieza con esa detección.
- Completar diez preguntas con desconexiones antes y después de responder; comprobar estados, respuestas bloqueadas tras recargar, clasificación y podio.
- Mantener al docente desconectado más de 120 segundos y verificar el cierre, el rechazo de tokens antiguos y la conservación del historial. Confirmar que el botón **Cerrar sala** sigue guardando la pregunta actual.
- Con PostgreSQL disponible, comparar nombres, opciones y puntos del historial con los mostrados en la partida. Repetir la consulta después de reiniciar el servicio. No se espera recuperar una sala activa después de reiniciar Node.
- En un entorno de prueba, comprobar el aviso ante fallo de PostgreSQL y el reintento del cierre voluntario. Si la tolerancia vence durante el fallo, la última pregunta puede quedar sin guardar, pero los registros anteriores deben permanecer.
- Repetir la competencia con diez clientes independientes y las pruebas de recursos ya pendientes.

La tolerancia se configura con `TOLERANCIA_DOCENTE_SEGUNDOS` (120 si no se define, mayor que 0 y hasta 86400). Si necesitas cambiarla en Ubuntu, termina las salas, añade la variable a `/etc/cuestionario.env` mediante `sudoedit /etc/cuestionario.env` y reinicia el servicio. El archivo ya está cargado por la unidad existente; no hace falta cambiar Nginx, systemd ni los scripts. No copies su contenido ni la clave docente al repositorio. Las sesiones del navegador usan `sessionStorage`: una recarga las conserva, pero una pestaña nueva o un cambio de dirección no garantiza recuperarlas.

## Respaldo y restauración en Ubuntu

El 8 de diciembre de 2026, el usuario ejecutó ambos scripts en Ubuntu. La base restaurada `cuestionario_prueba_20261208_145409_1468` contiene un cuestionario y once preguntas terminadas. Una consulta recuperó las tres clasificaciones más recientes de la sala `989620`, con puntajes acumulados de 8, 7 y 6. Queda pendiente comparar esos resultados con el historial de la base original.

Los scripts se instalan en `/opt/cuestionario/actual` al ejecutar `.\deploy\web-casa.ps1`. Ejecútalos en la terminal SSH de Ubuntu.

1. Termina una partida y anota su código y clasificación.
2. Ejecuta `sudo /opt/cuestionario/actual/respaldar.sh`. Obtendrás la ruta del archivo `.dump` en `/var/backups/cuestionario`. La carpeta y los archivos tienen acceso restringido a root.
3. Ejecuta `sudo /opt/cuestionario/actual/restaurar-prueba.sh /var/backups/cuestionario/ARCHIVO.dump`, sustituyendo el nombre por la ruta que devolvió el respaldo. Se crea una base nueva con prefijo `cuestionario_prueba_` y se restaura el respaldo completo en una transacción.
4. El script muestra el nombre de la base y los conteos de cuestionarios y preguntas terminadas. Entra con `sudo -u postgres psql -d NOMBRE_BASE_PRUEBA` y ejecuta la consulta siguiente, sustituyendo el código.

```sql
SELECT codigo, finalizada, detalle->'resultados' AS clasificacion
FROM juego.partidas
WHERE codigo = '123456'
ORDER BY finalizada DESC;
```

Compara nombres y puntos con la partida anotada. Conserva la salida como evidencia. El respaldo incluye los datos de la base. Guarda también, de forma privada, `/etc/cuestionario.env`, la configuración de Nginx y la unidad de systemd para reconstruir el servidor completo.

## Pruebas de administración para la entrega

El 8 de diciembre de 2026, la salida aportada por el usuario confirmó que el servicio ejecuta como `cuestionario_app`, cuya cuenta pertenece a su grupo homónimo. Se comprobó `/etc/cuestionario.env` con propietario root y permisos 600, y la unidad systemd con propietario root y permisos 644. Falta demostrar el rechazo de una operación administrativa desde una cuenta sin privilegios.

Ejecuta estas comprobaciones en el laboratorio y registra el resultado real.

| Prueba | Comprobación |
|---|---|
| Servicio y registros | `systemctl status cuestionario --no-pager` y `sudo journalctl -u cuestionario -n 50 --no-pager` |
| Reinicio del servicio | Termina una pregunta, anota el código, ejecuta `sudo systemctl restart cuestionario` y recupera su clasificación en la web |
| Arranque de Ubuntu | Ejecuta `sudo reboot` con las partidas terminadas y comprueba el acceso y el historial tras arrancar |
| Fallo del proceso | Durante una prueba autorizada, ejecuta `sudo systemctl kill --signal=SIGKILL --kill-whom=main cuestionario` y comprueba que systemd lo vuelve a iniciar |
| Detener y recuperar | `sudo systemctl stop cuestionario`, comprueba el fallo de acceso y luego `sudo systemctl start cuestionario` |
| Procesos y conexiones | `ps aux`, `sudo ss -tnp` y `ss -tuln` durante la competencia |
| Recursos | `top`, `free -h` y `df -h` durante la competencia |
| Usuario del proceso | `systemctl show cuestionario -p User -p MainPID` y `ps -o user,pid,cmd -p PID`, sustituyendo el PID |

La prueba con diez participantes debe completar un cuestionario desde dispositivos o sesiones independientes. Documenta el uso de recursos, las conexiones y qué ocurre al desconectar un jugador. La preparación de estos scripts y comandos sigue requiriendo la ejecución y verificación en Ubuntu.

Las opciones de restauración y administración se pueden consultar en la [documentación de PostgreSQL 16](https://www.postgresql.org/docs/16/app-pgrestore.html) y el [manual de systemctl 255](https://www.freedesktop.org/software/systemd/man/255/systemctl.html).
