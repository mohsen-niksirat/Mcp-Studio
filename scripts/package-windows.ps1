# Run with PowerShell 7 after pnpm build.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
Push-Location $root
try {
    $version = (Get-Content package.json -Raw | ConvertFrom-Json).version
    if ($env:GITHUB_REF_TYPE -eq 'tag' -and $env:GITHUB_REF_NAME -ne "v$version") {
        throw 'Tag differs from package version'
    }
    $temp = Join-Path ([IO.Path]::GetTempPath()) ("studio-" + [guid]::NewGuid())
    $stage = Join-Path $temp 'package'
    $check = Join-Path $temp 'extracted'
    $file = "MCP-Studio-v$version-windows-x64.zip"
    $zip = Join-Path $temp $file
    New-Item -ItemType Directory -Path "$stage/server","$stage/client","$stage/bin" | Out-Null
    Copy-Item README.md,LICENSE,CHANGELOG.md,package.json,docs,examples $stage -Recurse
    Copy-Item bin/mcp-studio.js "$stage/bin"
    Copy-Item server/package.json "$stage/server"
    Copy-Item client/dist "$stage/client" -Recurse
    pnpm --dir server exec esbuild src/index.ts src/sdk.ts src/mcp/mock-server.ts --bundle --platform=node --format=cjs --outbase=src "--outdir=$stage/server/dist"
    if ($LASTEXITCODE) { throw 'Backend bundle failed' }
    Push-Location desktop
    try {
        if ((go env GOARCH) -ne 'amd64') { throw 'Expected x64 Go toolchain' }
        go build -trimpath -ldflags "-H windowsgui -s -w" -o "$stage/MCP-Studio.exe" .
        if ($LASTEXITCODE) { throw 'Launcher build failed' }
    } finally { Pop-Location }

    Compress-Archive -Path "$stage/*" -DestinationPath $zip
    Expand-Archive -LiteralPath $zip -DestinationPath $check
    $process = Start-Process -FilePath "$check/MCP-Studio.exe" -ArgumentList '--smoke-test' -WorkingDirectory $temp -WindowStyle Hidden -Wait -PassThru
    if ($process.ExitCode -ne 0) { throw 'Extracted UI or API failed' }
    node "$check/bin/mcp-studio.js" run "$check/examples/calculator.json" --demo
    if ($LASTEXITCODE) { throw 'Packaged collection failed' }
    $hash = (Get-FileHash $zip -Algorithm SHA256).Hash.ToLowerInvariant()
    "$hash  $file" | Set-Content "$zip.sha256" -Encoding ascii
    New-Item -ItemType Directory -Path dist -Force | Out-Null
    Copy-Item $zip,"$zip.sha256" dist
    Write-Output "$file $hash"
} finally { Pop-Location }
