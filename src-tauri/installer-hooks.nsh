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
