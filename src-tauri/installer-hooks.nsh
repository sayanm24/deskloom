; On a real uninstall (not an update), put the normal pointer and wallpaper back.
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $UpdateMode <> 1
    System::Call 'user32::SystemParametersInfoW(i 0x57, i 0, p 0, i 0)'
    System::Call 'user32::SystemParametersInfoW(i 0x14, i 0, p 0, i 0)'
  ${EndIf}
!macroend
