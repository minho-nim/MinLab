param([string]$AppPath)
$ErrorActionPreference = 'Stop'
try {
    if (Get-Process minfolder -ErrorAction SilentlyContinue) {
        Write-Host 'Close MinFolder normally, then run this diagnostic again. No process was stopped.'
        exit 2
    }
    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        Write-Host 'Run this diagnostic normally, not as administrator. Elevated WebView2 ignores these diagnostic flags.'
        exit 3
    }
    if (-not $AppPath) {
        $AppPath = @(
            "$env:LOCALAPPDATA\MinFolder\minfolder.exe"
            "$env:LOCALAPPDATA\Programs\MinFolder\minfolder.exe"
            "$env:ProgramFiles\MinFolder\minfolder.exe"
        ) | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    }
    if (-not $AppPath -or -not (Test-Path -LiteralPath $AppPath -PathType Leaf) -or
        [IO.Path]::GetFileName($AppPath) -ine 'minfolder.exe') {
        throw 'Installed minfolder.exe was not found. Drag minfolder.exe (not the installer) onto the CMD file.'
    }
    $AppPath = (Resolve-Path -LiteralPath $AppPath).Path
    # Process-local only. Never persist these flags or change the existing user profile.
    $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = (
        "$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS --disable-gpu --disable-gpu-compositing"
    ).Trim()
    $launch = New-Object Diagnostics.ProcessStartInfo
    $launch.FileName = $AppPath
    $launch.UseShellExecute = $false
    $launch.EnvironmentVariables['WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS'] = $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS
    $app = [Diagnostics.Process]::Start($launch)
    $gpu = @()
    try { $gpu = @(Get-CimInstance Win32_VideoController | Select-Object Name, DriverVersion) } catch {}
    $observedGpu = $false
    $observedCompositing = $false
    $webviews = @()
    $inspectionError = $null
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        try {
            $processes = @(Get-CimInstance Win32_Process)
            $descendants = @([uint32]$app.Id)
            do {
                $children = @($processes | Where-Object {
                    $_.ParentProcessId -in $descendants -and $_.ProcessId -notin $descendants
                } | ForEach-Object { [uint32]$_.ProcessId })
                $descendants += $children
            } while ($children.Count)
            $webviews = @($processes | Where-Object { $_.ProcessId -in $descendants -and $_.Name -ieq 'msedgewebview2.exe' })
            $observedGpu = [bool]($webviews | Where-Object { $_.CommandLine -match '(?:^|\s)--disable-gpu(?:\s|$)' })
            $observedCompositing = [bool]($webviews | Where-Object { $_.CommandLine -match '(?:^|\s)--disable-gpu-compositing(?:\s|$)' })
        } catch { $inspectionError = $_.Exception.GetType().Name; break }
        if ($observedGpu -and $observedCompositing -or $app.HasExited) { break }
        Start-Sleep -Milliseconds 250
    }
    $output = if ($env:MINFOLDER_DIAGNOSTIC_OUTPUT) { $env:MINFOLDER_DIAGNOSTIC_OUTPUT } else { $PSScriptRoot }
    [void](New-Item -ItemType Directory -Force -Path $output)
    $report = [ordered]@{
        launchedAtUtc = [DateTime]::UtcNow.ToString('o')
        appVersion = (Get-Item -LiteralPath $AppPath).VersionInfo.FileVersion
        osVersion = [Environment]::OSVersion.Version.ToString()
        gpu = $gpu
        appProcessId = $app.Id
        requestedSoftwareRendering = $true
        observedDisableGpu = $observedGpu
        observedDisableGpuCompositing = $observedCompositing
        observedWebViewCount = $webviews.Count
        inspectionErrorType = $inspectionError
    }
    $report | ConvertTo-Json -Depth 5 | Set-Content -Encoding UTF8 -LiteralPath (Join-Path $output 'MinFolder-graphics-report.json')
    Write-Host 'MinFolder started with temporary GPU diagnostic flags. Check whether the entire monitor still flashes black.'
    Write-Host 'No system setting changed. A normal launch returns to normal rendering. The report stays local.'
    if (-not $observedGpu -or -not $observedCompositing) {
        Write-Warning 'WebView flags could not be confirmed. This run is inconclusive; an existing WebView process may still be closing.'
    }
} catch {
    Write-Host $_.Exception.Message
    exit 1
}
