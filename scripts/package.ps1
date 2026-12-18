$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$scriptDir   = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir     = Split-Path -Parent $scriptDir
$appDir      = Join-Path $rootDir 'app'
$desktopDir  = Join-Path $rootDir 'desktop'
$loaderDll   = Join-Path $desktopDir 'WebView2Loader.dll'
$iconFile    = Join-Path $appDir 'app.ico'
$cfgFile     = Join-Path $appDir 'config.js'
$kernelCs    = Join-Path $desktopDir 'HostKernel.cs'
$manifestXml = Join-Path $desktopDir 'app.manifest'
$cscPath     = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'

if (-not (Test-Path -LiteralPath $cscPath))   { throw ".NET Framework C# compiler not found: $cscPath" }
if (-not (Test-Path -LiteralPath $appDir))    { throw "App directory not found: $appDir" }
if (-not (Test-Path -LiteralPath $loaderDll)) { throw "WebView2Loader.dll not found: $loaderDll" }
if (-not (Test-Path -LiteralPath $kernelCs))  { throw "HostKernel.cs not found: $kernelCs" }

$version = '1.0.0'
if (Test-Path -LiteralPath $cfgFile) {
    $cfgText = [System.IO.File]::ReadAllText($cfgFile, [System.Text.Encoding]::UTF8)
    $m = [regex]::Match($cfgText, 'TOOL_VERSION\s*:\s*["'']([^"'']+)["'']')
    if ($m.Success -and $m.Groups[1].Value.Trim()) {
        $version = $m.Groups[1].Value.Trim()
    }
}
$verParts = ($version -replace '[^0-9.]', '').Split('.') | Where-Object { $_ -ne '' }
while ($verParts.Count -lt 4) { $verParts += '0' }
$asmVer = ($verParts[0..3] -join '.')

$outDir = Join-Path $rootDir 'dist'
if (-not (Test-Path -LiteralPath $outDir)) {
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
}
$outExe = Join-Path $outDir "OpenEcomAIStudio_v${version}.exe"
$buildTmp = Join-Path $env:TEMP ("OpenEcomAI_Build_" + $PID + "_" + [DateTime]::Now.ToString('HHmmss'))
New-Item -ItemType Directory -Path $buildTmp -Force | Out-Null

try {
    Write-Host "[1/3] Packing frontend assets (v$version)..." -ForegroundColor Cyan
    $appZipPath = Join-Path $buildTmp 'app.zip'
    $appFullRoot = [System.IO.Path]::GetFullPath($appDir).TrimEnd('\') + '\'

    $fs = [System.IO.File]::Open($appZipPath, [System.IO.FileMode]::Create, [System.IO.FileAccess]::Write)
    try {
        $zip = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create, $false, [System.Text.Encoding]::UTF8)
        try {
            $files = Get-ChildItem -LiteralPath $appDir -Recurse -File
            $packedCount = 0
            foreach ($f in $files) {
                $full = [System.IO.Path]::GetFullPath($f.FullName)
                if (-not $full.StartsWith($appFullRoot, [System.StringComparison]::OrdinalIgnoreCase)) { continue }
                $rel = $full.Substring($appFullRoot.Length).Replace('\', '/')
                if ($rel -match '(^|/)config\.local\.js$') { continue }
                $entry = $zip.CreateEntry($rel, [System.IO.Compression.CompressionLevel]::Optimal)
                $es = $entry.Open()
                try {
                    $src = [System.IO.File]::OpenRead($full)
                    try { $src.CopyTo($es) } finally { $src.Dispose() }
                } finally { $es.Dispose() }
                $packedCount++
            }
        } finally { $zip.Dispose() }
    } finally { $fs.Dispose() }

    $appZipMB = [math]::Round((Get-Item -LiteralPath $appZipPath).Length / 1MB, 2)
    Write-Host "      Packed $packedCount files -> app.zip ($appZipMB MB)"

    Write-Host "[2/3] Computing bundle fingerprint & AssemblyInfo..." -ForegroundColor Cyan
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $ms = New-Object System.IO.MemoryStream
        try {
            $b1 = [System.IO.File]::ReadAllBytes($appZipPath)
            $b2 = [System.IO.File]::ReadAllBytes($loaderDll)
            $ms.Write($b1, 0, $b1.Length)
            $ms.Write($b2, 0, $b2.Length)
            $hashBytes = $sha.ComputeHash($ms.ToArray())
        } finally { $ms.Dispose() }
    } finally { $sha.Dispose() }
    $shortHash = ([System.BitConverter]::ToString($hashBytes) -replace '-', '').Substring(0, 12).ToLowerInvariant()
    $stamp = "${version}_${shortHash}"
    $stampPath = Join-Path $buildTmp 'bundle.stamp'
    [System.IO.File]::WriteAllText($stampPath, $stamp, (New-Object System.Text.UTF8Encoding($false)))

    $asmInfoPath = Join-Path $buildTmp 'AssemblyInfo.cs'
    $asmInfo = @"
using System.Reflection;
[assembly: AssemblyTitle("OpenEcom AI Studio")]
[assembly: AssemblyDescription("Open-Source AI Design & E-commerce Studio (Windows WebView2 Single-File Client)")]
[assembly: AssemblyCompany("OpenEcom AI Studio Contributors")]
[assembly: AssemblyProduct("OpenEcom AI Studio")]
[assembly: AssemblyVersion("$asmVer")]
[assembly: AssemblyFileVersion("$asmVer")]
"@
    [System.IO.File]::WriteAllText($asmInfoPath, $asmInfo, (New-Object System.Text.UTF8Encoding($true)))

    Write-Host "[3/3] Compiling single-file Windows EXE..." -ForegroundColor Cyan
    $rspLines = New-Object System.Collections.Generic.List[string]
    $rspLines.Add('/nologo')
    $rspLines.Add('/utf8output')
    $rspLines.Add('/target:winexe')
    $rspLines.Add('/platform:x64')
    $rspLines.Add('/optimize+')
    $rspLines.Add("/out:`"$outExe`"")
    if (Test-Path -LiteralPath $iconFile)    { $rspLines.Add("/win32icon:`"$iconFile`"") }
    if (Test-Path -LiteralPath $manifestXml) { $rspLines.Add("/win32manifest:`"$manifestXml`"") }
    $rspLines.Add('/r:System.dll')
    $rspLines.Add('/r:System.Drawing.dll')
    $rspLines.Add('/r:System.Windows.Forms.dll')
    $rspLines.Add('/r:System.IO.Compression.dll')
    $rspLines.Add('/r:System.IO.Compression.FileSystem.dll')
    $rspLines.Add("/resource:`"$appZipPath`",OpenEcomAI.app.zip")
    $rspLines.Add("/resource:`"$loaderDll`",OpenEcomAI.WebView2Loader.dll")
    $rspLines.Add("/resource:`"$stampPath`",OpenEcomAI.bundle.stamp")
    $rspLines.Add("`"$kernelCs`"")
    $rspLines.Add("`"$asmInfoPath`"")

    $rspPath = Join-Path $buildTmp 'build.rsp'
    [System.IO.File]::WriteAllLines($rspPath, $rspLines, (New-Object System.Text.UTF8Encoding($true)))

    & $cscPath "@$rspPath"
    if ($LASTEXITCODE -ne 0) {
        throw "csc.exe compilation failed (exit code: $LASTEXITCODE)"
    }

    $exeMB = [math]::Round((Get-Item -LiteralPath $outExe).Length / 1MB, 2)
    Write-Host ""
    Write-Host "Build succeeded: $outExe ($exeMB MB) | fingerprint: $stamp" -ForegroundColor Green
}
finally {
    if (Test-Path -LiteralPath $buildTmp) {
        try { Remove-Item -LiteralPath $buildTmp -Recurse -Force -ErrorAction SilentlyContinue } catch {}
    }
}
