# Run with PowerShell 7 in a source checkout. The SDK can be a .nupkg or a zip.
[CmdletBinding()]
param(
  [string]$Sdk = $env:WEBVIEW2_SDK,
  [string]$Zig = $env:ZIG_EXE
)
$ErrorActionPreference = 'Stop'
$localPath = Join-Path $PSScriptRoot 'build.local.json'
if ((-not $Sdk -or -not $Zig) -and (Test-Path -LiteralPath $localPath)) {
    $local = Get-Content -Raw -LiteralPath $localPath -Encoding UTF8 | ConvertFrom-Json
    if (-not $Sdk) { $Sdk = $local.Sdk }
    if (-not $Zig) { $Zig = $local.Zig }
}
if (-not $Zig) { $Zig = (Get-Command zig -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source }
if (-not $Sdk -or -not $Zig) { throw 'Specify -Sdk and -Zig. See desktop/README.md.' }
$work = Join-Path (Split-Path $PSScriptRoot -Parent) '.tmp\desktop-build'
$null = New-Item -ItemType Directory -Path $work -Force
$Zig = (Resolve-Path -LiteralPath $Zig).Path
$zip = [IO.Compression.ZipFile]::OpenRead((Resolve-Path -LiteralPath $Sdk).Path)
try {
    foreach ($entry in 'build/native/include/WebView2.h','build/native/x64/WebView2Loader.dll.lib',
                        'build/native/x64/WebView2Loader.dll','LICENSE.txt','NOTICE.txt') {
        $target = Join-Path $work ([IO.Path]::GetFileName($entry))
        [IO.Compression.ZipFileExtensions]::ExtractToFile($zip.GetEntry($entry),$target,$true)
    }
} finally { $zip.Dispose() }
$signature = Get-AuthenticodeSignature -LiteralPath "$work\WebView2Loader.dll"
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'CN=Microsoft Corporation,') {
    throw 'Unverified Microsoft WebView2 loader'
}
& "$PSScriptRoot\src\icon.ps1" -Path "$work\atelier.ico"
Copy-Item -LiteralPath "$PSScriptRoot\src\app.rc" -Destination $work
$globalCache = $env:ZIG_GLOBAL_CACHE_DIR
$localCache = $env:ZIG_LOCAL_CACHE_DIR
Push-Location -LiteralPath $work
try {
    $env:ZIG_GLOBAL_CACHE_DIR = "$work\cache"
    $env:ZIG_LOCAL_CACHE_DIR = "$work\local"
    $arguments = @('cc','-target','x86_64-windows-gnu','-Os','-s','-municode','-Wl,--subsystem,windows',
        '-Wno-pragma-pack','-U_WIN32_WINNT','-D_WIN32_WINNT=0x0A00','-I.',
        "$PSScriptRoot\src\atelier.c",'app.rc','WebView2Loader.dll.lib',
        '-lwinhttp','-lshlwapi','-lole32','-luuid','-lshell32','-lgdi32','-luser32',
        '-o','Qwen Atelier.exe')
    & $Zig @arguments
    if ($LASTEXITCODE) { throw "Compilation failed ($LASTEXITCODE)" }
    Copy-Item -LiteralPath '.\Qwen Atelier.exe','.\WebView2Loader.dll' -Destination $PSScriptRoot
    Copy-Item -LiteralPath '.\LICENSE.txt' -Destination "$PSScriptRoot\WEBVIEW2-LICENSE.txt"
    Copy-Item -LiteralPath '.\NOTICE.txt' -Destination "$PSScriptRoot\WEBVIEW2-NOTICE.txt"
} finally {
    Pop-Location
    $env:ZIG_GLOBAL_CACHE_DIR = $globalCache
    $env:ZIG_LOCAL_CACHE_DIR = $localCache
}
Get-Item -LiteralPath "$PSScriptRoot\Qwen Atelier.exe" | Select-Object FullName,Length
