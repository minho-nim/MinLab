$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class MinFolderWindowTest {
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr window);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window, int command);
}
'@
$appPath = (Resolve-Path 'apps/minfolder/src-tauri/target/release/minfolder.exe').Path
$startupWatch = [Diagnostics.Stopwatch]::StartNew()
$process = Start-Process -FilePath $appPath -PassThru
try {
  $ready = $false
  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    Start-Sleep -Milliseconds 500
    $process.Refresh()
    if ($process.HasExited) { throw "MinFolder가 창을 열기 전에 종료되었습니다. ExitCode=$($process.ExitCode)" }
    if ($process.MainWindowHandle -ne 0 -and $process.Responding -and $process.MainWindowTitle -like '*MinFolder*') {
      $ready = $true
      break
    }
  }
  if (-not $ready) { throw 'MinFolder 네이티브 창 시작을 확인하지 못했습니다.' }
  $nativeWindowReadyMs = $startupWatch.Elapsed.TotalMilliseconds
  Write-Output "Windows 네이티브 창 시작 확인: $($process.MainWindowTitle)"
  # Verify the rendered controls, not just an empty native window frame.
  $window = [System.Windows.Automation.AutomationElement]::FromHandle($process.MainWindowHandle)
  $close = $null
  for ($attempt = 0; $attempt -lt 60; $attempt++) {
    $condition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, '창 닫기')
    $close = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $condition)
    if ($close -and $close.Current.IsEnabled) { break }
    Start-Sleep -Milliseconds 500
  }
  if (-not $close -or -not $close.Current.IsEnabled) { throw '앱의 실제 닫기 버튼을 찾지 못했습니다. 화면 초기화를 확인하세요.' }
  $controlsReadyMs = $startupWatch.Elapsed.TotalMilliseconds
  $condition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, '버전 및 업데이트 열기')
  $version = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $condition)
  if (-not $version) { throw '앱 버전 버튼을 찾지 못했습니다.' }
  $version.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
  Start-Sleep -Milliseconds 500
  $condition = [System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty, '창 최소화')
  $minimize = $window.FindFirst([System.Windows.Automation.TreeScope]::Descendants, $condition)
  if (-not $minimize) { throw '앱의 최소화 버튼을 찾지 못했습니다.' }
  $minimize.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
  $minimized = $false
  for ($attempt = 0; $attempt -lt 40; $attempt++) {
    if ([MinFolderWindowTest]::IsIconic($process.MainWindowHandle)) { $minimized = $true; break }
    Start-Sleep -Milliseconds 250
  }
  if (-not $minimized) { throw '실제 최소화 버튼을 눌렀지만 창이 내려가지 않았습니다.' }
  [void][MinFolderWindowTest]::ShowWindow($process.MainWindowHandle, 9)
  Start-Sleep -Milliseconds 500
  $closeWatch = [Diagnostics.Stopwatch]::StartNew()
  $close.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
  if (-not $process.WaitForExit(15000)) { throw '창 닫기 요청 후 MinFolder 프로세스가 종료되지 않았습니다.' }
  if ($process.ExitCode -ne 0) { throw "MinFolder 비정상 종료: $($process.ExitCode)" }
  Write-Output 'Windows 창 닫기 및 프로세스 정상 종료 확인'
  $report = @{version=(Get-Content apps/minfolder/src-tauri/tauri.conf.json | ConvertFrom-Json).version;nativeWindowReadyMs=$nativeWindowReadyMs;controlsReadyMs=$controlsReadyMs;closeExitMs=$closeWatch.Elapsed.TotalMilliseconds;pollIntervalMs=500;environment='GitHub Windows runner, release executable, OS cache uncontrolled'}
  $report | ConvertTo-Json | Write-Output
  if($env:MINFOLDER_REVIEW_OUTPUT){New-Item -ItemType Directory -Force $env:MINFOLDER_REVIEW_OUTPUT|Out-Null;$report | ConvertTo-Json | Set-Content (Join-Path $env:MINFOLDER_REVIEW_OUTPUT 'startup-timing.json')}
} finally {
  $process.Refresh()
  if (-not $process.HasExited) { Stop-Process -Id $process.Id -Force }
}
