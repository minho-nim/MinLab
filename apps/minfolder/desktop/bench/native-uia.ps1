param([string]$AppPath)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class BenchWindow {
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
}
'@
$output=$env:MINFOLDER_PERF_OUTPUT
$results=@{method='Published unmodified 0.4.1 installed Windows app. Actual folder picker confirmation to UI Automation detection. 50ms polling plus accessibility traversal overhead; warm/uncontrolled OS cache. 5 repeats.';results=@{}}
function Find-Name($Root,[string]$Name){$Root.FindFirst([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,$Name))}
function Find-Button($Root,[string]$Name){$Root.FindFirst([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.AndCondition]::new([System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,$Name),[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::Button)))}
function Summary($Values){$sorted=@($Values|Sort-Object);@{medianMs=$sorted[[int][Math]::Floor($sorted.Count/2)];minMs=$sorted[0];maxMs=$sorted[-1];samplesMs=@($Values)}}
$p=Start-Process $AppPath -PassThru
try{
 $window=$null
 for($i=0;$i -lt 60;$i++){$p.Refresh();if($p.HasExited){throw 'Installed app exited before window ready'};if($p.MainWindowHandle -ne 0){$window=[System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle);if(Find-Name $window '폴더 연결'){break};if(Find-Name $window '폴더 변경'){break}};Start-Sleep -Milliseconds 500}
 if(-not $window){throw 'Native window unavailable'}
 $collected=@{};foreach($name in @('small-100','large-100','tree-100')){$collected[$name]=@{first=[System.Collections.Generic.List[double]]::new();ready=[System.Collections.Generic.List[double]]::new()}}
 for($round=0;$round -lt 5;$round++){
  foreach($name in @('small-100','large-100','tree-100')){
   $connect=Find-Name $window '폴더 연결';if(-not $connect){$connect=Find-Name $window '폴더 변경'};if(-not $connect){throw 'Connect button unavailable'}
   $connect.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
   $dialog=$null
   for($i=0;$i -lt 100;$i++){$dialog=Find-Name ([System.Windows.Automation.AutomationElement]::RootElement) 'MinFolder 기준 폴더';if($dialog){break};Start-Sleep -Milliseconds 50};if(-not $dialog){throw 'Real directory picker unavailable'}
   [void][BenchWindow]::SetForegroundWindow([IntPtr]$dialog.Current.NativeWindowHandle)
   [System.Windows.Forms.SendKeys]::SendWait('%d');Start-Sleep -Milliseconds 100
   $path=[System.IO.Path]::GetFullPath((Join-Path (Join-Path $output 'data') $name))
   [System.Windows.Forms.SendKeys]::SendWait($path);[System.Windows.Forms.SendKeys]::SendWait('{ENTER}');Start-Sleep -Milliseconds 400
   $choose=Find-Button $dialog 'Select Folder';if(-not $choose){$choose=Find-Button $dialog '폴더 선택'};if(-not $choose){throw 'Directory confirmation button unavailable'}
   $timer=[System.Diagnostics.Stopwatch]::StartNew();$choose.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke();$first=$false;$ready=$false
   while($timer.Elapsed.TotalSeconds -lt 60){
    $all=$window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition);$names=@($all|ForEach-Object {$_.Current.Name})
    $atRoot=($names -contains $path) -or ($names -contains "\\?\$path") -or ($names -contains $name)
    if($atRoot -and -not $first){$shown=if($name -eq 'tree-100'){@($names|Where-Object {$_ -like '폴더 100개*'}).Count -gt 0}else{$names -contains '100개'};if($shown){$collected[$name].first.Add($timer.Elapsed.TotalMilliseconds);$first=$true}}
    if($atRoot -and @($names|Where-Object {$_ -like '폴더 연결 완료*'}).Count -gt 0){$collected[$name].ready.Add($timer.Elapsed.TotalMilliseconds);$ready=$true;break}
    Start-Sleep -Milliseconds 50
   }
   if(-not $first -or -not $ready){$names|ConvertTo-Json|Set-Content (Join-Path $output 'uia-error-names.json');throw "Native UI timed out for $name"}
   if($round -eq 0){$screen=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds;$bmp=[System.Drawing.Bitmap]::new($screen.Width,$screen.Height);$g=[System.Drawing.Graphics]::FromImage($bmp);$g.CopyFromScreen($screen.Location,[System.Drawing.Point]::Empty,$screen.Size);$bmp.Save((Join-Path $output "installed-$name.png"));$g.Dispose();$bmp.Dispose()}
  }
 }
 foreach($name in $collected.Keys){$results.results[$name]=@{firstPaint=(Summary $collected[$name].first);connectionReady=(Summary $collected[$name].ready)}}
 $results|ConvertTo-Json -Depth 12|Set-Content (Join-Path $output 'installed-results.json')
 Write-Output ($results|ConvertTo-Json -Depth 12)
}finally{
 if(-not $p.HasExited){Stop-Process $p.Id -Force}
 Remove-Item (Join-Path $output 'data') -Recurse -Force -ErrorAction SilentlyContinue
}
