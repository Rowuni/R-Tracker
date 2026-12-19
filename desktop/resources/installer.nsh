; Désinstallation sous Windows. Chargé par electron-builder (desktop/resources/installer.nsh).
;
; Depuis Paramètres de Windows > Applications, la personne choisit si ses données partent aussi.
; Elle n'est pas interrogée quand le désinstalleur est silencieux (/S : mise à jour, désinstallation
; depuis R-Tracker, où la question a déjà été posée). Les données restent par défaut.

; Seule la passe qui construit le désinstalleur s'en sert : sinon NSIS refuse la variable inutilisée.
!ifdef BUILD_UNINSTALLER
  Var deleteMyData
!endif

!macro customUnInit
  StrCpy $deleteMyData "0"
  Push $R0
  Push $R1
  Push $0

  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/S" $R1
  ${IfNot} ${Errors}
    Goto skipDataQuestion
  ${EndIf}
  ClearErrors
  ${GetOptions} $R0 "--updated" $R1
  ${IfNot} ${Errors}
    Goto skipDataQuestion
  ${EndIf}
  ClearErrors
  ${GetOptions} $R0 "--delete-app-data" $R1
  ${IfNot} ${Errors}
    Goto skipDataQuestion
  ${EndIf}

  ; Langue de Windows : le français, sinon l'anglais.
  System::Call 'kernel32::GetUserDefaultUILanguage() i.r0'
  IntOp $0 $0 & 0x3FF
  ${If} $0 == 12
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Supprimer aussi vos données R-Tracker (candidatures, réglages, sauvegardes automatiques) ?$\r$\n$\r$\nOui : tout est effacé de cet ordinateur.$\r$\nNon : vos données restent dans $APPDATA\R-Tracker et seront reprises si vous réinstallez R-Tracker.$\r$\n$\r$\nLes sauvegardes enregistrées dans un autre dossier que vous avez choisi ne sont pas touchées." IDNO skipDataQuestion
  ${Else}
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also delete your R-Tracker data (applications, settings, automatic backups)?$\r$\n$\r$\nYes: everything is erased from this computer.$\r$\nNo: your data stays in $APPDATA\R-Tracker and is picked up again if you reinstall R-Tracker.$\r$\n$\r$\nBackups saved in another folder that you chose are not touched." IDNO skipDataQuestion
  ${EndIf}
  StrCpy $deleteMyData "1"

  skipDataQuestion:
  ClearErrors
  Pop $0
  Pop $R1
  Pop $R0
!macroend

!macro customUnInstall
  ${ifNot} ${isUpdated}
    ; Sinon Windows tenterait de lancer, à chaque ouverture de session, un programme disparu.
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "R-Tracker"
    ${If} $deleteMyData == "1"
      RMDir /r "$APPDATA\${APP_FILENAME}"
    ${EndIf}
  ${endIf}
!macroend
