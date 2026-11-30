$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type @'
using System;
using System.Runtime.InteropServices;
[StructLayout(LayoutKind.Sequential)] public struct ClientBounds { public int Left,Top,Right,Bottom; }
public static class MinFolderWindowTest {
 [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr window);
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window,int command);
 [DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")] public static extern IntPtr Style(IntPtr window,int index);
 [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr window,out ClientBounds bounds);
}
'@
[void][MinFolderWindowTest]::SetThreadDpiAwarenessContext([IntPtr]::new(-4))
$appPath=(Resolve-Path 'apps/minfolder/src-tauri/target/release/minfolder.exe').Path
$watch=[Diagnostics.Stopwatch]::StartNew()
$p=Start-Process $appPath -PassThru
try{
 for($i=0;$i -lt 60;$i++){
  Start-Sleep -Milliseconds 500;$p.Refresh()
  if($p.HasExited){throw "App exited during startup: $($p.ExitCode)"}
  if($p.MainWindowHandle -ne 0 -and $p.Responding -and $p.MainWindowTitle -like '*MinFolder*'){break}
 }
 if($p.MainWindowHandle -eq 0){throw 'Native window did not appear'}
 $nativeWindowReadyMs=$watch.Elapsed.TotalMilliseconds
 $handle=$p.MainWindowHandle
 $beforeStyle=[MinFolderWindowTest]::Style($handle,-16).ToInt64()
 $before=[ClientBounds]::new();[void][MinFolderWindowTest]::GetClientRect($handle,[ref]$before)
 $window=[System.Windows.Automation.AutomationElement]::FromHandle($handle)
 $version=$null
 for($i=0;$i -lt 60;$i++){
  $p.Refresh()
  $condition=[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,'버전 및 업데이트 열기')
  $version=$window.FindFirst([System.Windows.Automation.TreeScope]::Descendants,$condition)
  if($version -and $version.Current.IsEnabled -and $p.MainWindowTitle -notlike '*시작하는 중*'){break}
  Start-Sleep -Milliseconds 500
 }
 if(-not $version -or $p.MainWindowTitle -like '*시작하는 중*'){throw 'Rendered application did not become ready'}
 $controlsReadyMs=$watch.Elapsed.TotalMilliseconds
 [void][MinFolderWindowTest]::SetThreadDpiAwarenessContext([IntPtr]::new(-4))
 $afterStyle=[MinFolderWindowTest]::Style($handle,-16).ToInt64()
 $after=[ClientBounds]::new();[void][MinFolderWindowTest]::GetClientRect($handle,[ref]$after)
 $captionBefore=($beforeStyle -band 0x00C00000) -eq 0x00C00000
 $captionAfter=($afterStyle -band 0x00C00000) -eq 0x00C00000
 if(-not ($captionBefore -and $captionAfter)){throw 'Native caption changed during startup'}
 if($before.Right -ne $after.Right -or $before.Bottom -ne $after.Bottom){throw 'Native client area changed during startup'}
 $version.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
 Start-Sleep -Milliseconds 500
 # Native caption controls remain usable while the in-app version dialog is open.
 $pattern=$window.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern)
 if(-not $pattern.Current.CanMinimize){throw 'Native window cannot minimize'}
 $pattern.SetWindowVisualState([System.Windows.Automation.WindowVisualState]::Minimized)
 for($i=0;$i -lt 40 -and -not [MinFolderWindowTest]::IsIconic($handle);$i++){Start-Sleep -Milliseconds 100}
 if(-not [MinFolderWindowTest]::IsIconic($handle)){throw 'Native minimize failed'}
 [void][MinFolderWindowTest]::ShowWindow($handle,9)
 Start-Sleep -Milliseconds 500
 $close=[Diagnostics.Stopwatch]::StartNew();$pattern.Close()
 if(-not $p.WaitForExit(15000)){throw 'Native close did not terminate the process'}
 if($p.ExitCode -ne 0){throw "Unexpected exit $($p.ExitCode)"}
 $report=@{version=(Get-Content apps/minfolder/src-tauri/tauri.conf.json|ConvertFrom-Json).version;nativeWindowReadyMs=$nativeWindowReadyMs;controlsReadyMs=$controlsReadyMs;closeExitMs=$close.Elapsed.TotalMilliseconds;captionBefore=$captionBefore;captionAfter=$captionAfter;clientBefore=@{width=$before.Right;height=$before.Bottom};clientAfter=@{width=$after.Right;height=$after.Bottom};scope='Real release executable, stable native caption/client bounds; OS cache uncontrolled'}
 $report|ConvertTo-Json -Depth 4|Write-Output
 if($env:MINFOLDER_REVIEW_OUTPUT){New-Item -ItemType Directory -Force $env:MINFOLDER_REVIEW_OUTPUT|Out-Null;$report|ConvertTo-Json -Depth 4|Set-Content (Join-Path $env:MINFOLDER_REVIEW_OUTPUT 'startup-timing.json')}
}finally{$p.Refresh();if(-not $p.HasExited){Stop-Process -Id $p.Id -Force}}
