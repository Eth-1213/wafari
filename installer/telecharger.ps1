# Télécharge le programme d'installation de la dernière version de Wafari.
# Lancé par Installer-Wafari.exe (web.nsi), sans fenêtre. Il écrit dans le dossier -Dir :
#   setup.exe (le programme), pct (avancement, 0 à 100), fin (« ok » ou « ko »), erreur (le message si « ko »).
param([string]$Dir, [string]$Latest, [string]$Repo)
$ErrorActionPreference = 'Stop'
$v = 'ko'
try {
  [Net.ServicePointManager]::SecurityProtocol = 3072   # TLS 1.2
  $g = "$Repo/releases"
  $p = 'windows-x86_64'
  try { if ([Runtime.InteropServices.RuntimeInformation]::OSArchitecture -eq 'Arm64') { $p = 'windows-aarch64' } } catch {}
  $j = (New-Object Net.WebClient).DownloadString($Latest) | ConvertFrom-Json
  $u = $j.platforms.$p.url
  if (-not $u) { $u = $j.platforms.'windows-x86_64'.url }
  # Seules les adresses de téléchargement des releases du dépôt sont acceptées.
  if ($u -notlike ($g + '/download/*')) { throw 'adresse' }
  $r = [Net.WebRequest]::Create($u).GetResponse()
  $t = $r.ContentLength
  $s = $r.GetResponseStream()
  $f = [IO.File]::Create("$Dir\setup.exe")
  $b = New-Object byte[] 32768
  $n = 0
  # On s'arrête dès que tous les octets sont reçus, sans attendre la fermeture du flux.
  while ((($t -le 0) -or ($n -lt $t)) -and (($k = $s.Read($b, 0, $b.Length)) -gt 0)) {
    $f.Write($b, 0, $k)
    $n += $k
    if ($t -gt 0) { try { [IO.File]::WriteAllText("$Dir\pct", [string][int][math]::Floor(100 * $n / $t)) } catch {} }
  }
  $f.Close(); $s.Close(); $r.Close()
  if (($t -gt 0) -and ($n -ne $t)) { throw 'incomplet' }
  $v = 'ok'
} catch {
  try { [IO.File]::WriteAllText("$Dir\erreur", [string]$_) } catch {}
}
[IO.File]::WriteAllText("$Dir\fin", $v)
