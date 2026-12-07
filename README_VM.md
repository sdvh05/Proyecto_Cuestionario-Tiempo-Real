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

- Desplegar el código del repositorio con Socket.IO detrás de Nginx y un servicio `systemd` ejecutado por un usuario sin privilegios. Verificar el arranque tras reiniciar.
- Definir una IP estable para la demo, revisar firewall y permisos, y comprobar SSH desde otra computadora autorizada. La regla SSH actual está limitada al anfitrión Windows.
- Probar un respaldo y su restauración, verificar la persistencia y completar la prueba con diez clientes independientes en la red de la universidad.

[ISO oficial de Ubuntu Server](https://releases.ubuntu.com/24.04/)
