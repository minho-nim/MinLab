$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class StartupWindow {
 [DllImport("user32.dll",EntryPoint="GetWindowLongPtrW")] public static extern IntPtr Style(IntPtr h,int index);
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h,int command);
 [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
}
'@
$exe=(Resolve-Path 'apps/minfolder/src-tauri/target/release/minfolder.exe').Path
$out=$env:MINFOLDER_REVIEW_OUTPUT
New-Item -ItemType Directory -Force $out|Out-Null
$env:MINFOLDER_STARTUP_TRACE=$out
$watch=[Diagnostics.Stopwatch]::StartNew()
$p=Start-Process $exe -PassThru
try{
 $handle=[IntPtr]::Zero
 for($i=0;$i -lt 240;$i++){
  $p.Refresh();if($p.HasExited){throw 'App exited before native caption appeared'}
  $handle=$p.MainWindowHandle;if($handle -ne [IntPtr]::Zero){break}
  Start-Sleep -Milliseconds 25
 }
 if($handle -eq [IntPtr]::Zero){throw 'Native startup window missing'}
 $style=[StartupWindow]::Style($handle,-16).ToInt64()
 $caption=($style -band 0x00C00000) -eq 0x00C00000
 $systemMenu=($style -band 0x00080000) -ne 0
 $minimize=($style -band 0x00020000) -ne 0
 $observed=$watch.Elapsed.TotalMilliseconds
 if(-not ($caption -and $systemMenu -and $minimize)){throw 'Native close/minimize controls were not available during startup'}
 $r=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds
 $b=[System.Drawing.Bitmap]::new($r.Width,$r.Height);$g=[System.Drawing.Graphics]::FromImage($b)
 $g.CopyFromScreen($r.Location,[System.Drawing.Point]::Empty,$r.Size)
 $b.Save((Join-Path $out '00-native-startup-controls.png'));$g.Dispose();$b.Dispose()
 [void][StartupWindow]::ShowWindow($handle,6)
 if(-not [StartupWindow]::IsIconic($handle)){throw 'Native startup minimize failed'}
 [void][StartupWindow]::ShowWindow($handle,9)
 $close=[Diagnostics.Stopwatch]::StartNew()
 if(-not $p.CloseMainWindow()){throw 'Native startup close request failed'}
 if(-not $p.WaitForExit(15000)){throw 'Process did not exit after startup close'}
 @{nativeControlsObservedMs=$observed;nativeCaption=$caption;nativeClose=$systemMenu;nativeMinimize=$minimize;closeExitMs=$close.Elapsed.TotalMilliseconds;exitCode=$p.ExitCode;scope='Real release executable, native window controls before frontend handoff, no UIAutomation'}|ConvertTo-Json|Set-Content (Join-Path $out 'startup-controls.json')
 if($close.Elapsed.TotalMilliseconds -gt 2000){throw "Startup close waited for WebView initialization: $($close.Elapsed.TotalMilliseconds)ms"}
 if($p.ExitCode -ne 0){throw "Startup close exit $($p.ExitCode)"}
}finally{$p.Refresh();if(-not $p.HasExited){Stop-Process -Id $p.Id -Force}}
