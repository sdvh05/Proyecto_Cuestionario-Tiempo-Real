#!/usr/bin/env bash
set -euo pipefail
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
umask 077
if [[ "$EUID" -ne 0 ]]; then
    echo "Ejecuta con sudo: $0" >&2
    exit 1
fi
origen="$(dirname "$(readlink -f "$0")")/cuestionario-operador.sudoers"
destino=/etc/sudoers.d/cuestionario-operadores
visudo -c
visudo -cf "$origen"
if ! getent group cuestionario_operadores > /dev/null; then
    groupadd cuestionario_operadores
fi
if ! id cuestionario_operador > /dev/null 2>&1; then
    useradd --create-home --user-group --shell /bin/bash cuestionario_operador
fi
usermod -aG cuestionario_operadores cuestionario_operador

respaldo=$(mktemp)
trap 'rm -f -- "$respaldo"' EXIT
existia=false
if [[ -e "$destino" ]]; then
    cp -p "$destino" "$respaldo"
    existia=true
fi
install -o root -g root -m 440 "$origen" "$destino"
if ! visudo -c; then
    if [[ "$existia" == true ]]; then
        cp -p "$respaldo" "$destino"
    else
        rm -f -- "$destino"
    fi
    echo 'Se restauró la configuración anterior de permisos.' >&2
    exit 1
fi
id cuestionario_operador
sudo -l -U cuestionario_operador
echo 'Configura la contraseña del operador con sudo passwd cuestionario_operador.'
echo 'Después entra con su - cuestionario_operador para comprobar sus permisos.'
