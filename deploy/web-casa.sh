#!/usr/bin/env bash
set -euo pipefail
if [[ "$#" -gt 1 || ( "$#" -eq 1 && "$1" != --preparar ) ]]; then
    echo 'Uso: bash web-casa.sh [--preparar]' >&2
    exit 1
fi
export PATH="/opt/node-v24.23.0-linux-x64/bin:$PATH"
for script in respaldar.sh restaurar-prueba.sh configurar-operador.sh monitorear.sh activar-version.sh cuestionario-operador.sudoers; do
    sed -i 's/\r$//' "$script"
done
npm ci --omit=dev
if ! systemctl is-active --quiet cuestionario.service && ss -Hltn 'sport = :3001' | grep -q .; then
    echo 'Finaliza las partidas y pulsa Ctrl+C en la terminal del despliegue anterior. Luego repite el despliegue.' >&2
    exit 1
fi

# Este sitio responde al acceso por IP desde las redes de casa y universidad.
sitio=/etc/nginx/conf.d/cuestionario-web-casa.conf
if ! sudo test -e "$sitio" || ! sudo diff -q --strip-trailing-cr "$sitio" web-casa.nginx > /dev/null; then
    respaldo_nginx=''
    if sudo test -e "$sitio"; then
        respaldo_nginx=$(sudo mktemp /etc/nginx/cuestionario-anterior.XXXXXX)
        sudo cp -p "$sitio" "$respaldo_nginx"
    fi
    sudo install -m 644 web-casa.nginx "$sitio"
    if ! sudo nginx -t || ! sudo systemctl reload nginx; then
        if [[ -n "$respaldo_nginx" ]]; then
            sudo cp -p "$respaldo_nginx" "$sitio"
        else
            sudo rm -- "$sitio"
        fi
        sudo nginx -t && sudo systemctl reload nginx
        exit 1
    fi
fi
sudo nginx -t
sudo systemctl reload nginx
if ! id cuestionario_app >/dev/null 2>&1; then
    sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin cuestionario_app
fi
sudo -u postgres psql -X -v ON_ERROR_STOP=1 -d cuestionario < esquema.sql
# Autenticación peer por socket Unix usando la identidad del servicio.
sudo -u cuestionario_app psql -X -w -h /var/run/postgresql -d cuestionario -c 'SELECT count(*) FROM juego.preguntas'

version="/opt/cuestionario/$(basename "$PWD")"
sudo install -d -m 755 "$version"
sudo cp -R server.js almacenamiento.js package*.json node_modules public "$version/"
sudo install -m 755 respaldar.sh restaurar-prueba.sh configurar-operador.sh monitorear.sh "$version/"
sudo install -m 644 cuestionario-operador.sudoers "$version/"
sudo install -o root -g root -m 755 activar-version.sh /usr/local/sbin/cuestionario-activar
sudo chmod -R a+rX "$version"
if ! sudo test -e /etc/cuestionario.env; then
    sudo bash -c 'set -eu; umask 077; clave=$(openssl rand -hex 16); printf "CLAVE_DOCENTE=%s\n" "$clave" > /etc/cuestionario.env'
fi
sudo install -m 644 cuestionario.service /etc/systemd/system/cuestionario.service
sudo systemctl daemon-reload
sudo systemctl enable cuestionario.service
if [[ "${1:-}" == --preparar ]]; then
    sudo ln -sfnT "$version" /opt/cuestionario/preparada
    echo 'Versión preparada. El operador puede activarla con sudo /usr/local/sbin/cuestionario-activar'
    exit 0
fi
anterior=$(readlink /opt/cuestionario/actual || true)
sudo ln -sfnT "$version" /opt/cuestionario/actual
if sudo systemctl restart cuestionario.service; then
    for intento in {1..15}; do
        if curl -fs -o /dev/null 'http://127.0.0.1:3001/docente' && systemctl is-active --quiet cuestionario.service; then
            echo 'Servicio disponible. Consulta tu clave con sudo cat /etc/cuestionario.env'
            exit 0
        fi
        sleep 1
    done
fi
sudo journalctl -u cuestionario.service --no-pager -n 20
if [[ -n "$anterior" && "$anterior" != "$version" ]]; then
    sudo ln -sfnT "$anterior" /opt/cuestionario/actual
    sudo systemctl restart cuestionario.service
    echo 'Se restauró la versión anterior.' >&2
fi
exit 1
