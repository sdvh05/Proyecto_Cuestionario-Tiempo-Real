#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
if [[ "$EUID" -ne 0 || "$#" -ne 0 ]]; then
    echo 'Ejecuta sudo /usr/local/sbin/cuestionario-activar' >&2
    exit 1
fi
exec 9>/run/lock/cuestionario-activar.lock
flock -x 9
version=$(readlink -f /opt/cuestionario/preparada)
anterior=$(readlink -f /opt/cuestionario/actual)
if [[ "$version" != /opt/cuestionario/cuestionario-web-* || ! -f "$version/server.js" || ! -f "$anterior/server.js" ]]; then
    echo 'Prepara una versión desde PowerShell antes de activarla.' >&2
    exit 1
fi
if [[ "$(stat -c %u /opt/cuestionario)" != 0 || "$(stat -c %u "$version")" != 0 ]]; then
    echo 'Las versiones deben estar instaladas por el administrador.' >&2
    exit 1
fi
if [[ -n "$(find /opt/cuestionario "$version" -maxdepth 0 -perm /022 -print)" ]]; then
    echo 'El directorio de versiones requiere permisos de escritura exclusivos de root.' >&2
    exit 1
fi
ln -sfnT "$version" /opt/cuestionario/actual
if systemctl restart cuestionario.service; then
    for intento in {1..15}; do
        if curl -fs -o /dev/null http://127.0.0.1:3001/docente && systemctl is-active --quiet cuestionario.service; then
            echo "Versión activada $version"
            exit 0
        fi
        sleep 1
    done
fi
ln -sfnT "$anterior" /opt/cuestionario/actual
systemctl restart cuestionario.service
echo 'La versión preparada falló. Se restauró la versión anterior.' >&2
exit 1
