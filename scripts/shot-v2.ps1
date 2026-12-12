Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
$g = [System.Drawing.Graphics]::FromImage($bmp)
$pt = New-Object System.Drawing.Point $b.X, $b.Y
$sz = New-Object System.Drawing.Size $b.Width, $b.Height
$g.CopyFromScreen($pt, [System.Drawing.Point]::Empty, $sz)
$out = 'C:\Users\tasne\jcode-desktop\verify-v2-home.png'
$bmp.Save($out)
Write-Output ("saved " + $b.Width + "x" + $b.Height + " -> " + $out)
