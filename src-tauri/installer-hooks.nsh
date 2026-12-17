; L'installeur ne réussit pas toujours à fermer l'appli (la fermer ne fait que la réduire) : on le fait avant,
; pour une mise à jour comme pour une désinstallation.
!macro NSIS_HOOK_PREINSTALL
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM "${MAINBINARYNAME}.exe"'
  Pop $0
  Sleep 800
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM "${MAINBINARYNAME}.exe"'
  Pop $0
  Sleep 800
!macroend

; ---------------------------------------------------------------------------------------------
; Menu de désinstallation en 3D (même fenêtre native que l'installateur : wafari-ui.exe, sans page web).
; Quand on lance uninstall.exe à la main (Paramètres > Applications), on affiche d'abord la fenêtre 3D
; (corbeille, « Garder mes données », Annuler / Désinstaller). Au clic, on relance ce même désinstalleur
; en silencieux (/S), puis on efface les données seulement si la case est décochée.
; Rien de tout cela en mise à jour, en mode silencieux ou passif, ni si Edge est absent : on garde alors
; les fenêtres Windows habituelles.
; ---------------------------------------------------------------------------------------------

; Lit la première ligne du fichier « nom » du dossier de travail (vide s'il n'existe pas).
Function un.DesLire
  Exch $0
  Push $1
  StrCpy $1 ""
  ClearErrors
  FileOpen $0 "$PLUGINSDIR\$0" r
  IfErrors fini
  FileRead $0 $1
  FileClose $0
  fini:
  StrCpy $0 $1
  Pop $1
  Exch $0
FunctionEnd

; Pile : motif -> 1 si la ligne de commande contient ce motif, sinon 0.
Function un.DesContient
  Exch $0
  Push $1
  Push $2
  Push $3
  StrLen $2 $0
  StrCpy $3 0
  boucle:
  StrCpy $1 $CMDLINE $2 $3
  StrCmp $1 "" non
  StrCmp $1 $0 oui
  IntOp $3 $3 + 1
  Goto boucle
  oui:
  StrCpy $0 1
  Goto fin
  non:
  StrCpy $0 0
  fin:
  Pop $3
  Pop $2
  Pop $1
  Exch $0
FunctionEnd

Function un.DesEtat
  Exch $0
  Push $1
  FileOpen $1 "$PLUGINSDIR\etat" w
  FileWrite $1 $0
  FileClose $1
  Pop $1
  Pop $0
FunctionEnd

; Journal des durées (%TEMP%\wafari-install.log).
Function un.LogT
  Exch $R0
  Push $R1
  Push $R2
  System::Call 'kernel32::GetTickCount()i.R1'
  FileOpen $R2 "$TEMP\wafari-install.log" a
  FileSeek $R2 0 END
  FileWrite $R2 "$R1 $R0$\r$\n"
  FileClose $R2
  Pop $R2
  Pop $R1
  Pop $R0
FunctionEnd

Function un.DesFermer
  FileOpen $0 "$PLUGINSDIR\stop" w
  FileClose $0
  Sleep 700
FunctionEnd

; Attend « ok » ou « ko » de la fenêtre (au plus 15 s) : empile « ok » ou autre chose.
Function un.DesAttendreWeb
  Push $1
  Push $0
  StrCpy $1 0
  attendre:
  Sleep 150
  IntOp $1 $1 + 1
  Push "web"
  Call un.DesLire
  Pop $0
  StrCmp $0 "ok" fini
  StrCmp $0 "ko" fini
  IntCmp $1 100 fini attendre fini
  fini:
  Exch $0
  Exch
  Pop $1
FunctionEnd

; MUI définit déjà un.onGUIInit : il appelle celle-ci à l'ouverture du désinstalleur.
!define MUI_CUSTOMFUNCTION_UNGUIINIT un.DesGUIInit
Function un.DesGUIInit
  IfSilent sortie
  Push "/P"
  Call un.DesContient
  Pop $0
  StrCmp $0 1 sortie
  Push "/UPDATE"
  Call un.DesContient
  Pop $0
  StrCmp $0 1 sortie
  IfFileExists "$INSTDIR\uninstall\wafari-ui.exe" 0 sortie
  IfFileExists "$INSTDIR\uninstall\desinstallation.pack" 0 sortie

  InitPluginsDir
  ; Une seule fenêtre à l'écran : on cache celle du désinstalleur tout de suite (on la remontre si la 3D échoue).
  ShowWindow $HWNDPARENT ${SW_HIDE}
  ; On travaille sur une copie : le programme en cours ne doit pas bloquer la suppression du dossier d'installation.
  CopyFiles /SILENT "$INSTDIR\uninstall\wafari-ui.exe" "$PLUGINSDIR\wafari-ui.exe"
  CopyFiles /SILENT "$INSTDIR\uninstall\desinstallation.pack" "$PLUGINSDIR\desinstallation.pack"
  Delete "$PLUGINSDIR\web"
  Delete "$PLUGINSDIR\stop"
  Delete "$PLUGINSDIR\ferme"
  Delete "$PLUGINSDIR\etat"
  Delete "$PLUGINSDIR\garde"
  Delete "$PLUGINSDIR\act_annuler"
  Delete "$PLUGINSDIR\act_desinstaller"
  Delete "$PLUGINSDIR\act_pret"
  Exec '"$PLUGINSDIR\wafari-ui.exe" --desinstaller --dir "$PLUGINSDIR"'
  Call un.DesAttendreWeb
  Pop $0
  StrCmp $0 "ok" fenetre
  ; Pas de fenêtre 3D : fenêtres Windows habituelles (après avoir arrêté celle qui serait en retard).
  FileOpen $0 "$PLUGINSDIR\stop" w
  FileClose $0
  Sleep 800
  ShowWindow $HWNDPARENT ${SW_SHOW}
  Goto sortie

  fenetre:
  attendrechoix:
  Sleep 150
  IfFileExists "$PLUGINSDIR\act_annuler" annuler
  IfFileExists "$PLUGINSDIR\ferme" annuler
  IfFileExists "$PLUGINSDIR\act_desinstaller" desinstaller
  Goto attendrechoix

  annuler:
  Call un.DesFermer
  Quit

  desinstaller:
  Push "garde"
  Call un.DesLire
  Pop $2
  Push "40"
  Call un.DesEtat
  ; Même désinstalleur, sans fenêtre. « _?= » : on attend la fin ici.
  Push "desinstallation : debut"
  Call un.LogT
  ExecWait '"$INSTDIR\uninstall.exe" /S _?=$INSTDIR' $3
  Push "desinstallation silencieuse : finie"
  Call un.LogT
  StrCmp $2 "1" garder
  SetShellVarContext current
  RmDir /r "$APPDATA\ch.gmo657.wafari"
  RmDir /r "$LOCALAPPDATA\ch.gmo657.wafari"
  garder:
  ; Le désinstalleur silencieux vient de se terminer : l'antivirus peut garder le fichier un instant, on réessaie.
  StrCpy $4 0
  reessai:
  Delete "$INSTDIR\uninstall.exe"
  IfFileExists "$INSTDIR\uninstall.exe" 0 supprime
  Sleep 500
  IntOp $4 $4 + 1
  IntCmp $4 20 supprime reessai supprime
  supprime:
  RmDir "$INSTDIR\uninstall"
  RmDir "$INSTDIR"
  Push "fichiers supprimes : 100 % ecrit"
  Call un.LogT
  Push "100"
  Call un.DesEtat

  ; On laisse l'animation se terminer (15 s au plus après la fin), puis on ferme tout.
  StrCpy $1 0
  attendrefin:
  Sleep 200
  IntOp $1 $1 + 1
  IfFileExists "$PLUGINSDIR\act_pret" fin
  IfFileExists "$PLUGINSDIR\ferme" fin
  IntCmp $1 150 fin attendrefin fin
  fin:
  Push "act_pret recu : fermeture"
  Call un.LogT
  Call un.DesFermer
  Quit

  sortie:
FunctionEnd

; ---------------------------------------------------------------------------------------------
; Mise à jour : l'appli a ouvert sa fenêtre 3D sans bordures (wafari-ui.exe --maj, dossier temporaire).
; On cache alors la petite fenêtre « passive » de l'installeur pour qu'il ne reste qu'une fenêtre, la sienne.
; ---------------------------------------------------------------------------------------------
!define MUI_CUSTOMFUNCTION_GUIINIT MajGUIInit
Function MajGUIInit
  Push $0
  Push $1
  Push $2
  StrCpy $2 0
  trouve:
  StrCpy $0 $CMDLINE 7 $2
  StrCmp $0 "" fini
  StrCmp $0 "/UPDATE" mise_a_jour
  IntOp $2 $2 + 1
  Goto trouve
  mise_a_jour:
  IfFileExists "$TEMP\wafari-maj\web" 0 fini
  ShowWindow $HWNDPARENT ${SW_HIDE}
  fini:
  Pop $2
  Pop $1
  Pop $0
FunctionEnd
