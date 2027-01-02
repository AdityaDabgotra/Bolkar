# CI-only provisioning on an ephemeral GitHub-hosted runner.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:BOLKAR_RUNNER -ne 'github-hosted' -or
    $env:RUNNER_OS -ne 'Windows' -or $env:RUNNER_ARCH -ne 'X64') {
    throw 'Expected the disposable GitHub-hosted x64 Windows runner'
}
Add-Type -AssemblyName System.Windows.Forms
foreach ($display in [System.Windows.Forms.Screen]::AllScreens) {
    Write-Output ("DISPLAY " + $display.Bounds.ToString())
}
if ([System.Windows.Forms.Screen]::AllScreens.Count -ge 2) { return }

$root = Join-Path $env:RUNNER_TEMP ('bolkar-displays-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null
$file = Join-Path $root 'lab.zip'
$uri = 'https://github.com/rustdesk-org/rdev/releases/download/usbmmidd_v2/usbmmidd_v2.zip'
Invoke-WebRequest -Uri $uri -OutFile $file -TimeoutSec 60
$expected = '629b51e9944762bae73948171c65d09a79595cf4c771a82ebc003fbba5b24f51'
if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $expected) {
    throw 'Unexpected display package digest'
}
$archive = [System.IO.Compression.ZipFile]::OpenRead($file)
try {
    foreach ($entry in $archive.Entries) {
        Write-Output ("LAB-FILE " + $entry.FullName)
        if ($entry.Name -match '^[a-z0-9_-]+\.(exe|inf|cat|dll|txt)$') {
            $path = Join-Path $root ([guid]::NewGuid().ToString('N') + '-' + $entry.Name)
            [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, $path)
            if ($entry.Name -match '\.(inf|txt)$') {
                Get-Content -LiteralPath $path | Where-Object { $_ -match 'usbmm|license|share|rights|use |dist[r]|copy|fee' } | ForEach-Object { Write-Output ('LAB-INF ' + $_) }
            } else {
                $sig = Get-AuthenticodeSignature -LiteralPath $path
                Write-Output ("LAB-SIGNER " + $sig.Status + ' ' + $sig.SignerCertificate.Subject)
            }
        }
    }
} finally {
    $archive.Dispose()
}
