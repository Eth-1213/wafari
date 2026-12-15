; La fenêtre « gros chiffre » de l'installateur : fond sombre, logo, nom, pourcentage en très grand, barre
; arrondie. À utiliser dans une page nsDialogs : Call CreerEcran, puis `${Avancer} 64`. Définir NOM avant.
Var Dlg
Var Dpi
Var Texte
Var Grand
Var Piste
Var Rempli
Var Police

; Une longueur prévue pour un écran à 100 %, ramenée à la taille réelle.
!macro Px VAR VALEUR
  IntOp ${VAR} ${VALEUR} * $Dpi
  IntOp ${VAR} ${VAR} / 96
!macroend

!macro Placer HWND X Y L H
  !insertmacro Px $R1 ${X}
  !insertmacro Px $R2 ${Y}
  !insertmacro Px $R3 ${L}
  !insertmacro Px $R4 ${H}
  System::Call 'user32::SetWindowPos(p ${HWND}, p 0, i R1, i R2, i R3, i R4, i 0x10)'
!macroend

; Coins entièrement ronds (pour la barre).
!macro Arrondir HWND L H
  System::Call 'gdi32::CreateRoundRectRgn(i 0, i 0, i ${L} + 1, i ${H} + 1, i ${H}, i ${H}) p .R5'
  System::Call 'user32::SetWindowRgn(p ${HWND}, p R5, i 1)'
!macroend

!macro Ecrire VAR TAILLE POIDS COULEUR X Y L H TXT
  ${NSD_CreateLabel} 0 0 10 10 "${TXT}"
  Pop ${VAR}
  SetCtlColors ${VAR} ${COULEUR} 1C1C1E
  !insertmacro Placer ${VAR} ${X} ${Y} ${L} ${H}
  !insertmacro Px $R6 ${TAILLE}
  IntOp $R6 0 - $R6
  System::Call 'gdi32::CreateFontW(i R6, i 0, i 0, i 0, i ${POIDS}, i 0, i 0, i 0, i 1, i 0, i 0, i 4, i 0, w "$Police") p .R5'
  SendMessage ${VAR} ${WM_SETFONT} $R5 1
!macroend

Function CreerEcran
  System::Call 'user32::GetDpiForWindow(p $HWNDPARENT) i .s'
  Pop $Dpi
  ${If} $Dpi < 96
    StrCpy $Dpi 96
  ${EndIf}

  ; La fenêtre : petite, centrée, sans les éléments habituels de Windows (reste la barre de titre).
  !insertmacro Px $R3 400
  !insertmacro Px $R4 330
  System::Call '*(i 0, i 0, i R3, i R4) p .R0'
  System::Call 'user32::GetWindowLongW(p $HWNDPARENT, i -16) i .R1'
  System::Call 'user32::AdjustWindowRectEx(p R0, i R1, i 0, i 0)'
  System::Call '*$R0(i .R1, i .R2, i .R5, i .R6)'
  System::Free $R0
  IntOp $R5 $R5 - $R1
  IntOp $R6 $R6 - $R2
  System::Call 'user32::GetSystemMetrics(i 0) i .R1'
  System::Call 'user32::GetSystemMetrics(i 1) i .R2'
  IntOp $R1 $R1 - $R5
  IntOp $R1 $R1 / 2
  IntOp $R2 $R2 - $R6
  IntOp $R2 $R2 / 2
  System::Call 'user32::SetWindowPos(p $HWNDPARENT, p 0, i R1, i R2, i R5, i R6, i 0x14)'
  ; Barre de titre sombre (Windows 11 : de la couleur du fond).
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 20, *i 1, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 35, *i 0x1E1C1C, i 4)'
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 36, *i 0xF7F5F5, i 4)'
  SetCtlColors $HWNDPARENT "" 1C1C1E
  !macro Cacher ID
    GetDlgItem $R0 $HWNDPARENT ${ID}
    ShowWindow $R0 ${SW_HIDE}
  !macroend
  !insertmacro Cacher 1
  !insertmacro Cacher 2
  !insertmacro Cacher 3
  !insertmacro Cacher 1028
  !insertmacro Cacher 1034
  !insertmacro Cacher 1035
  !insertmacro Cacher 1036
  !insertmacro Cacher 1037
  !insertmacro Cacher 1038
  !insertmacro Cacher 1039
  !insertmacro Cacher 1045
  !insertmacro Cacher 1046
  !insertmacro Cacher 1256
  !macroundef Cacher
  !insertmacro Placer $Dlg 0 0 400 330
  SetCtlColors $Dlg "" 1C1C1E

  ; Le logo (celui de l'installateur lui-même).
  ${NSD_CreateIcon} 0 0 10 10 ""
  Pop $R7
  SetCtlColors $R7 "" 1C1C1E
  !insertmacro Placer $R7 32 26 64 64
  System::Call 'kernel32::GetModuleHandleW(p 0) p .R0'
  System::Call 'user32::LoadImageW(p R0, p 103, i 1, i R3, i R4, i 0) p .R1'
  SendMessage $R7 ${STM_SETIMAGE} ${IMAGE_ICON} $R1

  StrCpy $Police "Bahnschrift Condensed"
  !insertmacro Ecrire $R7 46 700 F5F5F7 112 32 272 56 "${NOM}"
  !insertmacro Ecrire $Grand 134 700 0A84FF 28 96 360 140 "0 %"
  StrCpy $Police "Segoe UI"
  !insertmacro Ecrire $Texte 16 600 98989D 32 280 340 26 "Téléchargement…"

  ${NSD_CreateLabel} 0 0 10 10 ""
  Pop $Piste
  SetCtlColors $Piste "" 3A3A3C
  ${NSD_AddStyle} $Piste ${WS_CLIPSIBLINGS}
  !insertmacro Placer $Piste 32 248 336 18
  !insertmacro Arrondir $Piste $R3 $R4
  ${NSD_CreateLabel} 0 0 10 10 ""
  Pop $Rempli
  SetCtlColors $Rempli "" 0A84FF
  ${NSD_AddStyle} $Rempli ${WS_CLIPSIBLINGS}
  ShowWindow $Rempli ${SW_HIDE}
FunctionEnd

; Pile : pourcentage (0 à 100).
Function AfficherAvancement
  Exch $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R4
  Push $R5
  ${NSD_SetText} $Grand "$R0 %"
  ; Copie de l'avancement dans un fichier, lu par la fenêtre 3D quand elle est affichée.
  ClearErrors
  FileOpen $R1 "$PLUGINSDIR\etat" w
  ${IfNot} ${Errors}
    FileWrite $R1 "$R0"
    FileClose $R1
  ${EndIf}
  ${If} $R0 > 0
    !insertmacro Px $R1 32
    !insertmacro Px $R2 248
    !insertmacro Px $R4 18
    !insertmacro Px $R3 336
    IntOp $R3 $R3 * $R0
    IntOp $R3 $R3 / 100
    ${If} $R3 < $R4
      StrCpy $R3 $R4
    ${EndIf}
    !insertmacro Arrondir $Rempli $R3 $R4
    ; La piste est évidée sous le remplissage : l'une ne peut pas cacher l'autre.
    !insertmacro Px $R5 336
    System::Call 'gdi32::CreateRoundRectRgn(i 0, i 0, i R5 + 1, i R4 + 1, i R4, i R4) p .R5'
    System::Call 'gdi32::CreateRoundRectRgn(i 0, i 0, i R3 + 1, i R4 + 1, i R4, i R4) p .s'
    Exch $R2
    System::Call 'gdi32::CombineRgn(p R5, p R5, p R2, i 4)'
    System::Call 'gdi32::DeleteObject(p R2)'
    Pop $R2
    System::Call 'user32::SetWindowRgn(p $Piste, p R5, i 1)'
    System::Call 'user32::SetWindowPos(p $Rempli, p 0, i R1, i R2, i R3, i R4, i 0x50)'
    System::Call 'user32::InvalidateRect(p $Rempli, p 0, i 1)'
  ${Else}
    ShowWindow $Rempli ${SW_HIDE}
  ${EndIf}
  Pop $R5
  Pop $R4
  Pop $R3
  Pop $R2
  Pop $R1
  Pop $R0
FunctionEnd

!macro Avancer VALEUR
  Push ${VALEUR}
  Call AfficherAvancement
!macroend
!define Avancer "!insertmacro Avancer"
