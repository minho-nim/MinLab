$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type @'
using System;
using System.Text;
using System.Collections.Generic;
using System.Runtime.InteropServices;
[StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
public struct ReviewMode {
 [MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)] public string dmDeviceName;
 public ushort dmSpecVersion,dmDriverVersion,dmSize,dmDriverExtra;
 public uint dmFields;
 public int dmPositionX,dmPositionY;
 public uint dmDisplayOrientation,dmDisplayFixedOutput;
 public short dmColor,dmDuplex,dmYResolution,dmTTOption,dmCollate;
 [MarshalAs(UnmanagedType.ByValTStr,SizeConst=32)] public string dmFormName;
 public ushort dmLogPixels;
 public uint dmBitsPerPel,dmPelsWidth,dmPelsHeight,dmDisplayFlags,dmDisplayFrequency,dmICMMethod,dmICMIntent,dmMediaType,dmDitherType,dmReserved1,dmReserved2,dmPanningWidth,dmPanningHeight;
}
public static class ReviewWin {
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern bool EnumDisplaySettings(string name,int index,ref ReviewMode mode);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int ChangeDisplaySettings(ref ReviewMode mode,int flags);
 public static string WideDesktop(){var m=new ReviewMode();m.dmSize=(ushort)Marshal.SizeOf(m);if(!EnumDisplaySettings(null,-1,ref m))return "Display mode unavailable";string old=m.dmPelsWidth+"x"+m.dmPelsHeight;m.dmPelsWidth=1920;m.dmPelsHeight=1080;m.dmFields=0x180000;int result=ChangeDisplaySettings(ref m,0);return "Original "+old+", requested 1920x1080, result "+result;}

 [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
 public delegate bool EnumProc(IntPtr w,IntPtr p);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string cls,string title);
 [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc cb,IntPtr p);
 [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr w,EnumProc cb,IntPtr p);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetClassName(IntPtr w,StringBuilder b,int n);
 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr w,StringBuilder b,int n);
 [DllImport("user32.dll")] public static extern int GetDlgCtrlID(IntPtr w);
 [DllImport("user32.dll")] public static extern IntPtr GetDlgItem(IntPtr w,int id);
 [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr w);
 [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr w);
 [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr w,int command);
 [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr w,IntPtr insert,int x,int y,int cx,int cy,uint flags);

 [DllImport("user32.dll",CharSet=CharSet.Unicode)] public static extern IntPtr SendMessage(IntPtr w,uint m,IntPtr a,string b);
 [DllImport("user32.dll",EntryPoint="SendMessageW")] public static extern IntPtr Send(IntPtr w,uint m,IntPtr a,IntPtr b);
 [DllImport("user32.dll")] public static extern bool SetPhysicalCursorPos(int x,int y);
 [DllImport("user32.dll")] public static extern void mouse_event(uint f,uint x,uint y,uint d,UIntPtr e);
 [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr w,uint mode);
 public static IntPtr Dialog(IntPtr main){IntPtr found=IntPtr.Zero;EnumWindows((w,p)=>{if(IsWindowVisible(w)&&(Text(w)=="MinFolder 기준 폴더"||Text(w)=="MinFolder 원본 폴더")){found=w;return false;}return true;},IntPtr.Zero);return found;}
 public static string Cls(IntPtr w){var b=new StringBuilder(256);GetClassName(w,b,256);return b.ToString();}
 public static string Text(IntPtr w){var b=new StringBuilder(1024);GetWindowText(w,b,1024);return b.ToString();}
 public static IntPtr[] Children(IntPtr w){var a=new List<IntPtr>();EnumChildWindows(w,(n,p)=>{a.Add(n);return true;},IntPtr.Zero);return a.ToArray();}
 public static void Click(double x,double y){SetPhysicalCursorPos((int)x,(int)y);mouse_event(2,0,0,0,UIntPtr.Zero);mouse_event(4,0,0,0,UIntPtr.Zero);}
}
'@
[void][ReviewWin]::SetThreadDpiAwarenessContext([IntPtr](-4))
Write-Output ([ReviewWin]::WideDesktop());Start-Sleep -Milliseconds 500
$out=$env:MINFOLDER_REVIEW_OUTPUT;New-Item -ItemType Directory -Force $out|Out-Null
function Capture([string]$Name){Start-Sleep -Milliseconds 400;$r=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds;$b=[System.Drawing.Bitmap]::new($r.Width,$r.Height);$g=[System.Drawing.Graphics]::FromImage($b);$g.CopyFromScreen($r.Location,[System.Drawing.Point]::Empty,$r.Size);$b.Save((Join-Path $out ($Name+'.png')));$g.Dispose();$b.Dispose()}
function Named($Root,[string]$Name){$Root.FindFirst([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,$Name))}
function Wait-Named($Root,[string]$Name){
 for($attempt=0;$attempt -lt 30;$attempt++){
  $control=Named $Root $Name
  if($control -and -not $control.Current.IsOffscreen){return $control}
  Start-Sleep -Milliseconds 150
 }
 throw "Control did not become available: $Name"
}
function Invoke-Name([string]$Name){
 Write-Output "Invoke: $Name"
 $found=$script:window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,$Name))
 # Explicit indexing avoids treating AutomationElementCollection as one PowerShell item.
 $items=@(for($index=0;$index -lt $found.Count;$index++){$found[$index]})
 if(-not $items.Count){throw "Control missing: $Name"}
 foreach($el in $items){$pattern=$null;if($el.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$pattern)){$pattern.Invoke();Start-Sleep -Milliseconds 250;return}}
 foreach($el in $items){$pattern=$null;if($Name -like '* 펼치기' -and $el.TryGetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern,[ref]$pattern)){$pattern.Expand();Start-Sleep -Milliseconds 250;return}}
 $el=$items|Where-Object {-not $_.Current.IsOffscreen}|Select-Object -First 1
 if($el){Click-Control $el;return}
 $items[0].SetFocus();[System.Windows.Forms.SendKeys]::SendWait('{ENTER}');Start-Sleep -Milliseconds 250
}
function Click-ButtonName([string]$Name){
 # FindFirst returns a concrete AutomationElement; FindAll is wrapped differently by PowerShell.
 $el=Named $script:window $Name
 if(-not $el){throw "Control missing: $Name"}
 $current=$el
 for($ancestor=0;$ancestor -lt 3 -and $current;$ancestor++){
  $pattern=$null
  if($current.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern,[ref]$pattern)){
   Write-Output "Native invoke: $Name";$pattern.Invoke();Start-Sleep -Milliseconds 500;return
  }
  $current=[System.Windows.Automation.TreeWalker]::ControlViewWalker.GetParent($current)
 }
 # WebView text may lack InvokePattern while still exposing usable screen bounds.
 $r=$el.Current.BoundingRectangle
 if(-not $r.IsEmpty -and $r.Width -gt 0 -and $r.Height -gt 0 -and -not [double]::IsInfinity($r.X)){Click-Control $el;return}
 # Fixed 1920x1080 review fixture, captured immediately before these actions.
 # Some WebView2 text labels have no AX bounds; click the visible card from that fixture.
 $points=@{'강남케이블공사'=@(650,248);'작업자료'=@(900,380);'작업절차서'=@(1170,446);'하위 2단계 펼치기'=@(1635,173);'탐색기'=@(710,122);'지도'=@(756,122);'관계 그래프'=@(813,122);'폴더 타일'=@(886,122)}
 if(-not $points.ContainsKey($Name)){throw "Control bounds missing: $Name"}
 Write-Output "Fixture click: $Name";$point=$points[$Name];[ReviewWin]::Click($point[0],$point[1]);Start-Sleep -Milliseconds 400
}
function Names(){@($script:window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)|ForEach-Object {try{$_.Current.Name}catch{''}})}
function Click-Control($Element){$r=$Element.Current.BoundingRectangle;[ReviewWin]::Click($r.X+$r.Width/2,$r.Y+$r.Height/2);Start-Sleep -Milliseconds 250}
Get-Process minfolder -ErrorAction SilentlyContinue|Stop-Process -Force
$root=[IO.Path]::GetFullPath((Join-Path $out '업무자료'));$dirs=@('계약별공사자료\강남케이블공사\견적및계약','계약별공사자료\강남케이블공사\안전서류','계약별공사자료\강남케이블공사\작업자료\작업절차서','계약별공사자료\강남케이블공사\작업자료\작업심의','계약별공사자료\송도케이블공사\작업자료','계약별공사자료\평택설비공사\작업자료','공무및회계\매입세금계산서','공무및회계\대금지급','총괄장')
foreach($d in $dirs){New-Item -ItemType Directory -Force (Join-Path $root $d)|Out-Null}
$files=@('강남케이블공사_작업절차서_20261129.docx','송도케이블공사_위험성평가_20261129.xlsx','평택설비공사_동측_지하공동구_케이블_작업구간_변경에_따른_견적서_최종검토_20261129_수정본.pdf');foreach($n in $files){[IO.File]::WriteAllText((Join-Path $root $n),'MinFolder 실제 설치 앱 검토용 예시 파일입니다.')};for($i=1;$i -le 97;$i++){[IO.File]::WriteAllText((Join-Path $root ('추가자료_{0:000}.txt' -f $i)),'검토용 파일')}
[IO.File]::WriteAllText((Join-Path $root '계약별공사자료\강남케이블공사\작업자료\작업절차서\업무지침_검토완료.txt'),'검토용 목적지 자료')
$app=(Resolve-Path 'apps/minfolder/src-tauri/target/release/minfolder.exe').Path;$p=Start-Process $app -PassThru
try{
 for($i=0;$i -lt 60;$i++){$p.Refresh();if($p.HasExited){throw 'App exited'};if($p.MainWindowHandle -ne 0){$script:window=[System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle);if(Named $window '폴더 연결'){break}};Start-Sleep -Milliseconds 500}
 Capture '00-installed-empty';Invoke-Name '파일 작업';Invoke-Name '폴더 연결';$dialog=[IntPtr]::Zero
 for($i=0;$i -lt 60;$i++){$dialog=[ReviewWin]::Dialog($p.MainWindowHandle);if($dialog -ne [IntPtr]::Zero){break};Start-Sleep -Milliseconds 100}
 if($dialog -eq [IntPtr]::Zero){throw 'Picker HWND missing'};[void][ReviewWin]::SetForegroundWindow($dialog);Start-Sleep -Seconds 1
 $controls=@([ReviewWin]::Children($dialog)|ForEach-Object {@{handle=$_.ToInt64();id=[ReviewWin]::GetDlgCtrlID($_);class=[ReviewWin]::Cls($_);text=[ReviewWin]::Text($_);visible=[ReviewWin]::IsWindowVisible($_)}});$controls|ConvertTo-Json -Depth 4|Set-Content (Join-Path $out 'picker-controls.json')
 $edit=[ReviewWin]::GetDlgItem($dialog,1152);if($edit -eq [IntPtr]::Zero){throw 'Native Folder edit 1152 missing'}
 [void][ReviewWin]::SendMessage($edit,0x000C,[IntPtr]::Zero,$root)
 Capture '01-real-picker'
 $ok=[ReviewWin]::GetDlgItem($dialog,1);if($ok -eq [IntPtr]::Zero){throw 'Native Select Folder button missing'}
 $connectionWatch=[Diagnostics.Stopwatch]::StartNew()
 [void][ReviewWin]::Send($ok,0x00F5,[IntPtr]::Zero,[IntPtr]::Zero)
 $firstSourceMs=$null;for($i=0;$i -lt 100;$i++){if(Named $window '강남케이블공사_작업절차서_20261129.docx 선택'){$firstSourceMs=$connectionWatch.Elapsed.TotalMilliseconds;break};Start-Sleep -Milliseconds 100}
 if($null -eq $firstSourceMs){throw 'First source listing was not displayed'}
 $connected=$false;for($i=0;$i -lt 100;$i++){if(@((Names)|Where-Object {$_ -like '폴더 연결 완료*'}).Count -gt 0){$connected=$true;break};Start-Sleep -Milliseconds 100}
 Capture '02-connected-100-files';if(-not $connected){(Names)|ConvertTo-Json|Set-Content (Join-Path $out 'error-names.json');throw 'Native root connection not confirmed'}
 for($page=0;$page -lt 3 -and (Named $window '다음 100개 불러오기');$page++){Invoke-Name '다음 100개 불러오기'};Capture '02-all-100-files'
 # Verify a real NTFS folder is created through the installed app.
 Invoke-Name '새 폴더'
 $condition=[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::NameProperty,'폴더 이름')
 $candidates=$window.FindAll([System.Windows.Automation.TreeScope]::Descendants,$condition)
 $nameField=$null
 for($index=0;$index -lt $candidates.Count;$index++){
  if($candidates[$index].Current.ControlType -eq [System.Windows.Automation.ControlType]::Edit){
   $nameField=$candidates[$index];break
  }
 }
 if(-not $nameField){throw 'The new folder name input was not found'}
 $valuePattern=$null
 if($nameField.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern,[ref]$valuePattern)){
  $valuePattern.SetValue('new-folder-check')
 }else{
  Click-Control $nameField
  [System.Windows.Forms.SendKeys]::SendWait('new-folder-check')
 }
 Invoke-Name '폴더 만들기'
 $createdFolder=Join-Path $root 'new-folder-check'
 for($i=0;$i -lt 30 -and -not (Test-Path -LiteralPath $createdFolder -PathType Container);$i++){Start-Sleep -Milliseconds 100}
 if(-not (Test-Path -LiteralPath $createdFolder -PathType Container)){throw 'The installed app did not create the folder'}
 Write-Output 'Verified folder creation on the Windows filesystem'
 # One checkbox must reveal its filename recommendation without moving or queuing.
 $document=Named $window '강남케이블공사_작업절차서_20261129.docx 선택';if(-not $document){throw 'Source document missing'}
 $document.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Toggle()
 $recommendation=Wait-Named $window '추천 위치 사용'
 $recommended=$recommendation.Current.IsEnabled
 if(-not $recommended){throw 'The filename recommendation could not be chosen'}
 $review=Wait-Named $window '1개 이동 검토'
 if($review.Current.IsEnabled){throw 'Review was enabled before choosing a destination'}
 Capture '03-auto-recommended'
 $evidence=@((Names)|Where-Object {$_ -like '*파일명 규칙 추천*'}).Count -gt 0
 if(-not $evidence){throw 'Filename recommendation evidence missing'}
 $density=Named $window '파일 목록 보기';if(-not $density){throw 'Source density control missing'}
 $density.SetFocus();[System.Windows.Forms.SendKeys]::SendWait('{END}');Start-Sleep -Milliseconds 300
 if(-not (Named $window '크기')){throw 'Compact source columns missing'}
 Capture '03-compact-recommendation'

 $document=Named $window '강남케이블공사_작업절차서_20261129.docx 선택';$document.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Toggle();Start-Sleep -Milliseconds 500
 Click-ButtonName '강남케이블공사';Capture '03-project-selected';Click-ButtonName '하위 2단계 펼치기'
 for($i=0;$i -lt 60 -and (Named $window '펼침 중지');$i++){Start-Sleep -Milliseconds 100}
 if(-not (Named $window '안전서류 접기')){throw 'Two-level expansion did not open sibling branches'};Capture '03-bulk-open'
 Click-ButtonName '작업자료';Click-ButtonName '작업절차서';Capture '03-browse-destination'
 $selection=Named $window '보이는 파일 전체 선택';$selection.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Toggle();Capture '04-selected-100'
 # Check the native approval dialog, then cancel; all generated source files stay put.
 $review=Wait-Named $window '100개 이동 검토'
 if($review.Current.IsEnabled){throw 'Browsing alone enabled a move to the selected folder'}
 Invoke-Name '탐색 위치 사용'
 Invoke-Name '100개 이동 검토';$null=Wait-Named $window '파일 이동 승인';Capture '05-native-approval'
 [System.Windows.Forms.SendKeys]::SendWait('{ESC}');Start-Sleep -Milliseconds 500;Capture '06-approval-cancelled'
 $null=Wait-Named $window '이동 대기 0건'
 $actual=(Get-ChildItem $root -File).Count;if($actual -ne 100){throw "Source count after cancel: $actual"}
 # Connect a separate source directory while keeping the destination map.
 $external=Join-Path $out '받은자료';New-Item -ItemType Directory -Force $external|Out-Null
 foreach($n in @('외부문서.txt','별도견적.txt')){[IO.File]::WriteAllText((Join-Path $external $n),'원본 독립 탐색 검토용')}
 Invoke-Name '원본 폴더 변경';$dialog=[IntPtr]::Zero
 for($i=0;$i -lt 60;$i++){$dialog=[ReviewWin]::Dialog($p.MainWindowHandle);if($dialog -ne [IntPtr]::Zero){break};Start-Sleep -Milliseconds 100}
 if($dialog -eq [IntPtr]::Zero){throw 'Source picker missing'};Start-Sleep -Seconds 1
 $edit=[ReviewWin]::GetDlgItem($dialog,1152);[void][ReviewWin]::SendMessage($edit,0x000C,[IntPtr]::Zero,$external)
 $ok=[ReviewWin]::GetDlgItem($dialog,1);[void][ReviewWin]::Send($ok,0x00F5,[IntPtr]::Zero,[IntPtr]::Zero)
 $ready=$false;for($i=0;$i -lt 60;$i++){if(Named $window '외부문서.txt 선택'){$ready=$true;break};Start-Sleep -Milliseconds 100};if(-not $ready){throw 'Separate source not loaded'}
 $selection=Named $window '보이는 파일 전체 선택';$selection.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Toggle();Capture '07-independent-source'
 # Validate the new views inside the real packaged WebView, preserving selected source files.
 Click-ButtonName '탐색기'
 Click-ButtonName '다중 모드'
 $panes=Wait-Named $window '탐색 패널 수'
 $panes.SetFocus();[System.Windows.Forms.SendKeys]::SendWait('{END}');Start-Sleep -Milliseconds 400
 $null=Wait-Named $window '패널 4 크게 보기'
 Capture '08-four-pane-explorer'
 # Exercise the enlarged work area at a representative Windows window size.
 [void][ReviewWin]::ShowWindow($p.MainWindowHandle,9)
 if(-not [ReviewWin]::SetWindowPos($p.MainWindowHandle,[IntPtr]::Zero,10,10,1366,768,0x0040)){throw 'Could not size the review window'}
 Start-Sleep -Milliseconds 500
 if(-not (Named $window '작업 화면 복원')){Invoke-Name '탐색 영역 확대'}
 $null=Wait-Named $window '작업 화면 복원'
 $null=Wait-Named $window '현재 위치'
 $review=Wait-Named $window '2개 이동 검토'
 if($review.Current.IsEnabled){throw 'Enlarged review skipped destination choice'}
 Invoke-Name '탐색 위치 사용'
 Capture '08-expanded-move-review-1366'
 Invoke-Name '2개 이동 검토'
 $null=Wait-Named $window '파일 이동 승인'
 [System.Windows.Forms.SendKeys]::SendWait('{ESC}');Start-Sleep -Milliseconds 350
 if((Get-ChildItem $external -File).Count -ne 2){throw 'Cancelling enlarged review changed external source files'}
 Invoke-Name '작업 화면 복원'
 [void][ReviewWin]::ShowWindow($p.MainWindowHandle,3);Start-Sleep -Milliseconds 400
 Click-ButtonName '관계 그래프';Start-Sleep -Milliseconds 400
 $null=Wait-Named $window '관계 연결 기준'
 if(@((Names)|Where-Object {$_ -like '*읽은 항목*개*표시*'}).Count -eq 0){throw 'Relationship graph summary missing'}
 Capture '09-relationship-graph'
 Click-ButtonName '폴더 타일';Start-Sleep -Milliseconds 400
 if(@((Names)|Where-Object {$_ -like '*면적은 읽은 파일 수 기준*'}).Count -eq 0){throw 'Folder tile count summary missing'}
 Capture '10-folder-tiles'
 if((Get-ChildItem $root -File).Count -ne 100){throw 'View switching modified source files'}
 @{version=(Get-Content apps/minfolder/src-tauri/tauri.conf.json | ConvertFrom-Json).version;firstSourceObservedMs=$firstSourceMs;timingScope='Picker confirmation to UIAutomation detection; local runner disk, OS cache uncontrolled';candidateBuild=$true;fourExplorerPanes=$true;expandedReviewWindow="1366x768";relationshipGraph=$true;folderTiles=$true;automaticRecommendation=$recommended;compactSource=$true;recommendationEvidence=$evidence;bulkExpansion=$true;sourceFileCount=$actual;createdFolder=(Test-Path -LiteralPath $createdFolder -PathType Container);connected=$connected;screen=@{width=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Width;height=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Height};names=(Names)}|ConvertTo-Json -Depth 5|Set-Content (Join-Path $out 'review.json')
}catch{Capture '99-failure';(Names)|ConvertTo-Json|Set-Content (Join-Path $out 'error-names.json');throw}finally{Get-Process minfolder -ErrorAction SilentlyContinue|Stop-Process -Force}

# Exercise the passive /UPDATE arguments used by 0.7.2, including relaunch.
$installer=(Get-ChildItem 'apps/minfolder/src-tauri/target/release/bundle/nsis/*-setup.exe' | Select-Object -First 1).FullName
$installDir=Join-Path $env:RUNNER_TEMP 'MinFolder-update-check'
$setup=Start-Process -FilePath $installer -ArgumentList "/P /UPDATE /R /D=$installDir" -PassThru
try{
 $deadline=(Get-Date).AddMinutes(2)
 while(-not $setup.HasExited -and (Get-Date) -lt $deadline){
  $setup.Refresh()
  if($setup.MainWindowHandle -ne [IntPtr]::Zero){throw 'An installer window appeared during the update'}
  Start-Sleep -Milliseconds 100
 }
 if(-not $setup.HasExited -or $setup.ExitCode -ne 0){throw 'Update installer failed to finish'}
 $installed=Join-Path $installDir 'minfolder.exe'
 if(-not (Test-Path -LiteralPath $installed)){throw 'Updated executable missing'}
 for($i=0;$i -lt 60;$i++){
  $reopened=Get-Process minfolder -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $installed }
  if($reopened){break}
  Start-Sleep -Milliseconds 250
 }
 if(-not $reopened){throw 'Updated app did not relaunch'}
 Write-Output 'Verified silent update and relaunch'
}finally{Get-Process minfolder -ErrorAction SilentlyContinue | Stop-Process -Force}
