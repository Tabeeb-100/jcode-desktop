$desktop = [Environment]::GetFolderPath('Desktop')
$target = 'C:\Users\tasne\jcode-desktop\dist\win-unpacked\Jcode.exe'
if (-not (Test-Path $target)) { Write-Output "missing: $target"; exit 1 }
$shell = New-Object -ComObject WScript.Shell
$lnk = $shell.CreateShortcut((Join-Path $desktop 'Jcode.lnk'))
$lnk.TargetPath = $target
$lnk.WorkingDirectory = 'C:\Users\tasne\jcode-desktop\dist\win-unpacked'
$lnk.Description = 'Jcode desktop agent (Claude-style chat UI)'
$lnk.Save()
Write-Output ("shortcut created: " + (Join-Path $desktop 'Jcode.lnk'))
