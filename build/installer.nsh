; Custom NSIS uninstaller hook for VidCast.
; Prompts the user before deleting downloaded on-demand assets in $INSTDIR\data.
!macro customUnInstall
  IfFileExists "$INSTDIR\data\*.*" 0 +4
    MessageBox MB_YESNO|MB_ICONQUESTION "Remove downloaded VidCast assets and cache in $INSTDIR\data?" /SD IDNO IDNO +2
      RMDir /r "$INSTDIR\data"
!macroend
