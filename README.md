# Proyecto_Cuestionario-Tiempo-Real
Sistemas Operativos 2

- Jorge Luis Aguirre
- Steve Valladares


## Configuración de la máquina virtual

El servidor del cuestionario se instala en Oracle VirtualBox. La máquina virtual se llama `Server_Kahoot`.

| Parámetro | Configuración |
|---|---|
| Sistema operativo | Ubuntu Server 24.04.3 LTS (64 bits) |
| Imagen ISO | `ubuntu-24.04.3-live-server-amd64.iso` |
| Memoria RAM | 4096 MB |
| Procesadores virtuales | 2 |
| Disco virtual | 30 GB |
| EFI | Desactivado |
| Instalación desatendida | Desactivada |
| Red | Adaptador 1 habilitado en modo Adaptador puente |
| Tarjeta física seleccionada | RZ616 Wi-Fi 6E 160MHz |
| Configuración inicial de IP | DHCP durante la instalación |

Si se monta la VM en otro equipo, seleccionar en VirtualBox la tarjeta Wi-Fi o Ethernet que ese equipo utiliza para conectarse a la red.

### Instalación de Ubuntu Server

1. Iniciar la VM desde la ISO y seleccionar **Try or Install Ubuntu Server**.
2. Elegir **Ubuntu Server** y verificar que la interfaz obtenga una dirección IPv4 por DHCP.
3. Seleccionar el disco virtual de 30 GB para la instalación.
4. Crear el usuario administrador. El nombre de host propuesto es `cuestionario-srv`.
5. Marcar **Install OpenSSH server**.
6. Reiniciar la VM al finalizar y retirar la ISO si el instalador lo solicita.

### Verificación de red y SSH

En la terminal de Ubuntu, comprobar la versión instalada y la IP asignada:

```bash
cat /etc/os-release
hostname -I
```

Desde PowerShell en otra computadora de la misma red, comprobar el acceso por SSH. Sustituir `USUARIO` e `IP_DE_LA_VM` por los valores de la instalación:

```powershell
ssh USUARIO@IP_DE_LA_VM
```

Queda pendiente comprobar el acceso SSH y asignar una IP estable para la demostración. Si se usa una reserva DHCP, verificar que la VM conserve la IP después de reiniciar.

[Imagen oficial de Ubuntu Server 24.04 LTS](https://releases.ubuntu.com/24.04/)
