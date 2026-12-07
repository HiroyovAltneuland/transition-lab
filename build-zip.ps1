$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$pluginRoot = $PSScriptRoot
$pluginSource = [System.IO.File]::ReadAllText((Join-Path $pluginRoot 'transition-lab.php'))
$pluginVersion = [regex]::Match($pluginSource, 'Version:\s*([0-9.]+)').Groups[1].Value
if (-not $pluginVersion) { throw 'Missing plugin version' }
$releasePaths = @('transition-lab.php', 'README.md', 'LICENSE', 'THIRD-PARTY-LICENSES.txt', 'config/schema.json', 'build.cjs', 'check-text.cjs', 'swup-entry.js', 'package.json', 'package-lock.json')
foreach ($releaseFolder in @('assets', 'includes', 'src')) {
    $releasePaths += Get-ChildItem -LiteralPath (Join-Path $pluginRoot $releaseFolder) -File | ForEach-Object { $releaseFolder + '/' + $_.Name }
}
$releasePaths = @($releasePaths | Sort-Object -Unique)
foreach ($relativePath in $releasePaths) {
    if (-not (Test-Path -LiteralPath (Join-Path $pluginRoot $relativePath) -PathType Leaf)) { throw "Missing release file: $relativePath" }
}
$zipPath = Join-Path (Split-Path $pluginRoot -Parent) ('transition-lab-' + $pluginVersion + '.zip')
$zipStream = [System.IO.File]::Open($zipPath, [System.IO.FileMode]::Create)
$zipArchive = [System.IO.Compression.ZipArchive]::new($zipStream, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    foreach ($relativePath in $releasePaths) {
        $sourcePath = Join-Path $pluginRoot $relativePath
        $entryName = 'transition-lab/' + $relativePath.Replace('\', '/')
        $entry = $zipArchive.CreateEntry($entryName)
        $entry.LastWriteTime = [DateTimeOffset]::new(2000, 1, 1, 0, 0, 0, [TimeSpan]::Zero)
        $sourceStream = [System.IO.File]::OpenRead($sourcePath)
        $entryStream = $entry.Open()
        try { $sourceStream.CopyTo($entryStream) } finally { $sourceStream.Dispose(); $entryStream.Dispose() }
    }
} finally {
    $zipArchive.Dispose()
    $zipStream.Dispose()
}
$verification = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
try {
    $expectedNames = @($releasePaths | ForEach-Object { 'transition-lab/' + $_ })
    if (@(Compare-Object $expectedNames @($verification.Entries.FullName)).Count) { throw 'ZIP file list mismatch' }
    foreach ($entry in $verification.Entries) {
        if ($entry.FullName.Contains('\') -or $entry.Length -eq 0) { throw "Invalid ZIP entry: $($entry.FullName)" }
        $reader = $entry.Open()
        $buffer = [System.IO.MemoryStream]::new()
        try {
            $reader.CopyTo($buffer)
            $original = [System.IO.File]::ReadAllBytes((Join-Path $pluginRoot $entry.FullName.Substring('transition-lab/'.Length)))
            if ([Convert]::ToBase64String($buffer.ToArray()) -cne [Convert]::ToBase64String($original)) { throw "ZIP content mismatch: $($entry.FullName)" }
        } finally { $reader.Dispose(); $buffer.Dispose() }
    }
} finally { $verification.Dispose() }
Copy-Item -LiteralPath $zipPath -Destination (Join-Path (Split-Path $pluginRoot -Parent) 'transition-lab.zip') -Force
Write-Output $zipPath
