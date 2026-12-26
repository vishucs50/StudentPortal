# Run from PowerShell. Close the tunnel with Ctrl+C.
param([switch]$ShowPassword)
$ErrorActionPreference = 'Stop'
$config = Get-Content -Raw (Join-Path $PSScriptRoot 'host.local.json') | ConvertFrom-Json
$sshOptions = @('-o','StrictHostKeyChecking=yes','-o','IdentitiesOnly=yes','-o','BatchMode=yes','-i',(Join-Path (Join-Path $HOME '.ssh') $config.key))
$target = $config.target
if ($ShowPassword) {
    ssh.exe @sshOptions $target 'sudo grep ^DEMO_PASSWORD= /opt/examshield/.env'
    exit $LASTEXITCODE
}
Write-Host 'Open http://localhost:3100 after SSH connects. Keep this window open.'
ssh.exe @sshOptions -N -o ExitOnForwardFailure=yes -o ServerAliveInterval=45 -L 127.0.0.1:3100:127.0.0.1:3100 -L '[::1]:3100:127.0.0.1:3100' $target
