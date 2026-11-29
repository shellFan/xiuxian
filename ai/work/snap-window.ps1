param([string]$OutPng = "", [int]$W = 0, [int]$H = 0)
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class W46 {
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int hh, bool repaint);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  public struct RECT { public int Left; public int Top; public int Right; public int Bottom; }
}
"@
$p = Get-Process electron -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 -and $_.Path -like '*xiuxian*' } | Select-Object -First 1
if ($p -eq $null) { throw "no xiuxian electron window" }
[W46]::SetForegroundWindow($p.MainWindowHandle) | Out-Null
if ($W -gt 0 -and $H -gt 0) {
  [W46]::MoveWindow($p.MainWindowHandle, 60, 40, $W, $H, $true) | Out-Null
  Write-Output "moved $W x $H"
}
if ($OutPng -ne "") {
  Start-Sleep -Milliseconds 600
  $r = New-Object W46+RECT
  [W46]::GetWindowRect($p.MainWindowHandle, [ref]$r) | Out-Null
  $wd = $r.Right - $r.Left
  $ht = $r.Bottom - $r.Top
  if ($wd -le 0 -or $ht -le 0) { throw "bad rect" }
  $bmp = New-Object System.Drawing.Bitmap($wd, $ht)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($r.Left, $r.Top, 0, 0, $bmp.Size)
  $bmp.Save($OutPng)
  Write-Output "saved $wd x $ht"
}
