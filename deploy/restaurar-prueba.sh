#!/usr/bin/env bash
set -euo pipefail
if [[ "$EUID" -ne 0 || "$#" -ne 1 ]]; then
    echo "Ejecuta con sudo: $0 /var/backups/cuestionario/archivo.dump" >&2
    exit 1
fi
archivo=$(realpath -e -- "$1")
if [[ ! -f "$archivo" || ! -r "$archivo" ]]; then
    echo 'El respaldo debe ser un archivo legible.' >&2
    exit 1
fi
pg_restore --list "$archivo" > /dev/null
base="cuestionario_prueba_$(date -u +%Y%m%d_%H%M%S)_$$"
runuser -u postgres -- createdb -h /var/run/postgresql -p 5432 -U postgres --owner=cuestionario_app --template=template0 "$base"
echo "Base nueva de restauración: $base"
# La entrada se abre como root para leer los respaldos con permisos 600.
runuser -u postgres -- pg_restore -h /var/run/postgresql -p 5432 -U postgres --dbname="$base" \
    --single-transaction --exit-on-error --no-owner --no-privileges --role=cuestionario_app < "$archivo"
runuser -u postgres -- psql -X -v ON_ERROR_STOP=1 -h /var/run/postgresql -p 5432 -U postgres -d "$base" \
    -c 'SELECT count(*) AS cuestionarios FROM juego.cuestionarios; SELECT count(*) AS preguntas_terminadas FROM juego.partidas;'
echo "Restauración terminada. Puedes consultar los resultados con sudo -u postgres psql -d $base"
