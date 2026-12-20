; Installateur en ligne : un seul petit fichier, toujours le même, qui télécharge et installe la dernière
; version de Wafari. Aucune fenêtre Windows classique : tout ce qu'on voit est la fenêtre native sans bordures
; (wafari-ui.exe, dessinée par installer/ui). Cet installateur-ci reste invisible et ne fait que le travail :
; il lance la fenêtre, télécharge quand on clique sur « Télécharger », installe, puis ouvre Wafari.
; Si la fenêtre ne peut pas s'ouvrir, il télécharge et installe quand même, sans rien afficher.
; Construit par scripts/web-installer.mjs.
Unicode true
SilentInstall silent
; Pas de vérification de somme au lancement : démarre plus vite.
CRCCheck off
!include LogicLib.nsh
!include FileFunc.nsh
!insertmacro GetParameters
!insertmacro GetOptions

; Modifiables pour les essais, sans toucher à la vraie appli.
!ifndef REPO
  !define REPO "https://github.com/Gmo657/wafari"
!endif
; Adresse du fichier latest.json (dans le dépôt, branche principale).
!ifndef LATEST
  !define LATEST "https://raw.githubusercontent.com/Gmo657/wafari/main/latest.json"
!endif
!ifndef EXE
  !define EXE "wafari.exe"
!endif
!ifndef CLE
  !define CLE "Wafari"
!endif
!ifndef ANCIENNE
  !define ANCIENNE ""
!endif
!define NOM "Wafari"

; Les images de l'animation (JPEG) ne se compressent pas : on ne perd pas de temps à les décompresser.
SetCompressor zlib
Name "Wafari"
Caption "Installation de Wafari"
OutFile "${OUTFILE}"
RequestExecutionLevel user
BrandingText " "
Icon "installateur.ico"

LoadLanguageFile "${NSISDIR}\Contrib\Language files\French.nlf"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=${LANG_FRENCH} "ProductName" "Wafari"
VIAddVersionKey /LANG=${LANG_FRENCH} "FileDescription" "Installation de Wafari (dernière version)"
VIAddVersionKey /LANG=${LANG_FRENCH} "FileVersion" "${VERSION}.0"
VIAddVersionKey /LANG=${LANG_FRENCH} "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_FRENCH} "LegalCopyright" " "

Var Web
Var Dernier

Function Telecharger
  InitPluginsDir
  Delete "$PLUGINSDIR\pct"
  Delete "$PLUGINSDIR\fin"
  Delete "$PLUGINSDIR\setup.exe"
  System::Call 'kernel32::SetEnvironmentVariable(t "MAJ_DIR", t "$PLUGINSDIR")'
  ; PowerShell est lancé directement (CreateProcess, sans fenêtre) : ExecShell ne le démarrait pas toujours (Windows récents).
  Push $0
  Push $1
  Push $2
  Push $R7
  Push $R8
  Push $R9
  StrCpy $R9 `"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -WindowStyle Hidden -Command "$$ErrorActionPreference='Stop'; $$d='$PLUGINSDIR'; try { [Net.ServicePointManager]::SecurityProtocol=3072; $$g='${REPO}/releases'; $$p='windows-x86_64'; try{ if([Runtime.InteropServices.RuntimeInformation]::OSArchitecture -eq 'Arm64'){ $$p='windows-aarch64' } }catch{}; $$j=(New-Object Net.WebClient).DownloadString('${LATEST}') | ConvertFrom-Json; $$u=$$j.platforms.$$p.url; if(-not $$u){ $$u=$$j.platforms.'windows-x86_64'.url }; if($$u -notlike ($$g+'/download/*')){throw 'adresse'}; $$r=[Net.WebRequest]::Create($$u).GetResponse(); $$t=$$r.ContentLength; $$s=$$r.GetResponseStream(); $$f=[IO.File]::Create($$d+'\setup.exe'); $$b=New-Object byte[] 32768; $$n=0; while((($$t -le 0) -or ($$n -lt $$t)) -and (($$k=$$s.Read($$b,0,$$b.Length)) -gt 0)){ $$f.Write($$b,0,$$k); $$n+=$$k; if($$t -gt 0){ try{[IO.File]::WriteAllText($$d+'\pct',[string][int][math]::Floor(100*$$n/$$t))}catch{} } }; $$f.Close(); $$s.Close(); $$r.Close(); if(($$t -gt 0) -and ($$n -ne $$t)){throw 'incomplet'}; $$v='ok' } catch { $$v='ko'; try{[IO.File]::WriteAllText($$d+'\erreur',[string]$$_)}catch{} }; [IO.File]::WriteAllText($$d+'\fin',$$v)"`
  !ifdef DIAG
    ; Diagnostic (tests CI) : garde la sortie de PowerShell dans ps.log
    StrCpy $R9 `"$SYSDIR\cmd.exe" /c "$R9 > "$PLUGINSDIR\ps.log" 2>&1"`
  !endif
  System::Alloc 68
  Pop $R7
  System::Call '*$R7(i 68)'
  System::Alloc 32
  Pop $R8
  System::Call 'kernel32::CreateProcessW(p 0, t R9, p 0, p 0, i 0, i 0x08000000, p 0, p 0, p R7, p R8) i .r0'
  ; Trace de diagnostic : résultat de CreateProcess (0 = échec).
  FileOpen $1 "$PLUGINSDIR\lance" w
  FileWrite $1 "CreateProcess=$0"
  FileClose $1
  ${If} $0 != 0
    System::Call '*$R8(p .r1, p .r2)'
    System::Call 'kernel32::CloseHandle(p r1)'
    System::Call 'kernel32::CloseHandle(p r2)'
  ${Else}
    ExecShell "" "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" `-NoProfile -NonInteractive -WindowStyle Hidden -Command "$$ErrorActionPreference='Stop'; $$d='$PLUGINSDIR'; try { [Net.ServicePointManager]::SecurityProtocol=3072; $$g='${REPO}/releases'; $$p='windows-x86_64'; try{ if([Runtime.InteropServices.RuntimeInformation]::OSArchitecture -eq 'Arm64'){ $$p='windows-aarch64' } }catch{}; $$j=(New-Object Net.WebClient).DownloadString('${LATEST}') | ConvertFrom-Json; $$u=$$j.platforms.$$p.url; if(-not $$u){ $$u=$$j.platforms.'windows-x86_64'.url }; if($$u -notlike ($$g+'/download/*')){throw 'adresse'}; $$r=[Net.WebRequest]::Create($$u).GetResponse(); $$t=$$r.ContentLength; $$s=$$r.GetResponseStream(); $$f=[IO.File]::Create($$d+'\setup.exe'); $$b=New-Object byte[] 32768; $$n=0; while((($$t -le 0) -or ($$n -lt $$t)) -and (($$k=$$s.Read($$b,0,$$b.Length)) -gt 0)){ $$f.Write($$b,0,$$k); $$n+=$$k; if($$t -gt 0){ try{[IO.File]::WriteAllText($$d+'\pct',[string][int][math]::Floor(100*$$n/$$t))}catch{} } }; $$f.Close(); $$s.Close(); $$r.Close(); if(($$t -gt 0) -and ($$n -ne $$t)){throw 'incomplet'}; $$v='ok' } catch { $$v='ko'; try{[IO.File]::WriteAllText($$d+'\erreur',[string]$$_)}catch{} }; [IO.File]::WriteAllText($$d+'\fin',$$v)"` SW_HIDE
  ${EndIf}
  System::Free $R7
  System::Free $R8
  Pop $R9
  Pop $R8
  Pop $R7
  Pop $2
  Pop $1
  Pop $0
FunctionEnd

Function Lire
  ; Pile : nom du fichier → contenu (vide s'il n'existe pas encore).
  Exch $0
  Push $1
  StrCpy $1 ""
  ClearErrors
  FileOpen $0 "$PLUGINSDIR\$0" r
  ${IfNot} ${Errors}
    FileRead $0 $1
    FileClose $0
  ${EndIf}
  StrCpy $0 $1
  Pop $1
  Exch $0
FunctionEnd

Function Installer
  ; /S /R : sans questions, et ouvre l'appli à la fin.
  ; Déjà installée : /UPDATE remplace les fichiers sans désinstaller d'abord.
  StrCpy $2 "/S"
  ReadRegStr $1 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${CLE}" "UninstallString"
  ${If} $1 == ""
  ${AndIf} "${ANCIENNE}" != ""
    ; Sous son ancien nom : le nouvel installateur la remplace.
    ReadRegStr $1 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${ANCIENNE}" "UninstallString"
  ${EndIf}
  ${If} $1 != ""
    StrCpy $2 "/S /UPDATE"
    ; Les anciennes versions ne savent pas toujours fermer l'appli : on le fait avant.
    nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM ${EXE}'
    Pop $0
    Sleep 800
  ${EndIf}
  ; Avec la fenêtre 3D, c'est elle qui ouvre Wafari à la fin de l'animation ; sinon l'installateur le fait.
  ${If} $Web == "non"
    StrCpy $2 "$2 /R"
  ${EndIf}
  ClearErrors
  ExecWait '"$PLUGINSDIR\setup.exe" $2' $1
  StrCpy $0 "ok"
  ${If} ${Errors}
  ${OrIf} $1 != 0
    StrCpy $0 "ko"
  ${EndIf}
FunctionEnd

; Ouvre Wafari (installé juste avant).
Function LancerWafari
  ReadRegStr $R7 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\${CLE}" "InstallLocation"
  ; Le registre donne parfois le chemin entre guillemets : on les retire.
  StrCpy $R6 $R7 1
  ${If} $R6 == '"'
    StrCpy $R7 $R7 "" 1
  ${EndIf}
  StrLen $R6 $R7
  IntOp $R6 $R6 - 1
  StrCpy $R5 $R7 1 $R6
  ${If} $R5 == '"'
    StrCpy $R7 $R7 $R6
  ${EndIf}
  ${If} $R7 == ""
    StrCpy $R7 "$LOCALAPPDATA\${NOM}"
  ${EndIf}
  ${If} ${FileExists} "$R7\${EXE}"
    Exec '"$R7\${EXE}"'
  ${EndIf}
FunctionEnd

; Donne à la fenêtre l'avancement à afficher (0 à 100).
Function EcrireEtat
  Exch $0
  Push $1
  FileOpen $1 "$PLUGINSDIR\etat" w
  FileWrite $1 $0
  FileClose $1
  Pop $1
  Pop $0
FunctionEnd

; Demande à la fenêtre de se fermer.
Function FermerUI
  FileOpen $R8 "$PLUGINSDIR\fin_chargement" w
  FileClose $R8
  FileOpen $R8 "$PLUGINSDIR\stop" w
  FileClose $R8
  Sleep 300
FunctionEnd

; Télécharge puis installe sans rien afficher (fenêtre absente, ou option /S).
Function SansFenetre
  Call Telecharger
  StrCpy $3 0
  attendre:
  Sleep 200
  IntOp $3 $3 + 1
  Push "fin"
  Call Lire
  Pop $0
  ${If} $0 == ""
  ${AndIf} $3 < 1500
    Goto attendre
  ${EndIf}
  ${If} $0 == "ok"
  ${AndIf} ${FileExists} "$PLUGINSDIR\setup.exe"
    Call Installer
    ${If} $0 == "ok"
      Return
    ${EndIf}
  ${EndIf}
  SetErrorLevel 1
FunctionEnd

Section
  InitPluginsDir
  ${GetParameters} $R0
  ${GetOptions} $R0 "/S" $R1
  ${IfNot} ${Errors}
    ; Mode silencieux demandé (/S) : rien à l'écran, et on n'ouvre pas Wafari.
    StrCpy $Web "silence"
    Call SansFenetre
    Return
  ${EndIf}

  ; --- La fenêtre native : on la lance tout de suite ---
  StrCpy $Web "non"
  SetOutPath "$PLUGINSDIR"
  File "ui\target\release\wafari-ui.exe"
  Delete "$PLUGINSDIR\fin_chargement"
  ; Icône de chargement, tout de suite : les images de l'animation (gros fichier) sont copiées pendant ce temps.
  Exec '"$PLUGINSDIR\wafari-ui.exe" --chargement --dir "$PLUGINSDIR"'
  SetCompress off
  File "ui\assets\installation.pack"
  Delete "$PLUGINSDIR\web"
  Delete "$PLUGINSDIR\stop"
  Delete "$PLUGINSDIR\ferme"
  Delete "$PLUGINSDIR\etat"
  Delete "$PLUGINSDIR\act_annuler"
  Delete "$PLUGINSDIR\act_telecharger"
  Delete "$PLUGINSDIR\act_pret"
  Exec '"$PLUGINSDIR\wafari-ui.exe" --dir "$PLUGINSDIR"'

  ; Attend qu'elle soit affichée (au plus 15 s). Sinon : on installe quand même, sans rien afficher.
  StrCpy $4 0
  demarrage:
  Sleep 100
  IntOp $4 $4 + 1
  Push "web"
  Call Lire
  Pop $0
  ${If} $0 == "ok"
    Goto choix
  ${EndIf}
  ${If} $0 == "ko"
  ${OrIf} $4 > 150
    Call FermerUI
    Call SansFenetre
    Return
  ${EndIf}
  Goto demarrage

  ; --- Boutons « Annuler » / « Télécharger » ---
  choix:
  StrCpy $Web "oui"
  ; La fenêtre est affichée : l'icône de chargement peut disparaître.
  FileOpen $R8 "$PLUGINSDIR\fin_chargement" w
  FileClose $R8
  attente_clic:
  Sleep 100
  ${If} ${FileExists} "$PLUGINSDIR\act_annuler"
  ${OrIf} ${FileExists} "$PLUGINSDIR\ferme"
    SetErrorLevel 1
    Call FermerUI
    Return
  ${EndIf}
  ${IfNot} ${FileExists} "$PLUGINSDIR\act_telecharger"
    Goto attente_clic
  ${EndIf}

  ; --- Téléchargement (le pourcentage suit le vrai téléchargement) ---
  essai:
  StrCpy $Dernier ""
  Call Telecharger
  suivi:
  Sleep 150
  ${If} ${FileExists} "$PLUGINSDIR\ferme"
    StrCpy $Web "non"
  ${EndIf}
  Push "pct"
  Call Lire
  Pop $0
  ${If} $0 != ""
  ${AndIf} $0 != $Dernier
    StrCpy $Dernier $0
    ; Le téléchargement occupe les 90 premiers pour cent, l'installation la fin.
    IntOp $1 $0 * 9
    IntOp $1 $1 / 10
    Push $1
    Call EcrireEtat
  ${EndIf}
  Push "fin"
  Call Lire
  Pop $0
  ${If} $0 == ""
    Goto suivi
  ${EndIf}
  ${If} $0 != "ok"
  ${OrIfNot} ${FileExists} "$PLUGINSDIR\setup.exe"
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST "Impossible de télécharger Wafari.$\n$\nVérifie ta connexion Internet, puis réessaie." IDRETRY essai
    SetErrorLevel 1
    Call FermerUI
    Return
  ${EndIf}

  ; --- Installation ---
  Push 93
  Call EcrireEtat
  Call Installer
  ${If} $0 != "ok"
    MessageBox MB_OK|MB_ICONEXCLAMATION|MB_TOPMOST "L'installation n'a pas abouti. Quitte Wafari s'il est ouvert, puis réessaie."
    SetErrorLevel 1
    Call FermerUI
    Return
  ${EndIf}
  Push 100
  Call EcrireEtat

  ; --- Fin : la fenêtre finit son animation (15 s minimum), puis on ouvre Wafari ---
  ${If} $Web != "oui"
    Return   ; la fenêtre a été fermée : le setup a déjà ouvert Wafari (/R)
  ${EndIf}
  fin_attente:
  Sleep 200
  ${IfNot} ${FileExists} "$PLUGINSDIR\act_pret"
  ${AndIfNot} ${FileExists} "$PLUGINSDIR\ferme"
    Goto fin_attente
  ${EndIf}
  Call LancerWafari
  Call FermerUI
SectionEnd
