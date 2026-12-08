#!/usr/bin/env bash
set -euo pipefail
umask 077
if [[ "$EUID" -ne 0 ]]; then
    echo "Ejecuta con sudo: $0" >&2
    exit 1
fi
destino=/var/backups/cuestionario
install -d -m 700 "$destino"
temporal=$(mktemp "$destino/cuestionario-$(date -u +%Y%m%d_%H%M%S)-XXXXXX")
trap 'rm -f -- "$temporal"' EXIT
runuser -u postgres -- pg_dump -h /var/run/postgresql -p 5432 -U postgres -Fc -d cuestionario > "$temporal"
pg_restore --list "$temporal" > /dev/null
archivo="$temporal.dump"
mv -- "$temporal" "$archivo"
echo "Respaldo creado: $archivo"
echo 'Incluye la base cuestionario. Conserva también la configuración del servicio y la clave docente en un lugar privado.'
