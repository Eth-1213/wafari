# Lance Wafari sur le bureau du runner, photographie la fenêtre et mesure les bords.
param([string]$Exe, [string]$Sortie)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public class W {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int hh, uint f);
  [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int s);
}
"@
[W]::SetProcessDPIAware() | Out-Null
New-Item -ItemType Directory -Force $Sortie | Out-Null
$ecran = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
# Fond magenta plein écran : tout cadre ou ombre autour de Wafari devient visible.
$fond = New-Object System.Windows.Forms.Form
$fond.FormBorderStyle = 'None'; $fond.BackColor = [System.Drawing.Color]::Magenta
$fond.Bounds = $ecran; $fond.TopMost = $false; $fond.Show()
[System.Windows.Forms.Application]::DoEvents()
$p = Start-Process $Exe -PassThru
$h = [IntPtr]::Zero
for ($i = 0; $i -lt 60 -and $h -eq [IntPtr]::Zero; $i++) { Start-Sleep 1; $p.Refresh(); $h = $p.MainWindowHandle }
"Fenêtre trouvée : $h (process terminé : $($p.HasExited))" | Tee-Object "$Sortie/infos.txt" -Append
# Fenêtre déplacée loin des bords de l'écran pour pouvoir mesurer tout son pourtour.
[W]::SetWindowPos($h, [IntPtr]::Zero, 120, 100, 1000, 650, 0x44) | Out-Null
Start-Sleep 12
function Photo($nom) {
  $bmp = New-Object System.Drawing.Bitmap $ecran.Width, $ecran.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($ecran.Location, [System.Drawing.Point]::Empty, $ecran.Size)
  $bmp.Save("$Sortie/$nom.png"); $g.Dispose(); $bmp
}
$bmp = Photo 'ecran'
if ($h -ne [IntPtr]::Zero) {
  $r = New-Object W+RECT; [W]::GetWindowRect($h, [ref]$r) | Out-Null
  $e = New-Object W+RECT; [W]::DwmGetWindowAttribute($h, 9, [ref]$e, 16) | Out-Null
  "GetWindowRect : $($r.L),$($r.T) -> $($r.R),$($r.B)" | Tee-Object "$Sortie/infos.txt" -Append
  "ExtendedFrameBounds : $($e.L),$($e.T) -> $($e.R),$($e.B)" | Tee-Object "$Sortie/infos.txt" -Append
  $m = 40
  $x = [Math]::Max(0, $r.L - $m); $y = [Math]::Max(0, $r.T - $m)
  $w = [Math]::Min($bmp.Width - $x, $r.R - $r.L + 2*$m); $hh = [Math]::Min($bmp.Height - $y, $r.B - $r.T + 2*$m)
  $bmp.Clone((New-Object System.Drawing.Rectangle $x, $y, $w, $hh), $bmp.PixelFormat).Save("$Sortie/fenetre.png")
  # Coin haut-gauche agrandi x6 (sans lissage) et profil de pixels du bord gauche, au milieu de la hauteur.
  $c = New-Object System.Drawing.Rectangle ([Math]::Max(0,$r.L-20)), ([Math]::Max(0,$r.T-20)), 160, 100
  $coin = $bmp.Clone($c, $bmp.PixelFormat)
  $gros = New-Object System.Drawing.Bitmap 960, 600
  $gg = [System.Drawing.Graphics]::FromImage($gros); $gg.InterpolationMode = 'NearestNeighbor'; $gg.PixelOffsetMode = 'Half'
  $gg.DrawImage($coin, 0, 0, 960, 600); $gros.Save("$Sortie/coin-x6.png")
  $ym = [int](($r.T + $r.B) / 2)
  "Profil du bord gauche (y=$ym), x de $($r.L-12) à $($r.L+12) :" | Tee-Object "$Sortie/infos.txt" -Append
  for ($px = [Math]::Max(0,$r.L - 12); $px -le $r.L + 12; $px++) { $c = $bmp.GetPixel($px, $ym); "  x=$px  $($c.R),$($c.G),$($c.B)" | Tee-Object "$Sortie/infos.txt" -Append }
}
$p | Stop-Process -Force -ErrorAction SilentlyContinue
