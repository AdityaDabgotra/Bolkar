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
$uri = 'https://github.com/VirtualDrivers/Virtual-Display-Driver/releases/download/26.12.3/VirtualDisplayDriver-x64.Driver.Only.zip'
Invoke-WebRequest -Uri $uri -OutFile $file -TimeoutSec 60
$expected = '9238068c6288e05445381e7bfb111d71e1a554d44f5f9293d5156d181c83c066'
if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $expected) {
    throw 'Unexpected display package digest'
}
$archive = [System.IO.Compression.ZipFile]::OpenRead($file)
try {
    foreach ($name in 'MttVDD.cat', 'MttVDD.inf', 'MttVDD.dll') {
        $entry = $archive.GetEntry($name)
        if (-not $entry -or $entry.Length -gt 32MB) { throw 'Missing or oversized lab file' }
        [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $root $name))
    }
} finally {
    $archive.Dispose()
}
$catalog = Get-AuthenticodeSignature -LiteralPath (Join-Path $root 'MttVDD.cat')
Write-Output ("LAB-SIGNER " + $catalog.Status + ' ' + $catalog.SignerCertificate.Subject)
if ($catalog.Status -ne 'Valid' -or $catalog.SignerCertificate.Subject -notmatch '^CN=Microsoft Windows Hardware Compatibility Publisher, O=Microsoft Corporation,') {
    throw 'Untrusted hardware catalog'
}
# The inbox PnP utility verifies catalog membership and the Windows driver policy.
& (Join-Path $env:SystemRoot 'System32\pnputil.exe') /add-driver (Join-Path $root 'MttVDD.inf')
if ($LASTEXITCODE -ne 0) { throw 'Display package could not be staged' }
