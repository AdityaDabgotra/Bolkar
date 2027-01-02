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
    New-Item -ItemType Directory -Path (Join-Path $root 'x64') | Out-Null
    foreach ($name in 'usbmmidd.cat', 'usbmmIdd.inf', 'x64/usbmmIdd.dll', 'License.txt') {
        $entry = $archive.GetEntry('usbmmidd_v2/' + $name)
        if (-not $entry -or $entry.Length -gt 32MB) { throw 'Missing or oversized lab file' }
        [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $root $name))
    }
} finally {
    $archive.Dispose()
}
foreach ($name in 'usbmmidd.cat', 'x64/usbmmIdd.dll') {
    $catalog = Get-AuthenticodeSignature -LiteralPath (Join-Path $root $name)
    Write-Output ("LAB-SIGNER " + $catalog.Status + ' ' + $catalog.SignerCertificate.Subject)
    if ($catalog.Status -ne 'Valid' -or $catalog.SignerCertificate.Subject -notmatch '^CN=Microsoft Windows Hardware Compatibility Publisher, O=Microsoft Corporation,') {
        throw 'Untrusted hardware component'
    }
}
$env:BOLKAR_DISPLAY = & .\native\Observe.Tests\bin\Release\net10.0-windows10.0.19041.0\Observe.Tests.exe --register-display
if ($LASTEXITCODE -ne 0 -or -not $env:BOLKAR_DISPLAY) { throw 'Test device registration failed' }
Write-Output ("LAB-DEVICE " + $env:BOLKAR_DISPLAY)
# The inbox PnP utility verifies catalog membership and the Windows driver policy.
& (Join-Path $env:SystemRoot 'System32\pnputil.exe') /add-driver (Join-Path $root 'usbmmIdd.inf') /install
if ($LASTEXITCODE -ne 0) { throw 'Display package could not be staged' }
