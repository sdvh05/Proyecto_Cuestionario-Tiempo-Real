#!/usr/bin/env bash
set -euo pipefail
umask 077
muestras=${1:-60}
intervalo=${2:-5}
if [[ "$#" -gt 2 || ! "$muestras" =~ ^[1-9][0-9]{0,2}$ || ! "$intervalo" =~ ^[1-9][0-9]?$ ]]; then
    echo "Uso: $0 [muestras de 1 a 720] [intervalo de 1 a 60 segundos]" >&2
    exit 1
fi
if (( muestras > 720 || intervalo > 60 )); then
    echo 'Las muestras admiten hasta 720 y el intervalo hasta 60 segundos.' >&2
    exit 1
fi
directorio=${MONITOREO_DIR:-"$HOME/cuestionario-evidencias"}
mkdir -p "$directorio"
archivo=$(mktemp "$directorio/monitoreo-$(date -u +%Y%m%d_%H%M%S)-XXXXXX.log")
echo "Registro de la prueba en $archivo"
{
    for ((muestra = 1; muestra <= muestras; muestra++)); do
        printf '\nMuestra %s de %s\n' "$muestra" "$muestras"
        date --iso-8601=seconds
        if estado=$(systemctl show cuestionario.service -p User -p MainPID -p ActiveState -p NRestarts -p MemoryCurrent -p CPUUsageNSec 2>&1); then
            printf '%s\n' "$estado"
            pid=$(printf '%s\n' "$estado" | sed -n 's/^MainPID=//p')
            if [[ "$pid" =~ ^[1-9][0-9]*$ ]]; then
                ps -p "$pid" -o user,pid,pcpu,pmem,rss,nlwp,etime,comm || echo 'El proceso cambió durante la muestra.'
            fi
        else
            printf 'No se pudo consultar el servicio. %s\n' "$estado"
        fi
        free -h
        df -h /
        echo 'Conexiones TCP establecidas en Nginx y Node'
        ss -Htn state established '( sport = :80 or sport = :3001 )'
        if (( muestra < muestras )); then
            sleep "$intervalo"
        fi
    done
} | tee "$archivo"
echo "Registro terminado en $archivo"
