# Fenetre native sans bords (WebView2, le meme moteur que Wafari) pour l'installateur et le desinstalleur.
# Meme protocole que serveur.ps1 (fichiers dans -Dir) : "web" (ok/ko), "etat", "act_*", "garde", "ferme", "stop".
# Si quelque chose manque (WebView2 absent...), on ecrit "web" = "ko" et l'appelant essaie Edge, puis la fenetre classique.
param([string]$Dir, [string]$Bin = '', [string]$Mode = '')
$ErrorActionPreference = 'Stop'
if (-not $Bin) { $Bin = "$Dir\wv2" }
function Ecrire($nom, $v) { try { [IO.File]::WriteAllText("$Dir\$nom", $v) } catch {} }
try {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class WafariNat {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("gdi32.dll")] public static extern IntPtr CreateRoundRectRgn(int a, int b, int c, int d, int e, int f);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr LoadLibrary(string p);
}
'@
  [void][WafariNat]::SetProcessDPIAware()
  $arch = if ([Environment]::Is64BitProcess) { 'x64' } else { 'x86' }
  $loader = if ($arch -eq 'x64') { "$Bin\runtimes\win-x64\native\WebView2Loader.dll" } else { "$Bin\runtimes\win-x86\native\WebView2Loader.dll" }
  if (-not [WafariNat]::LoadLibrary($loader)) { throw 'WebView2Loader introuvable' }
  Add-Type -Path "$Bin\Microsoft.Web.WebView2.Core.dll"
  Add-Type -Path "$Bin\Microsoft.Web.WebView2.WinForms.dll"
  [Windows.Forms.Application]::EnableVisualStyles()

  $g = [Drawing.Graphics]::FromHwnd([IntPtr]::Zero); $k = $g.DpiX / 96; $g.Dispose()
  $w = [int](480 * $k); $h = [int](600 * $k)
  $f = New-Object Windows.Forms.Form
  $f.FormBorderStyle = 'None'; $f.StartPosition = 'CenterScreen'; $f.ShowInTaskbar = $true
  $f.ClientSize = New-Object Drawing.Size($w, $h); $f.BackColor = [Drawing.Color]::Black
  $f.Text = if ($Mode -eq 'desinstaller') { 'Desinstaller Wafari' } else { 'Wafari' }
  $f.Region = [Drawing.Region]::FromHrgn([WafariNat]::CreateRoundRectRgn(0, 0, $w + 1, $h + 1, [int](26 * $k), [int](26 * $k)))

  $wv = New-Object Microsoft.Web.WebView2.WinForms.WebView2
  $cp = New-Object Microsoft.Web.WebView2.WinForms.CoreWebView2CreationProperties
  $cp.UserDataFolder = "$Dir\wv2data"
  $wv.CreationProperties = $cp
  $wv.DefaultBackgroundColor = [Drawing.Color]::Black
  $wv.Dock = 'Fill'
  $f.Controls.Add($wv)

  $script:Dir = $Dir; $script:f = $f; $script:fin = $false
  $script:dx = 0; $script:dy = 0; $script:p0 = $null; $script:l0 = $null
  $q = if ($Mode -eq 'desinstaller') { '?desinstaller' } else { '' }

  $wv.add_CoreWebView2InitializationCompleted({
    param($s, $e)
    if (-not $e.IsSuccess) { Ecrire 'web' 'ko'; $script:fin = $true; $script:f.Close(); return }
    $c = $s.CoreWebView2
    $c.Settings.AreDefaultContextMenusEnabled = $false
    $c.Settings.AreDevToolsEnabled = $false
    $c.Settings.IsStatusBarEnabled = $false
    $c.Settings.IsZoomControlEnabled = $false
    $c.Settings.AreBrowserAcceleratorKeysEnabled = $false
    $c.SetVirtualHostNameToFolderMapping('wafari.local', $script:Dir, [Microsoft.Web.WebView2.Core.CoreWebView2HostResourceAccessKind]::Allow)
    $c.add_WebMessageReceived({
      param($s2, $e2)
      $m = $e2.TryGetWebMessageAsString()
      if ($m -eq 'drag') {
        $script:p0 = [Windows.Forms.Cursor]::Position; $script:l0 = $script:f.Location; $script:dt.Start()
      } elseif ($m -like 'action:*') {
        $p = $m.Split(':'); $x = $p[1]
        if ($x -in @('telecharger', 'desinstaller', 'annuler', 'pret')) {
          if ($x -eq 'desinstaller') { Ecrire 'garde' $(if ($p.Count -gt 2 -and $p[2] -eq '0') { '0' } else { '1' }) }
          Ecrire "act_$x" '1'
        }
      }
    })
    $c.add_NavigationCompleted({
      param($s3, $e3)
      if ($e3.IsSuccess) { Ecrire 'web' 'ok' } else { Ecrire 'web' 'ko'; $script:fin = $true; $script:f.Close() }
    })
    $c.Navigate("https://wafari.local/animation.html$($script:q)")
  })
  $script:q = $q

  # Deplacement de la fenetre : la page signale le debut ("drag"), on suit la souris tant que le bouton est enfonce.
  $script:dt = New-Object Windows.Forms.Timer; $script:dt.Interval = 10
  $script:dt.add_Tick({
    if ([Windows.Forms.Control]::MouseButtons -ne 'Left') { $script:dt.Stop(); return }
    $c = [Windows.Forms.Cursor]::Position
    $script:f.Location = New-Object Drawing.Point(($script:l0.X + $c.X - $script:p0.X), ($script:l0.Y + $c.Y - $script:p0.Y))
  })
  # L'installateur cree "stop" quand il a fini : on ferme.
  $st = New-Object Windows.Forms.Timer; $st.Interval = 150
  $st.add_Tick({ if ((Test-Path "$($script:Dir)\stop") -or -not (Test-Path "$($script:Dir)\animation.html")) { $script:fin = $true; $script:f.Close() } })
  $st.Start()
  $f.add_FormClosed({ if (-not $script:fin) { Ecrire 'ferme' '1' } })
  $f.add_Shown({ $f.Activate(); [void]$wv.EnsureCoreWebView2Async() })
  [Windows.Forms.Application]::Run($f)
} catch { Ecrire 'web' 'ko' }
finally {
  # Les processus de WebView2 gardent des fichiers ouverts : on les arrete pour que le dossier temporaire puisse etre supprime.
  try {
    Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" |
      Where-Object { $_.CommandLine -like "*$Dir\wv2data*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
  } catch {}
}
