; Installateur en ligne : un seul petit fichier, toujours le même, qui télécharge et installe la dernière
; version de Wafari, avec un avancement qui suit vraiment le téléchargement.
; Construit par scripts/web-installer.mjs. La fenêtre est dessinée par ecran.nsh.
Unicode true
ManifestDPIAware true
!include MUI2.nsh
!include LogicLib.nsh
!include nsDialogs.nsh

; Modifiables pour les essais, sans toucher à la vraie appli.
!ifndef REPO
  !define REPO "https://github.com/Gmo657/wafari"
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

SetCompressor /SOLID lzma
Name "Wafari"
Caption "Installation de Wafari"
OutFile "${OUTFILE}"
RequestExecutionLevel user
BrandingText " "

!define MUI_ICON "installateur.ico"
!define MUI_CUSTOMFUNCTION_GUIINIT GuiInit
Page custom PageInstallation
!insertmacro MUI_LANGUAGE "French"

VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=${LANG_FRENCH} "ProductName" "Wafari"
VIAddVersionKey /LANG=${LANG_FRENCH} "FileDescription" "Installation de Wafari (dernière version)"
VIAddVersionKey /LANG=${LANG_FRENCH} "FileVersion" "${VERSION}.0"
VIAddVersionKey /LANG=${LANG_FRENCH} "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=${LANG_FRENCH} "LegalCopyright" " "

!include "ecran.nsh"

Var Dernier
Var Web

; Depuis un minuteur, « Quit » laisse la fenêtre ouverte : il faut lui demander de se fermer.
!macro FermerFenetre
  ; Demande à la fenêtre 3D de se fermer avant de fermer l'installateur.
  FileOpen $R8 "$PLUGINSDIR\stop" w
  FileClose $R8
  Sleep 600
  SendMessage $HWNDPARENT ${WM_CLOSE} 0 0
!macroend

; Télécharge en arrière-plan et écrit l'avancement (0 à 100) dans « pct », puis « ok » ou « ko » dans « fin ».
; L'adresse vient de latest.json et doit appartenir à notre dépôt.
Function Telecharger
  InitPluginsDir
  Delete "$PLUGINSDIR\pct"
  Delete "$PLUGINSDIR\fin"
  Delete "$PLUGINSDIR\setup.exe"
  System::Call 'kernel32::SetEnvironmentVariable(t "MAJ_DIR", t "$PLUGINSDIR")'
  ExecShell "" "$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" `-NoProfile -NonInteractive -WindowStyle Hidden -Command "$$ErrorActionPreference='Stop'; $$d=$$env:MAJ_DIR; try { [Net.ServicePointManager]::SecurityProtocol=3072; $$g='${REPO}/releases'; $$p='windows-x86_64'; try{ if([Runtime.InteropServices.RuntimeInformation]::OSArchitecture -eq 'Arm64'){ $$p='windows-aarch64' } }catch{}; $$j=(New-Object Net.WebClient).DownloadString($$g+'/latest/download/latest.json') | ConvertFrom-Json; $$u=$$j.platforms.$$p.url; if(-not $$u){ $$u=$$j.platforms.'windows-x86_64'.url }; if($$u -notlike ($$g+'/download/*')){throw 'adresse'}; $$r=[Net.WebRequest]::Create($$u).GetResponse(); $$t=$$r.ContentLength; $$s=$$r.GetResponseStream(); $$f=[IO.File]::Create($$d+'\setup.exe'); $$b=New-Object byte[] 32768; $$n=0; while(($$k=$$s.Read($$b,0,$$b.Length)) -gt 0){ $$f.Write($$b,0,$$k); $$n+=$$k; try{[IO.File]::WriteAllText($$d+'\pct',[string][int][math]::Floor(100*$$n/$$t))}catch{} }; $$f.Close(); if($$n -ne $$t){throw 'incomplet'}; $$v='ok' } catch { $$v='ko' }; [IO.File]::WriteAllText($$d+'\fin',$$v)"` SW_HIDE
FunctionEnd

; Fenêtre 3D : Edge en mode application, servie par serveur.ps1. Si Edge manque ou ne s'ouvre pas,
; on garde la fenêtre classique, qui fonctionne exactement comme avant.
; Attend que la fenêtre dise « ok » ou « ko » (au plus 15 s). Résultat dans $R9 (vide : rien reçu).
Function AttendreWeb
  StrCpy $R8 0
  attendreweb:
  Sleep 150
  IntOp $R8 $R8 + 1
  Push "web"
  Call Lire
  Pop $R9
  ${If} $R9 == ""
  ${AndIf} $R8 < 100
    Goto attendreweb
  ${EndIf}
FunctionEnd

; Ouvre la fenêtre 3D : un vrai programme Windows (wafari-ui.exe), sans page web, qui rejoue l'animation pré-calculée.
; La fenêtre de l'installateur est cachée tout de suite (une seule fenêtre à l'écran) ; si la 3D ne s'ouvre pas, on la remontre.
Function LancerWeb
  StrCpy $Web "non"
  InitPluginsDir
  SetOutPath "$PLUGINSDIR"
  File "ui\target\release\wafari-ui.exe"
  File "ui\assets\installation.pack"
  Delete "$PLUGINSDIR\web"
  Delete "$PLUGINSDIR\stop"
  Delete "$PLUGINSDIR\ferme"
  Delete "$PLUGINSDIR\etat"
  Delete "$PLUGINSDIR\act_annuler"
  Delete "$PLUGINSDIR\act_telecharger"
  Delete "$PLUGINSDIR\act_pret"
  Exec '"$PLUGINSDIR\wafari-ui.exe" --dir "$PLUGINSDIR"'
  Call AttendreWeb
  ${If} $R9 == "ok"
    StrCpy $Web "oui"
  ${Else}
    ; Pas de fenêtre 3D : on arrête celle qui serait en retard (jamais de fenêtre en double), puis on montre la classique.
    FileOpen $R8 "$PLUGINSDIR\stop" w
    FileClose $R8
    Sleep 800
    Delete "$PLUGINSDIR\stop"
    Call MontrerFenetre
  ${EndIf}
FunctionEnd

; La fenêtre de l'installateur ne doit jamais se voir quand la fenêtre 3D est là : invisible (et sans bouton dans la
; barre des tâches) dès l'ouverture, avant même son affichage. On la remontre seulement si la 3D ne s'ouvre pas.
Var ExStyle
Function CacherFenetre
  Push $0
  System::Call 'user32::GetWindowLong(p $HWNDPARENT, i -20) i .r0'
  StrCpy $ExStyle $0
  IntOp $0 $0 | 0x80020
  System::Call 'user32::SetWindowLong(p $HWNDPARENT, i -20, i r0)'
  System::Call 'user32::SetLayeredWindowAttributes(p $HWNDPARENT, i 0, i 0, i 2)'
  Pop $0
FunctionEnd

Function MontrerFenetre
  System::Call 'user32::SetLayeredWindowAttributes(p $HWNDPARENT, i 0, i 255, i 2)'
  System::Call 'user32::SetWindowLong(p $HWNDPARENT, i -20, i $ExStyle)'
  ShowWindow $HWNDPARENT ${SW_SHOW}
FunctionEnd

; Appelée par MUI avant l'affichage de la fenêtre : on ouvre la 3D tout de suite (la fenêtre classique reste invisible).
Function GuiInit
  Call CacherFenetre
  Call LancerWeb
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

; Lance l'installateur téléchargé. $0 : « ok » ou « ko ».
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
  ${If} $Web != "oui"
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

Function Fermer
  ${NSD_KillTimer} Fermer
  SetErrorLevel 0
  !insertmacro FermerFenetre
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

; Fenêtre 3D : on attend que l'affichage (15 s minimum) soit terminé, puis on ouvre Wafari et on ferme.
Function AttendrePret
  ShowWindow $HWNDPARENT ${SW_HIDE}
  ${If} ${FileExists} "$PLUGINSDIR\act_pret"
  ${OrIf} ${FileExists} "$PLUGINSDIR\ferme"
    ${NSD_KillTimer} AttendrePret
    Call LancerWafari
    Call Fermer
  ${EndIf}
FunctionEnd

Function Suivre
  ; Si la fenêtre 3D est fermée, on montre la fenêtre classique : l'installation continue.
  ${If} $Web == "oui"
  ${AndIf} ${FileExists} "$PLUGINSDIR\ferme"
    StrCpy $Web "non"
    Call MontrerFenetre
  ${EndIf}
  ${If} $Web == "oui"
    ShowWindow $HWNDPARENT ${SW_HIDE}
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
    ${Avancer} $1
  ${EndIf}

  Push "fin"
  Call Lire
  Pop $0
  ${If} $0 == ""
    Return
  ${EndIf}
  ${NSD_KillTimer} Suivre

  ${If} $0 != "ok"
  ${OrIfNot} ${FileExists} "$PLUGINSDIR\setup.exe"
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION|MB_TOPMOST "Impossible de télécharger Wafari.$\n$\nVérifie ta connexion Internet, puis réessaie." IDRETRY encore
    SetErrorLevel 1
    !insertmacro FermerFenetre
    Return
    encore:
    StrCpy $Dernier ""
    ${Avancer} 0
    ${NSD_SetText} $Texte "Téléchargement…"
    Call Telecharger
    ${NSD_CreateTimer} Suivre 150
    Return
  ${EndIf}

  ${Avancer} 93
  ${NSD_SetText} $Texte "Installation…"
  Call Installer
  ${If} $0 != "ok"
    MessageBox MB_OK|MB_ICONEXCLAMATION|MB_TOPMOST "L'installation n'a pas abouti. Quitte Wafari s'il est ouvert, puis réessaie."
    SetErrorLevel 1
    !insertmacro FermerFenetre
    Return
  ${EndIf}
  ${Avancer} 100
  ${NSD_SetText} $Texte "Wafari est installé !"
  ${If} $Web == "oui"
    ${NSD_CreateTimer} AttendrePret 200
  ${Else}
    ${NSD_CreateTimer} Fermer 1500
  ${EndIf}
FunctionEnd

; Fenêtre 3D : le téléchargement ne commence qu'au clic sur « Télécharger ». « Annuler » (ou fermer la fenêtre) quitte.
Function Choix
  ${If} $Web == "oui"
    ShowWindow $HWNDPARENT ${SW_HIDE}
  ${EndIf}
  ${If} ${FileExists} "$PLUGINSDIR\act_annuler"
  ${OrIf} ${FileExists} "$PLUGINSDIR\ferme"
    ${NSD_KillTimer} Choix
    SetErrorLevel 1
    !insertmacro FermerFenetre
    Return
  ${EndIf}
  ${If} ${FileExists} "$PLUGINSDIR\act_telecharger"
    ${NSD_KillTimer} Choix
    StrCpy $Dernier ""
    Call Telecharger
    ${NSD_CreateTimer} Suivre 150
  ${EndIf}
FunctionEnd

Function PageInstallation
  nsDialogs::Create 1018
  Pop $Dlg
  Call CreerEcran
  StrCpy $Dernier ""
  ${If} $Web == "oui"
    ShowWindow $HWNDPARENT ${SW_HIDE}
    ${NSD_CreateTimer} Choix 150
  ${Else}
    Call Telecharger
    ${NSD_CreateTimer} Suivre 150
  ${EndIf}
  nsDialogs::Show
FunctionEnd

; Avec la fenêtre, tout se passe dans la page ci-dessus. En mode silencieux (/S), ici.
Section
  ${If} ${Silent}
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
      Call Installer
    ${EndIf}
    ${If} $0 != "ok"
      SetErrorLevel 1
    ${EndIf}
  ${EndIf}
SectionEnd
