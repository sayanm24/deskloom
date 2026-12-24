; The installer closes a running DeskLoom by force, so the normal pointers come back here. The new version puts the chosen one on again.
!macro NSIS_HOOK_POSTINSTALL
  System::Call 'user32::SystemParametersInfoW(i 0x57, i 0, p 0, i 0)'
!macroend

; On a real uninstall (not an update), put the normal wallpaper back too.
!macro NSIS_HOOK_POSTUNINSTALL
  System::Call 'user32::SystemParametersInfoW(i 0x57, i 0, p 0, i 0)'
  ${If} $UpdateMode <> 1
    System::Call 'user32::SystemParametersInfoW(i 0x14, i 0, p 0, i 0)'
  ${EndIf}
!macroend
