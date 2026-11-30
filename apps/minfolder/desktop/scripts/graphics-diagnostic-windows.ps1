$ErrorActionPreference = 'Stop'
$appPath = (Resolve-Path 'apps/minfolder/src-tauri/target/release/minfolder.exe').Path
$output = $env:MINFOLDER_DIAGNOSTIC_OUTPUT
if (-not $output) { throw 'Missing test output directory' }
# Isolate only the CI test profile. The user-facing launcher preserves its existing profile.
$env:WEBVIEW2_USER_DATA_FOLDER = Join-Path $env:RUNNER_TEMP 'minfolder-graphics-test-profile'
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = ''
$env:MINFOLDER_DIAGNOSTIC_NO_PAUSE = '1'
$launcher = (Resolve-Path 'apps/minfolder/desktop/diagnostics/MinFolder-graphics-diagnostic.cmd').Path
$principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    & $launcher $appPath
    if ($LASTEXITCODE -ne 3) { throw 'Elevated diagnostic must refuse ineffective environment flags' }
    if (Get-Process minfolder -ErrorAction SilentlyContinue) { throw 'Elevated diagnostic launched an app despite refusal' }
    [void](New-Item -ItemType Directory -Force -Path $output)
    @{
        elevatedRefusalVerified = $true
        softwareRenderingVerified = $false
        reason = 'Runner is elevated; WebView2 ignores environment browser flags. A standard-user physical-PC run is required.'
    } | ConvertTo-Json | Set-Content (Join-Path $output 'diagnostic-validation.json')
    $global:LASTEXITCODE = 0
    Write-Host 'PASS: elevated diagnostic refused without launching. Software rendering remains unverified on this elevated runner.'
    return
}
& $launcher $appPath
if ($LASTEXITCODE -ne 0) { throw 'Diagnostic launch failed' }
$report = Get-Content (Join-Path $output 'MinFolder-graphics-report.json') -Raw | ConvertFrom-Json
$app = Get-Process -Id $report.appProcessId
try {
    if (-not $report.observedDisableGpu -or -not $report.observedDisableGpuCompositing) {
        # Synthetic runner only: inspect ancestry/quoting without adding command lines to user reports.
        Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('minfolder.exe','msedgewebview2.exe') } |
            Select-Object Name,ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Depth 3 |
            Set-Content (Join-Path $output 'ci-process-diagnostic.json')
        throw 'WebView GPU flags not observed'
    }
    & $launcher $appPath
    if ($LASTEXITCODE -ne 2) { throw 'Launcher must refuse an already running app' }
    $app.Refresh()
    if ($app.HasExited) { throw 'Refusal stopped the original app' }
    for ($i = 0; $i -lt 60; $i++) {
        $app.Refresh()
        if ($app.MainWindowHandle -ne 0 -and $app.MainWindowTitle -notlike '*시작하는 중*') { break }
        Start-Sleep -Milliseconds 500
    }
    if (-not $app.CloseMainWindow()) { throw 'Normal close request failed' }
    if (-not $app.WaitForExit(10000) -or $app.ExitCode -ne 0) { throw 'Diagnostic app failed normal close' }
} finally {
    # Only this synthetic CI process may be cleaned up after a failure.
    if (-not $app.HasExited) { Stop-Process -Id $app.Id -Force }
}
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--disable-gpu --disable-gpu-compositing'
& ./apps/minfolder/desktop/scripts/smoke-windows.ps1
& ./apps/minfolder/desktop/scripts/review-windows.ps1
Write-Host 'PASS: temporary GPU flags observed, running app preserved, native controls and file workflow verified.'
$global:LASTEXITCODE = 0
