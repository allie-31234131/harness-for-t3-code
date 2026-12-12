$ErrorActionPreference = 'Stop'
$iscc = Join-Path $env:LOCALAPPDATA 'Programs\Inno Setup 6\ISCC.exe'
$base = 'https://nodejs.org/dist'
$response = Invoke-WebRequest -UseBasicParsing "$base/latest-v22.x/SHASUMS256.txt"
$sums = [Text.Encoding]::ASCII.GetString($response.RawContentStream.ToArray())
$defines = foreach ($arch in 'x64','arm64') {
    $entry = [regex]::Matches($sums, "(?m)^([a-f0-9]{64}) +node-(v22\.\d+\.\d+)-$arch\.msi\s*$")
    if ($entry.Count -ne 1) { throw "Expected one Node 22 $arch MSI checksum" }
    $version = $entry[0].Groups[2].Value
    if ($pinned -and $pinned -ne $version) { throw 'Inconsistent Node versions' }
    $pinned = $version
    Write-Host "Pinning Node $version for $arch"
    "/DUrl$arch=$base/$version/node-$version-$arch.msi"
    "/DHash$arch=$($entry[0].Groups[1].Value)"
}
& $iscc @defines "$PSScriptRoot\harness.iss"
if ($LASTEXITCODE) { throw "ISCC failed ($LASTEXITCODE)" }
