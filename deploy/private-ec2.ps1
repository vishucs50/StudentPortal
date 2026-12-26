$ErrorActionPreference = 'Stop'
$config = Get-Content -Raw (Join-Path $PSScriptRoot 'host.local.json') | ConvertFrom-Json
$target = $config.target
$key = Join-Path (Join-Path $HOME '.ssh') $config.key
$options = @('-o','StrictHostKeyChecking=yes','-o','IdentitiesOnly=yes','-i',$key)
$tag = 'examshield-' + [guid]::NewGuid().ToString('N')
$archive = Join-Path $env:TEMP "$tag.tar.gz"
Push-Location (Join-Path $PSScriptRoot '..')
try {
    tar.exe -czf $archive app lib components prisma/schema.prisma prisma/seed.ts package.json package-lock.json next.config.mjs postcss.config.js tailwind.config.js tsconfig.json deploy/examshield.service deploy/private-install.sh
    if ($LASTEXITCODE) { throw 'Packaging failed' }
    scp.exe @options $archive "${target}:$tag.tar.gz"
    if ($LASTEXITCODE) { throw 'Upload failed' }
    ssh.exe @options $target "set -e; mkdir -m 700 $tag; tar -xzf $tag.tar.gz -C $tag; cd $tag; sed -i 's/\r$//' deploy/private-install.sh deploy/examshield.service; bash deploy/private-install.sh"
    if ($LASTEXITCODE) { throw 'Installation stopped. Inspect the output before retrying.' }
} finally {
    Pop-Location
}
