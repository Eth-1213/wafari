# Petit serveur local pour la fenetre 3D de l'installateur : sert animation.html et l'avancement (/etat),
# ouvre Edge en mode application et signale a l'installateur s'il a pu s'ouvrir ("web"), s'il est ferme ("ferme").
# Il s'arrete quand l'installateur cree le fichier "stop". Rien n'ecoute en dehors de cet ordinateur (127.0.0.1).
param([string]$Dir, [string]$Mode = '')
$ErrorActionPreference = 'Stop'
function Ecrire($nom, $v) { try { [IO.File]::WriteAllText("$Dir\$nom", $v) } catch {} }
$l = $null; $e = $null
try {
  $edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") |
    Where-Object { Test-Path $_ } | Select-Object -First 1
  if (-not $edge) { Ecrire 'web' 'ko'; exit }
  $l = New-Object Net.HttpListener
  $port = 0
  foreach ($i in 1..30) {
    $p = Get-Random -Minimum 49200 -Maximum 65000
    try { $l.Prefixes.Clear(); $l.Prefixes.Add("http://127.0.0.1:$p/"); $l.Start(); $port = $p; break } catch {}
  }
  if (-not $port) { Ecrire 'web' 'ko'; exit }
  $html = [IO.File]::ReadAllBytes("$Dir\animation.html")
  $e = Start-Process -FilePath $edge -PassThru -ArgumentList @(
    "--app=http://127.0.0.1:$port/$(if ($Mode -eq 'desinstaller') { '?desinstaller' })", '--window-size=480,600', "--user-data-dir=$Dir\edge",
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-features=Translate')
  Ecrire 'web' 'ok'
  $t = $l.GetContextAsync()
  while (-not (Test-Path "$Dir\stop") -and (Test-Path "$Dir\animation.html")) {
    if ($t.Wait(150)) {
      $c = $t.Result
      $t = $l.GetContextAsync()
      try {
        if ($c.Request.Url.AbsolutePath -eq '/action') {
          # Choix fait dans la fenetre : telecharger, annuler, ou pret (affichage termine).
          $x = [string]$c.Request.QueryString['x']
          if ($x -in @('telecharger', 'desinstaller', 'annuler', 'pret')) {
            if ($x -eq 'desinstaller') { Ecrire 'garde' $(if ([string]$c.Request.QueryString['garde'] -eq '0') { '0' } else { '1' }) }
            Ecrire "act_$x" '1'
          }
          $b = [byte[]]@()
          $c.Response.ContentType = 'text/plain'
        } elseif ($c.Request.Url.AbsolutePath -eq '/etat') {
          $v = ''
          try { $v = [IO.File]::ReadAllText("$Dir\etat").Trim() } catch {}
          $b = [Text.Encoding]::UTF8.GetBytes($v)
          $c.Response.ContentType = 'text/plain'
        } else {
          $b = $html
          $c.Response.ContentType = 'text/html; charset=utf-8'
        }
        $c.Response.Headers.Add('Cache-Control', 'no-store')
        $c.Response.OutputStream.Write($b, 0, $b.Length)
      } catch {} finally { try { $c.Response.Close() } catch {} }
    }
    if ($e.HasExited -and -not (Test-Path "$Dir\ferme")) { Ecrire 'ferme' '1' }
  }
} catch { Ecrire 'web' 'ko' }
finally {
  try { if ($e -and -not $e.HasExited) { & "$env:SystemRoot\System32\taskkill.exe" /T /F /PID $e.Id | Out-Null } } catch {}
  try { if ($l) { $l.Stop() } } catch {}
}
