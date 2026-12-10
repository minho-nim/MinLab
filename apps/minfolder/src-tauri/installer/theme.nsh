!define MUI_HEADERIMAGE_RIGHT

!macro NSIS_HOOK_PREINSTALL
  SetDetailsPrint textonly
  ${If} $LANGUAGE = ${LANG_KOREAN}
    ${If} $UpdateMode = 1
      !insertmacro MUI_HEADER_TEXT "MinFolder 업데이트" "새 버전을 적용하고 있습니다."
    ${EndIf}
    DetailPrint "MinFolder ${VERSION} 설치 파일을 적용하는 중…"
  ${Else}
    ${If} $UpdateMode = 1
      !insertmacro MUI_HEADER_TEXT "Updating MinFolder" "Applying the new version."
    ${EndIf}
    DetailPrint "Installing MinFolder ${VERSION}…"
  ${EndIf}
  SetDetailsPrint listonly
!macroend

!macro NSIS_HOOK_POSTINSTALL
  SetDetailsPrint both
!macroend
