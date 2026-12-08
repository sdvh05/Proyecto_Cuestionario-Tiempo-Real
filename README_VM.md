# Máquina virtual del cuestionario

La VM de desarrollo está operativa. El despliegue final del cuestionario está pendiente.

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
| `WEB` (universidad) | `172.16.240.70:8080` | `10.0.2.15:80` |
| `WEB_CASA` | `192.168.3.120:8082` | `10.0.2.15:80` |

## Pruebas comprobadas

- Desde PowerShell, `ssh -p 2222 sdvh31@127.0.0.1` abrió una sesión en Ubuntu.
- En la universidad, Nginx mostró su página inicial desde Windows y un teléfono en el mismo Wi-Fi.
- En casa, Windows y el teléfono abrieron `http://192.168.3.120:8082/api/health` y recibieron `{"status":"ok","database":"ok"}`.
- El sitio `default` de Nginx reenvía `/api/health` a Express en `127.0.0.1:3000`. Express ejecuta `SELECT 1` en PostgreSQL. La prueba requiere que el proceso se ejecute manualmente en `~/prueba-express` y tenga las variables `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER` y `PGPASSWORD` configuradas. La contraseña se introduce localmente.

## Pendientes de la entrega

- Ejecutar el despliegue del servicio en la VM y verificar el arranque tras reiniciar.
- Definir una IP estable para la demo, revisar firewall y permisos, y comprobar SSH desde otra computadora autorizada. La regla SSH actual está limitada al anfitrión Windows.
- Probar un respaldo y su restauración, verificar la persistencia y completar la prueba con diez clientes independientes en la red de la universidad.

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

1. En la vista docente, introduce la clave y pulsa **Cargar mis cuestionarios**.
2. Abre **Crear cuestionario**, completa el título y al menos diez preguntas. Cada pregunta tiene cuatro opciones, una respuesta correcta y un tiempo de 5 a 300 segundos. Pulsa **Guardar cuestionario**.
3. Selecciona el cuestionario guardado y pulsa **Crear sala**. Cuando entren los jugadores, pulsa **Iniciar cuestionario**.
4. Tras cada pregunta se muestra la clasificación acumulada. Cada acierto suma un punto. El docente puede cerrar una pregunta antes de tiempo y pulsar **Siguiente pregunta** cuando aparezca la clasificación.
5. La última pregunta muestra la clasificación final. Los cuestionarios guardados y los resultados de cada pregunta quedan en PostgreSQL. Puedes recuperar los resultados por código en **Consultar resultados anteriores**. Las rondas anteriores de una sola pregunta siguen disponibles allí.
