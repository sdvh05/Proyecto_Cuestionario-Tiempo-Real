param([switch]$Preparar)
$ErrorActionPreference = 'Stop'
$destino = 'sdvh31@127.0.0.1'
$raiz = Split-Path -Parent $PSScriptRoot
$carpeta = 'cuestionario-web-' + [guid]::NewGuid().ToString('N')
Push-Location $raiz
try {
    ssh -p 2222 $destino "mkdir -m 700 $carpeta"
    if ($LASTEXITCODE -ne 0) { throw 'No se pudo preparar la carpeta en Ubuntu.' }
    scp -P 2222 -r server.js almacenamiento.js package.json package-lock.json public deploy/web-casa.sh deploy/web-casa.nginx deploy/esquema.sql deploy/cuestionario.service deploy/respaldar.sh deploy/restaurar-prueba.sh deploy/configurar-operador.sh deploy/cuestionario-operador.sudoers deploy/monitorear.sh deploy/activar-version.sh "${destino}:$carpeta/"
    if ($LASTEXITCODE -ne 0) { throw 'La copia a Ubuntu quedó incompleta.' }
    $opcion = ''
    if ($Preparar) { $opcion = '--preparar' }
    ssh -t -p 2222 $destino "cd $carpeta && sed -i 's/\r$//' web-casa.sh && bash web-casa.sh $opcion"
    if ($LASTEXITCODE -ne 0) { throw 'Revisa el error del despliegue en Ubuntu.' }
} finally {
    Pop-Location
}
