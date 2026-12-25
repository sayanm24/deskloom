# Installs the finished DeskLoom, uses it for a few minutes, updates it over itself, and takes pictures all the way.
# It is for GitHub's Windows runners: it changes DeskLoom's settings, so don't run it on your own PC.
#   ./tools/smoke.ps1 -Installer path\to\setup.exe -Out smoke
# It fails when DeskLoom crashes or its panel is empty. Everything else that looks wrong is only a warning.
param([Parameter(Mandatory)][string]$Installer, [string]$Out = 'smoke')
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
if (-not $env:CI) { throw 'This test changes the settings of DeskLoom on this PC. It only runs on GitHub.' }
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$Out = (Resolve-Path $Out).Path
$begin = Get-Date
$port = 9333
$data = Join-Path $env:APPDATA 'app.deskloom.desktop'
$script:failed = $false
$script:app = $null

function Say([string]$text) { Write-Host $text; Add-Content -Path "$Out\log.txt" -Value "$(Get-Date -Format 'HH:mm:ss') $text" }
function Warn([string]$text) { Say $text; Write-Host "::warning::$text" }
function Fail([string]$text) { $script:failed = $true; Say $text; Write-Host "::error::$text" }

function Shot([string]$name) {
    try {
        $s = [System.Windows.Forms.SystemInformation]::VirtualScreen
        $pic = [System.Drawing.Bitmap]::new($s.Width, $s.Height)
        $g = [System.Drawing.Graphics]::FromImage($pic)
        $g.CopyFromScreen($s.Location, [System.Drawing.Point]::Empty, $s.Size)
        $pic.Save("$Out\$name.png")
        $g.Dispose()
        $pic.Dispose()
    } catch { Warn "No picture of the desktop ($name): $_" }
}

function Alive([string]$when) {
    $script:app.Refresh()
    if ($script:app.HasExited) { throw "DeskLoom closed by itself $when, code $($script:app.ExitCode)." }
    Say "DeskLoom is running $when."
}

# Runs the installer and waits for it, but not for the app that it may start.
function Install([string[]]$with) {
    $p = Start-Process -FilePath $Installer -ArgumentList $with -PassThru
    $null = $p.Handle
    if (-not $p.WaitForExit(240000)) { throw "The installer did not finish ($with)." }
    if ($p.ExitCode -ne 0) { throw "The installer ended with code $($p.ExitCode) ($with)." }
    Say "Installed ($with)."
}

try {
    Install '/S'
    $key = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\DeskLoom'
    $exe = Join-Path $key.InstallLocation.Trim('"') $key.MainBinaryName
    Say "Version $($key.DisplayVersion) in $exe"

    # Hidden first, like "Start with Windows": only the wallpaper. A Rust panic ends up in stderr.txt.
    $env:DESKLOOM_DEBUG = "$port"
    $env:DESKLOOM_FEED = 'http://127.0.0.1:9477' # smoke.mjs answers there with two sample wallpapers
    $env:RUST_BACKTRACE = '1'
    $script:app = Start-Process -FilePath $exe -ArgumentList '--hidden' -PassThru -RedirectStandardError "$Out\stderr.txt"
    $null = $script:app.Handle
    Start-Sleep 30
    Shot '1-desktop'
    Alive 'after 30 seconds'

    # A second start must open the panel of the first one.
    Start-Process -FilePath $exe
    Start-Sleep 20
    Shot '2-panel'
    Alive 'with the panel open'
    node "$PSScriptRoot\smoke.mjs" $port $Out tour
    if ($LASTEXITCODE -ne 0) { $script:failed = $true }
    Shot '3-panel-and-pet'
    Alive 'after opening every tab'
    try { (New-Object -ComObject Shell.Application).MinimizeAll() } catch { Warn "The panel could not be minimized: $_" }
    Start-Sleep 5
    Shot '4-desktop-and-pet'
    Get-Process deskloom, msedgewebview2 -ErrorAction SilentlyContinue |
        Select-Object Name, Id, @{ n = 'CPU s'; e = { [int]$_.CPU } }, @{ n = 'MB'; e = { [int]($_.WorkingSet64 / 1MB) } } |
        Format-Table | Out-String | Add-Content -Path "$Out\log.txt"

    node "$PSScriptRoot\smoke.mjs" $port $Out quit
    if (-not $script:app.WaitForExit(150000)) { Warn 'Quit did not close DeskLoom.'; Stop-Process -Id $script:app.Id -Force -ErrorAction SilentlyContinue; $script:app.WaitForExit() }
    elseif ($script:app.ExitCode -ne 0) { Fail "Quit ended with code $($script:app.ExitCode)." }
    Start-Sleep 3
    Shot '5-after-quit'

    # The same switches the Updates tab uses. Settings, autostart and the wallpaper must come through.
    $config = Join-Path $data 'config.json'
    $before = Get-Content -Raw $config
    $desk = (Get-ItemProperty 'HKCU:\Control Panel\Desktop').Wallpaper
    # An app with admin rights, like here, registers for the whole PC.
    $run = 'HKCU:', 'HKLM:' | ForEach-Object { Get-Item "$_\Software\Microsoft\Windows\CurrentVersion\Run" -ErrorAction SilentlyContinue }
    Install '/P', '/R', '/UPDATE'
    if (-not (Test-Path $config)) { Fail 'The update removed the settings.' }
    elseif ((Get-Content -Raw $config) -ne $before) { Warn 'The settings file changed during the update.' }
    if ((Get-ItemProperty 'HKCU:\Control Panel\Desktop').Wallpaper -ne $desk) { Fail 'The update changed the Windows wallpaper.' }
    if (-not (($run | ForEach-Object { $_.GetValueNames() }) -match 'deskloom')) { Fail 'The update turned off Start with Windows.' }
    for ($i = 0; $i -lt 30 -and -not ($script:app = Get-Process deskloom -ErrorAction SilentlyContinue | Select-Object -First 1); $i++) { Start-Sleep 1 }
    if ($script:app) {
        $null = $script:app.Handle
        Start-Sleep 25
        Shot '6-after-update'
        Alive 'after the update'
    } else { Warn 'DeskLoom did not start by itself after the update.' }
} catch {
    Fail "$_"
    Shot 'failed'
} finally {
    $ErrorActionPreference = 'Continue'
    Get-Process deskloom -ErrorAction SilentlyContinue | Stop-Process -Force
    foreach ($f in 'config.json', 'updates.json', 'config.broken.json') { Copy-Item (Join-Path $data $f) $Out -ErrorAction SilentlyContinue }
    if ((Test-Path "$Out\stderr.txt") -and (Get-Item "$Out\stderr.txt").Length) { Say "Error output:`n$(Get-Content -Raw "$Out\stderr.txt")" }
    # Windows writes down every crash (1000), report (1001) and hang (1002).
    $crashes = Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Id = 1000, 1001, 1002; StartTime = $begin } -ErrorAction SilentlyContinue |
        Where-Object { $_.Message -match 'deskloom|msedgewebview2' }
    foreach ($c in $crashes) {
        Add-Content -Path "$Out\crashes.txt" -Value "$($c.TimeCreated)`n$($c.Message)`n"
        $line = ($c.Message -split "`n")[0].Trim()
        if ($c.Message -match 'deskloom\.exe') { Fail $line } else { Warn $line }
    }
}
if ($script:failed) { exit 1 }
Say 'All good.'
exit 0
