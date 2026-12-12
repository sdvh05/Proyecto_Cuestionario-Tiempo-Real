# Guía rápida de estudio para la defensa

**Prioridad:** explicar el servidor, demostrar un comando e interpretar su resultado. Después, relacionar eso con el funcionamiento del juego.

## 1. Explicación del proyecto en un minuto

> Desarrollamos un cuestionario en tiempo real y lo desplegamos en un servidor Ubuntu dentro de VirtualBox. El docente crea una sala y los jugadores ingresan desde otros dispositivos. Nginx recibe las conexiones y las dirige a Node.js. Express atiende las rutas y Socket.IO comunica las preguntas, respuestas y resultados. El servidor valida el tiempo, calcula los puntos y guarda los resultados en PostgreSQL. Administramos Ubuntu mediante SSH, separamos las cuentas por función y limitamos los puertos con UFW. systemd mantiene la aplicación como servicio y la reinicia si falla. También comprobamos respaldos, restauración, desconexiones y consumo de recursos durante una partida.

## 2. El stack: qué hace cada pieza

| Pieza | Explicación corta para decir en voz alta |
|---|---|
| HTML, CSS y JavaScript | Construyen la pantalla y la interacción del navegador. |
| Node.js 24 | Ejecuta el JavaScript del servidor. |
| Express | Organiza las rutas web, como `/docente` y `/jugador`, y entrega los archivos de la interfaz. |
| Socket.IO | Intercambia eventos de la partida en tiempo real y permite volver a conectar. |
| PostgreSQL 16 | Guarda cuestionarios y resultados para consultarlos después. |
| `pg` | Es la biblioteca con la que Node consulta PostgreSQL. |
| Nginx | Es la entrada HTTP de Ubuntu y reenvía las conexiones a la aplicación. |
| Ubuntu Server | Administra procesos, usuarios, permisos, red y almacenamiento. |
| VirtualBox | Ejecuta Ubuntu como una máquina virtual dentro de la PC. |
| SSH, UFW y systemd | Permiten administrar a distancia, controlar puertos y supervisar servicios, respectivamente. |

**Idea para recordar:** navegador muestra, Node decide, PostgreSQL conserva y Ubuntu administra.

## 3. Recorrido de una conexión

```mermaid
flowchart LR
    A["PC o teléfono"] --> B["Windows:8082<br/>VirtualBox NAT"]
    B --> C["Ubuntu:80<br/>Nginx"]
    C --> D["127.0.0.1:3001<br/>Node, Express y Socket.IO"]
    D --> E["Socket Unix<br/>PostgreSQL"]
```

En casa, el docente entra por `http://192.168.3.120:8082/docente` y el jugador por `/jugador`, mientras esa siga siendo la IP de Windows.

| Acceso | Reenvío de Windows a Ubuntu |
|---|---|
| SSH | `127.0.0.1:2222` → `10.0.2.15:22` |
| WEB_CASA | `192.168.3.120:8082` → `10.0.2.15:80` |
| WEB, universidad | `IP de Windows:8080` → `10.0.2.15:80` |

**Cómo explicarlo:** usamos NAT porque el adaptador puente no obtuvo IPv4 en las pruebas. El reenvío permite llegar a los puertos de la VM desde Windows y, para la web, desde la red local. Al cambiar de Wi-Fi hay que comprobar la IP de Windows y actualizar la regla correspondiente.

`127.0.0.1` significa «este mismo equipo». En el teléfono apunta al teléfono; por eso el jugador utiliza la IP LAN de Windows.

## 4. Cómo manejamos el servidor: seis decisiones importantes

### 1. Instalamos una VM dedicada al servicio

Ubuntu Server 24.04 LTS, hostname `kahootserver`, 2 CPU virtuales, 4096 MB de RAM y disco de 30 GB. Instalación con raíz ext4, sin LVM. El desarrollo se realiza en VS Code; la aplicación de la demostración se ejecuta en Ubuntu.

### 2. Administramos Ubuntu mediante SSH

Desde PowerShell en la PC que aloja la VM:

```powershell
ssh -p 2222 sdvh31@127.0.0.1
```

Después de entrar, los comandos de Ubuntu se escriben en esa sesión. La regla SSH actual está limitada a la PC anfitriona.

### 3. Separamos usuarios y privilegios

| Identidad | Función |
|---|---|
| `sdvh31` | Administrador Linux con acceso a sudo. |
| `cuestionario_operador` | Gestiona únicamente el servicio y las operaciones expresamente autorizadas. |
| `cuestionario_app` | Ejecuta Node sin permisos sudo y accede a la base como rol de aplicación. |
| Docente y estudiante | Roles dentro del juego; no son cuentas administradoras de Linux. |

El operador puede reiniciar `cuestionario.service`, pero recibe un rechazo si intenta ejecutar `id` como root. **Esto demuestra permisos limitados a una tarea.**

### 4. Publicamos solo los puertos necesarios

UFW permite `22/tcp` para SSH y `80/tcp` para Nginx, con entrada denegada por defecto. Node escucha en `127.0.0.1:3001` y PostgreSQL se mantiene local. La aplicación usa un socket Unix y autenticación `peer`: PostgreSQL verifica la identidad local de `cuestionario_app`.

La clave docente está en `/etc/cuestionario.env`, propiedad de root y con permisos `600`: solo root puede leerla y escribirla. systemd la entrega al proceso como variable de entorno. No se debe mostrar su valor durante la defensa.

El laboratorio usa HTTP en la red local. Una publicación en Internet requeriría HTTPS.

### 5. Convertimos la aplicación en un servicio permanente

`cuestionario.service` define el usuario, la ruta del programa, las variables y el reinicio ante fallos. Lo habilitamos para el arranque de Ubuntu.

| Configuración real | Qué significa |
|---|---|
| `User=cuestionario_app` | El proceso se ejecuta sin privilegios administrativos. |
| `WorkingDirectory=/opt/cuestionario/actual` | Usa la versión activa instalada. |
| `Restart=on-failure` | systemd intenta recuperar el proceso si falla. |
| `RestartSec=5` | Espera cinco segundos antes del nuevo inicio. |
| `EnvironmentFile=/etc/cuestionario.env` | Carga la configuración privada. |

**Frase clave:** «Cerrar SSH no detiene el juego, porque systemd administra el proceso. Apagar la VM sí detiene el servidor».

Un `systemctl stop` es una parada administrativa y necesita un `start` posterior. El reinicio automático corresponde a fallos del proceso.

### 6. Preparamos actualización y recuperación

Desde PowerShell, situado en la raíz del repositorio, el administrador ejecuta:

```powershell
.\deploy\web-casa.ps1
```

El script copia una versión, instala dependencias y configura el servicio. `/opt/cuestionario/actual` apunta a la versión seleccionada. Si el nuevo código falla al arrancar, el procedimiento intenta regresar al anterior.

Los respaldos se crean con `pg_dump` y se verifican con `pg_restore`. La restauración de prueba crea una base nueva, para comprobar los datos conservando la base activa.

## 5. Comandos que debes reconocer e interpretar

Primero entra desde PowerShell:

```powershell
ssh -p 2222 sdvh31@127.0.0.1
```

Después, en Ubuntu:

| Comando | Qué debes señalar en la salida |
|---|---|
| `systemctl status cuestionario.service --no-pager` | `active (running)`: proceso del juego funcionando. |
| `systemctl is-enabled cuestionario.service` | `enabled`: está habilitado para iniciar al arrancar Ubuntu. |
| `systemctl show cuestionario -p User -p MainPID -p NRestarts` | Usuario, PID e intentos de reinicio automático. |
| `sudo journalctl -u cuestionario.service -n 20 --no-pager` | Mensajes de inicio, errores y recuperación del servicio. |
| `sudo ss -tulnp` | Puertos en escucha y procesos asociados; revisar `22`, `80` y `127.0.0.1:3001`. |
| `sudo ufw status verbose` | Firewall activo, política por defecto y reglas autorizadas. |
| `ps aux` | Procesos, usuarios, PID y consumo de recursos. |
| `top` | Seguimiento del uso de CPU y memoria; salir con `q`. |
| `free -h` | Memoria disponible y uso de swap. |
| `df -h /` | Espacio usado y libre del disco raíz. |
| `ip -4 addr show enp0s3` | IPv4 de la interfaz de Ubuntu. |
| `ls -l /etc/cuestionario.env` | Propietario y permisos, sin mostrar la clave. |

**Forma de responder:** «Ejecuté este comando, observé este dato y significa esto para nuestro servidor».

Por ejemplo: «`active` y el PID muestran que Node está ejecutándose. `enabled` indica que el servicio está configurado para arrancar con Ubuntu».

## 6. Demostración corta del servidor: orden recomendado

1. **Entrar por SSH** con el comando de PowerShell anterior.
2. **Mostrar servicio y usuario:** ejecutar `systemctl status` y `systemctl show` de la tabla.
3. **Mostrar seguridad:** comprobar UFW y los permisos del archivo privado, sin leer su contenido.
4. **Jugar una pregunta** desde la PC y otro dispositivo; explicar el recorrido por Nginx y Node.
5. **Mostrar recursos:** usar `free -h`, `df -h /` y `ss`; relacionar las conexiones con la partida.
6. **Consultar el historial** de una partida terminada y explicar que PostgreSQL conserva los resultados.

Para demostrar el reinicio, termina primero las salas de usuarios. En una nueva terminal, entra por SSH desde PowerShell:

```powershell
ssh -p 2222 sdvh31@127.0.0.1
```

En Ubuntu, como administrador:

```bash
sudo /usr/bin/systemctl restart cuestionario.service
systemctl is-active cuestionario.service
```

El resultado esperado es `active`. Comprueba luego el historial desde la web. **Reiniciar Node pierde las salas activas; los resultados ya guardados permanecen.**

Las pruebas de SIGKILL y restauración tienen procedimientos completos en el manual. Practícalas en una sala de laboratorio antes de incluirlas en la demostración.

## 7. Evidencias reales que puedes mencionar

| Prueba | Resultado que podemos defender |
|---|---|
| Partida con tres jugadores | 60 muestras en 302 segundos, mismo PID y cero reinicios. |
| Recursos durante esa captura | RSS de Node de aproximadamente 73 MiB, CPU promedio del servicio de aproximadamente 0.10 % de un núcleo y swap sin uso. |
| Fallo controlado con SIGKILL | systemd inició un proceso nuevo cinco segundos después; el PID cambió de 1582 a 2069. |
| Reinicio de Ubuntu | Se volvió a abrir la web y se consultó el historial guardado. |
| Respaldo restaurado | Se recuperaron un cuestionario y once preguntas terminadas en una base de prueba. |
| Desconexiones contra la VM | Se conservaron identidad, selección y puntos; se rechazó el segundo intento después de volver. |
| Ausencia del docente | La sala técnica cerró tras 120 segundos, invalidó las sesiones y conservó el resultado. |

La estimación de aproximadamente `0.33 %` de CPU para diez jugadores es una proyección lineal bajo actividad equivalente. La medición real corresponde a tres jugadores; la prueba con diez sesiones independientes sigue pendiente según la especificación escrita.

`RSS` y `MemoryCurrent` usan contabilidad distinta. El total de conexiones TCP tampoco equivale al número de jugadores.

## 8. Los ocho temas de investigación en una frase

| Tema | Relación con nuestro servidor |
|---|---|
| Procesos e hilos | Node atiende eventos sin crear un proceso por jugador; el monitoreo mostró once hilos auxiliares y de ejecución en ese proceso. |
| Memoria | Las salas y jugadores ocupan RAM; PostgreSQL conserva el historial en almacenamiento persistente. |
| Planificación de CPU | Linux reparte las dos CPU virtuales entre los procesos e hilos listos para ejecutarse. |
| Sockets y protocolos | HTTP carga la interfaz y Socket.IO comunica los eventos; Nginx permite el paso de WebSocket. |
| Sistema de archivos | Código en `/opt`, configuración en `/etc`, respaldos en `/var/backups` y registros consultables con journalctl. |
| Seguridad | Usuarios separados, sudo restringido, archivo privado y firewall con puertos mínimos. |
| Concurrencia | Se acepta una respuesta por jugador y ronda; el cierre bloquea nuevos intentos y el UUID de la ronda con `ON CONFLICT` evita duplicar el registro al reintentar. |
| Disponibilidad | systemd recupera fallos del proceso; PostgreSQL y los respaldos permiten conservar y recuperar resultados. |

## 9. Preguntas probables y respuestas breves

**¿Por qué Nginx si ya tenemos Express?** Nginx recibe las conexiones externas y las reenvía a Node, que permanece escuchando localmente. También reenvía la comunicación WebSocket.

**¿Qué pasa si el jugador modifica el reloj o los puntos del navegador?** El servidor usa su propio plazo, valida la opción y calcula los puntos. El navegador no decide el puntaje.

**¿Cómo evitamos responder dos veces?** Comprobamos el jugador, la ronda y si ya existe una opción registrada antes de aceptar otra respuesta.

**¿Qué ocurre si un jugador se desconecta?** Conserva su identidad y respuesta en memoria. Puede recuperar la sesión desde la misma pestaña y dirección. El cierre anticipado considera a los conectados; si todos salen, espera el plazo original.

**¿Qué sucede si cerramos VS Code o SSH?** La VM y systemd siguen ejecutando el servicio. VS Code es el entorno de desarrollo.

**¿Qué diferencia hay entre reiniciar el servicio y restaurar?** Reiniciar vuelve a ejecutar Node. Restaurar recupera datos de un respaldo. Son acciones para problemas distintos.

**¿Dónde están los datos?** Las salas activas están en RAM de Node. Los cuestionarios y resultados terminados están en PostgreSQL. El esquema se llama `juego`.

**¿Cómo demostrarías privilegios mínimos?** Mostraría que Node corre como `cuestionario_app` sin sudo, y que el operador puede reiniciar el servicio pero no ejecutar cualquier comando como root.

## 10. Repaso final sin mirar

Intenta explicar estas cinco cosas con tus propias palabras:

1. El recorrido desde un teléfono hasta PostgreSQL.
2. Por qué el juego sigue funcionando después de cerrar SSH.
3. La diferencia entre administrador, operador, usuario de servicio y docente.
4. Qué se pierde y qué se conserva al reiniciar Node.
5. Un resultado real de monitoreo y qué significa.

**Material de apoyo:** [configuración de la VM](README_VM.md), [informe técnico editable](output/documentos/Informe_tecnico_cuestionario.docx), [manual de administración](output/pdf/Manual_administracion_cuestionario.pdf) y [evidencia de desconexión](evidencias/desconexion-vm-20261211.json).
