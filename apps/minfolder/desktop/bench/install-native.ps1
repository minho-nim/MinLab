$ErrorActionPreference='Stop'
$installer=Join-Path $env:MINFOLDER_PERF_OUTPUT 'MinFolder-Setup.exe'
Invoke-WebRequest 'https://github.com/minho-nim/MinLab/releases/download/minfolder-v0.4.1/MinFolder-Setup.exe' -OutFile $installer
if ((Get-FileHash $installer -Algorithm SHA256).Hash.ToLower() -ne 'b08d5507b885f2283417f5edc29a12f86f4a45ebb5bbdb69e5e1fe578a2f76f4') { throw 'Published installer checksum mismatch' }
$install=Join-Path $env:MINFOLDER_PERF_OUTPUT 'installed'
$p=Start-Process $installer -ArgumentList @('/S',"/D=$install") -PassThru -Wait
if($p.ExitCode -ne 0){throw "Installer exit $($p.ExitCode)"}
$app=Get-ChildItem $install -Filter minfolder.exe -Recurse | Select-Object -First 1
if(-not $app){throw 'Installed executable missing'}
Get-Process minfolder -ErrorAction SilentlyContinue | Stop-Process -Force
$env:WEBVIEW2_USER_DATA_FOLDER=Join-Path $env:MINFOLDER_PERF_OUTPUT 'webview-profile'
node apps/minfolder/desktop/bench/native.mjs $app.FullName
if($LASTEXITCODE -ne 0){
  Write-Output 'CDP measurement unavailable; using actual Windows UI Automation.'
  Get-Process minfolder -ErrorAction SilentlyContinue | Stop-Process -Force
  ./apps/minfolder/desktop/bench/native-uia.ps1 -AppPath $app.FullName
}
Remove-Item $installer -Force
Remove-Item $install -Recurse -Force
