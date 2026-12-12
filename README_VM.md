# Máquina virtual del cuestionario

La aplicación ya se desplegó en Ubuntu y se comprobó el acceso desde la PC y el teléfono por WEB_CASA. Se ejecutó un respaldo y se recuperaron resultados en una base de pruebas en Ubuntu. El usuario confirmó el acceso al historial después de reiniciar Ubuntu. La prueba de concurrencia con diez participantes sigue pendiente de evidencia en la VM.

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

- Conservar las evidencias de arranque y consulta del historial después del reinicio de la VM, comprobados por el usuario.
- Definir una IP estable para la demo, completar las pruebas del perfil operador y comprobar SSH desde otra computadora autorizada. La regla SSH actual está limitada al anfitrión Windows.
- Completar la prueba con diez clientes independientes en la red de la universidad.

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
4. Tras cada pregunta se conserva la vista de las cuatro opciones y se destaca la correcta. La selección equivocada del jugador se marca en rojo suave. Se muestra la clasificación acumulada. Cada acierto suma entre 750 y 1000 puntos según la rapidez. El docente puede cerrar una pregunta antes de tiempo y pulsar **Siguiente pregunta** cuando aparezca la clasificación.
5. La última pregunta muestra un podio de hasta tres participantes y la clasificación completa. Los empates comparten puesto. El docente puede usar **Cerrar sala** al terminar. Los cuestionarios guardados y los resultados de cada pregunta quedan en PostgreSQL. Puedes recuperar los resultados por código en **Consultar resultados anteriores**. Las rondas anteriores de una sola pregunta siguen disponibles allí.

### Actualizar la mascota y el puntaje por rapidez

La versión local del 11 de diciembre de 2026 incluye una mascota, el botón de inicio debajo del código y aciertos de 750 a 1000 puntos según el tiempo restante al recibir la respuesta. El servidor calcula y fija los puntos; error o ausencia suman cero. La clasificación y el podio muestran los acumulados. El historial anterior conserva sus valores originales. No requiere cambios de configuración ni migraciones SQL.

Para futuras actualizaciones, termina las partidas abiertas y ejecuta `.\deploy\web-casa.ps1` desde PowerShell en la raíz del proyecto. Después recarga las páginas y crea una sala nueva. Con tres jugadores, responde correctamente desde uno al principio y desde otro unos segundos después; el primero debe ganar más puntos. Responde incorrectamente desde el tercero: debe sumar cero. Al revelar, comprueba el mensaje `+N puntos`, la mascota y los colores; avanza manualmente y verifica su estado neutral. Completa el cuestionario para revisar los totales y el podio. Consulta luego el historial por código para comparar los puntajes guardados. Las 25 pruebas locales ya pasaron. La VM sirve la interfaz actualizada y una prueba posterior con tres clientes verificó puntos e historial real; los estados visuales se comprobaron localmente en Chrome.

### Cerrar una sala

El docente dispone de **Cerrar sala** durante la espera, las preguntas y la clasificación. Tras confirmar, el servidor cierra y guarda la pregunta activa antes de liberar la sala. Si PostgreSQL falla, muestra un aviso y permite reintentar. Los jugadores vuelven al formulario de ingreso. Los resultados ya guardados se consultan por código. El docente puede crear otra sala desde la misma página.

La versión local actual conserva la sala durante 120 segundos desde que Socket.IO detecta la desconexión del docente. Una recarga o reconexión en la misma pestaña recupera su control y la vista actual; los temporizadores siguen funcionando. Si no regresa, se intenta guardar la pregunta abierta y se libera la sala. Ante un fallo de ese guardado se informa del error y se conservan los resultados ya guardados. Usa **Cerrar sala** para finalizar voluntariamente con posibilidad de reintentar el guardado. Este nuevo comportamiento todavía requiere despliegue y comprobación en Ubuntu.

El avance entre preguntas continúa siendo manual. El cierre anticipado considera solamente a los jugadores conectados y exige que al menos uno siga conectado; si todos salen, se respeta el temporizador original. Los desconectados conservan sus respuestas y puntos y pueden recuperar su sesión desde la misma pestaña. El docente ve el estado de conexión durante toda la partida.

### Pendientes de reconexión en Ubuntu

Las 22 pruebas automatizadas iniciales usaron sockets reales y almacenamiento de prueba. En la revisión del 9 de diciembre de 2026 se repitieron sobre la integración con main y pasaron. Se verificaron en Chrome las recargas de jugador y docente, la selección bloqueada, la clasificación, el avance y el cierre. Se completaron diez preguntas contra PostgreSQL 15 temporal en Windows con reconexiones, puntajes de 10 y 5 e historial recuperado después de reiniciar Node.

El 11 de diciembre de 2026 se reactivó la regla WEB_CASA y se comprobó el acceso por `http://192.168.3.120:8082`. Una prueba automática con dos sesiones WebSocket completó diez preguntas en la VM a través de Nginx. La sala técnica `371483` conserva diez registros en PostgreSQL y la clasificación final de Prueba tecnica A y Prueba tecnica B con 2 puntos cada uno. Se verificaron la recuperación de selección y control docente, el rechazo de una segunda respuesta, el regreso de un jugador desconectado, el cierre anticipado, la clasificación, el cierre de sala y la invalidación de su sesión.

Posteriormente, el 11 de diciembre por la noche en Honduras, se completó otra partida técnica de diez preguntas con tres clientes Socket.IO contra WEB_CASA, Nginx y PostgreSQL. La sala `134893` verificó salidas antes y después de responder, corte de transporte, recuperación de selección y puntos, rechazo del segundo intento, reloj original, cierre anticipado y recuperación docente. Los diez registros conservan la clasificación final de Tecnica A (8989), Tecnica B (7985) y Tecnica C (6985). La sala `772933` verificó el vencimiento real del docente a los 120000 ms, el cierre, la invalidación de sesiones y el historial conservado. Ambas salas quedaron cerradas. El cuestionario técnico y sus registros permanecen en la base como evidencia. El registro sin credenciales está en [la prueba de desconexión](evidencias/desconexion-vm-20261211.json).

La prueba automatizada cerró conexiones Socket.IO, incluyendo su transporte WebSocket. El corte físico del Wi-Fi del teléfono queda fuera de su alcance. La competencia con diez clientes independientes sigue pendiente. Consulta la matriz y los pasos manuales en [README.md](README.md).

Después de revisar y desplegar los cambios con el procedimiento existente:

- Repetir las recargas de estudiante y docente, y las pérdidas de red, desde PC y teléfono a través de Nginx. Registrar el tiempo entre el corte de red y su detección por Socket.IO; la tolerancia empieza con esa detección.
- Completar diez preguntas con desconexiones antes y después de responder; comprobar estados, respuestas bloqueadas tras recargar, clasificación y podio.
- Mantener al docente desconectado más de 120 segundos y verificar el cierre, el rechazo de tokens antiguos y la conservación del historial. Confirmar que el botón **Cerrar sala** sigue guardando la pregunta actual.
- Con PostgreSQL disponible, comparar nombres, opciones y puntos del historial con los mostrados en la partida. Repetir la consulta después de reiniciar el servicio. No se espera recuperar una sala activa después de reiniciar Node.
- En un entorno de prueba, comprobar el aviso ante fallo de PostgreSQL y el reintento del cierre voluntario. Si la tolerancia vence durante el fallo, la última pregunta puede quedar sin guardar, pero los registros anteriores deben permanecer.
- Repetir la competencia con diez clientes independientes y las pruebas de recursos ya pendientes.

La tolerancia se configura con `TOLERANCIA_DOCENTE_SEGUNDOS` (120 si no se define, mayor que 0 y hasta 86400). Si necesitas cambiarla en Ubuntu, termina las salas, añade la variable a `/etc/cuestionario.env` mediante `sudoedit /etc/cuestionario.env` y reinicia el servicio. El archivo ya está cargado por la unidad existente; no hace falta cambiar Nginx, systemd ni los scripts. No copies su contenido ni la clave docente al repositorio. Las sesiones del navegador usan `sessionStorage`: una recarga las conserva, pero una pestaña nueva o un cambio de dirección no garantiza recuperarlas.

## Respaldo y restauración en Ubuntu

El 8 de diciembre de 2026, el usuario ejecutó ambos scripts en Ubuntu. La base restaurada `cuestionario_prueba_20261208_145409_1468` contiene un cuestionario y once preguntas terminadas. Una consulta recuperó las tres clasificaciones más recientes de la sala `989620`, con puntajes acumulados de 8, 7 y 6. Después de la prueba de fallo del proceso, se consultó el historial original mediante Socket.IO y se recuperaron las diez preguntas de esa sala. La última clasificación muestra a Eztib con 8 puntos, coincidiendo con la última clasificación consultada en la base restaurada.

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

## Perfil operador

El usuario confirmó en Ubuntu la creación de `cuestionario_operador`, su pertenencia a `cuestionario_operadores`, la configuración de su contraseña y la lista de comandos sudo prevista. También confirmó que los permisos funcionan; se registra como verificación manual del usuario. El procedimiento de instalación y comprobación es el siguiente.

1. Desde Windows, ejecuta `.\deploy\web-casa.ps1` para instalar las herramientas. Termina las partidas antes del despliegue.
2. En Ubuntu, usando la cuenta administradora `sdvh31`, ejecuta:

```bash
sudo /opt/cuestionario/actual/configurar-operador.sh
sudo passwd cuestionario_operador
sudo -l -U cuestionario_operador
```

El script crea la cuenta `cuestionario_operador` y el grupo `cuestionario_operadores`. Valida la política con visudo y la instala con propietario root y permisos 440. La contraseña se establece en Ubuntu. La lista de permisos debe mostrar el inicio, parada y reinicio de `cuestionario.service`, la lectura de sus últimos cincuenta registros y la activación de una versión preparada.

3. Entra como operador y prueba el reinicio con las partidas terminadas:

```bash
su - cuestionario_operador
id
sudo -l
sudo /usr/bin/systemctl restart cuestionario.service
systemctl is-active cuestionario.service
sudo /usr/bin/journalctl --no-pager -u cuestionario.service -n 50
sudo /usr/bin/id -u
```

El reinicio debe funcionar usando la contraseña del operador. El último comando debe ser rechazado porque la política concede únicamente las operaciones enumeradas. Registra ambos resultados y escribe `exit` para volver a la cuenta administradora.

### Despliegue por el operador

Desde PowerShell, la cuenta administradora puede preparar una versión con `.\deploy\web-casa.ps1 -Preparar`. Esto instala los archivos, aplica las actualizaciones del esquema y de Nginx y deja la nueva versión en `/opt/cuestionario/preparada`. La activación del código de Node queda a cargo del operador.

Con las partidas terminadas, entra en Ubuntu con `su - cuestionario_operador` y ejecuta:

```bash
sudo /usr/local/sbin/cuestionario-activar
systemctl status cuestionario.service --no-pager
```

La herramienta activa la versión preparada por el administrador, reinicia el servicio y comprueba la ruta docente. Si falla el arranque o la comprobación HTTP, vuelve a activar el código anterior. La política exige que el comando se ejecute sin argumentos. Las operaciones SQL y la configuración aplicadas al preparar la versión permanecen registradas en el despliegue.

## Monitoreo de la competencia

Después de desplegar las herramientas, ejecuta este comando en una terminal de Ubuntu:

```bash
/opt/cuestionario/actual/monitorear.sh 60 5
```

Toma sesenta muestras separadas por cinco segundos y muestra la ruta de un archivo de registro bajo `~/cuestionario-evidencias`. Puedes ejecutarlo desde la cuenta del operador. Durante la captura, crea una sala desde la PC, conecta diez participantes en dispositivos o sesiones independientes y completa el cuestionario. Aumenta las muestras si la partida dura más.

Cada muestra registra la fecha, el PID, el estado del servicio, los reinicios, el consumo acumulado de CPU y la memoria del servicio, además de los datos de `ps`, `free`, `df` y las conexiones TCP de Nginx y Node. El valor `%CPU` de ps es el promedio durante la vida del proceso. `RSS` se expresa en KiB y representa la memoria residente. `MemoryCurrent` corresponde al grupo de procesos del servicio. Las conexiones TCP incluyen docente, jugadores y solicitudes HTTP. Conserva también una captura o video con los diez participantes en la sala.

Compara una muestra antes de los ingresos con las obtenidas durante la competencia. Explica los cambios en memoria, CPU y conexiones. Registra la reacción a la desconexión de un jugador y conserva la clasificación final. La prueba real con diez participantes y la interpretación de su registro siguen pendientes.

El usuario aportó el registro completo de una partida rápida con tres jugadores. Sus 60 muestras cubren 302 segundos: del 11 de diciembre de 2026 a las 20:31:57 a las 20:36:59 en Honduras (el registro original usa UTC del 12 de diciembre). En todas las muestras, `ActiveState=active`, `MainPID=1271` y `NRestarts=0`. La memoria residente RSS del proceso pasó de 72.54 a 73.17 MiB; `MemoryCurrent` del servicio varió entre 24.85 y 25.45 MiB. Son métricas con contabilidad distinta. La diferencia de `CPUUsageNSec` fue de 300191000 ns: aproximadamente 0.30 segundos de CPU en 302 segundos, un 0.099 % de un núcleo en promedio durante la captura. `ps` mostró entre 0.1 y 0.2 % de CPU, promediado durante la vida del proceso. La VM mantuvo 3.4 GiB de memoria disponible, cero uso de swap y unos 20 GB libres en disco. No se observan reinicios ni saturación de recursos en esta captura.

El original se conserva en [el registro de tres jugadores](evidencias/monitoreo-tres-jugadores-20261211.log). Las conexiones TCP variaron entre 3 y 8 en el puerto 80 y entre 3 y 4 en el 3001; esas conexiones no equivalen al número de participantes. Esta evidencia corresponde a tres jugadores, según lo informado por el usuario. El PDF exige diez dispositivos o sesiones cliente independientes y excluye diez pestañas de un mismo navegador. Se pueden preparar perfiles o instancias de navegador aisladas, documentando en qué equipos se ejecutan; la prueba con diez sigue pendiente.

## Pruebas de administración para la entrega

El 8 de diciembre de 2026, la salida aportada por el usuario confirmó que el servicio ejecuta como `cuestionario_app`, cuya cuenta pertenece a su grupo homónimo. Se comprobó `/etc/cuestionario.env` con propietario root y permisos 600, y la unidad systemd con propietario root y permisos 644. La ejecución de `sudo -u cuestionario_app sudo -n /usr/bin/id -u` fue rechazada. La consulta administrativa `sudo -l -U cuestionario_app` confirmó que la cuenta carece de permisos para ejecutar sudo.

Ese día se confirmó UFW activo, registro en nivel bajo, entrada denegada por defecto y salida permitida. Las reglas mostradas permiten únicamente `22/tcp` y `80/tcp`, tanto en IPv4 como en IPv6. Después de activarlo, la vista docente y el inicio de conexión de Socket.IO respondieron con HTTP 200 por `http://172.16.254.167:8080` desde la PC. El usuario informó que también funcionan el acceso del teléfono y una segunda sesión SSH con el firewall activo.

También se confirmó la recuperación automática tras un fallo del proceso. Antes de enviar SIGKILL, el servicio tenía PID 1582 y `NRestarts=0`. Después mostró PID 2069, `NRestarts=1`, `ActiveState=active` y `SubState=running`. El registro aportado muestra el fallo a las 15:45:07 y el arranque del proceso nuevo a las 15:45:12. La vista docente y Socket.IO respondieron con HTTP 200 por WEB tras la recuperación. El historial de la sala `989620` conservó sus diez preguntas y la última clasificación de 8 puntos.

Después, el usuario confirmó que ejecutó `sudo reboot` y pudo abrir la vista docente y consultar el historial de la sala `989620`. Esta prueba confirma el arranque automático de la aplicación y la disponibilidad de los resultados guardados después de reiniciar Ubuntu.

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

La validación de la política del operador sigue las opciones de comprobación del [manual de visudo](https://www.sudo.ws/docs/man/visudo.man/).
