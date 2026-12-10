; BAP-50 – Windows-Installer (NSIS 3, Modern UI 2). Installiert pro Benutzer, ohne Admin-Rechte.
; Aufruf: makensis -DVERSION=3.0.0 -DSRC=dist/win-unpacked -DOUT=dist/BAP-50-3.0.0-Setup.exe installer.nsi
Unicode true
ManifestDPIAware true
SetCompressor /SOLID lzma
SetCompressorDictSize 64

!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!define APP "BAP-50"
!define EXE "BAP-50.exe"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\BAP-50"

Name "${APP} ${VERSION}"
OutFile "${OUT}"
InstallDir "$LOCALAPPDATA\Programs\BAP-50"
InstallDirRegKey HKCU "${UNKEY}" "InstallLocation"
RequestExecutionLevel user
BrandingText "BAP-50 Boom-Bap-Sampler ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1031 "ProductName" "BAP-50"
VIAddVersionKey /LANG=1031 "FileDescription" "BAP-50 Setup"
VIAddVersionKey /LANG=1031 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1031 "ProductVersion" "${VERSION}"
VIAddVersionKey /LANG=1031 "CompanyName" "Orgoner-DE"
VIAddVersionKey /LANG=1031 "LegalCopyright" "BAP-50 · Samples CC0"

!include "MUI2.nsh"
!include "FileFunc.nsh"
!define MUI_ICON "build\icon.ico"
!define MUI_UNICON "build\icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "BAP-50 ${VERSION} installieren"
!define MUI_WELCOMEPAGE_TEXT "Boom-Bap-Sampler mit 380 Klängen, Beat-Generator, Vocals, Shouts und Controller-Unterstützung (APC mini, MPC, Traktor S3, Trigger Finger).$\r$\n$\r$\nDie Installation braucht keine Administratorrechte. Deine Projekte und eigenen Samples bleiben bei Updates erhalten.$\r$\n$\r$\nWeiter zum Fortfahren."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "BAP-50 jetzt starten"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "German"

Function .onInit
  ; läuft BAP-50 noch? (Fenstertitel der App)
  check:
  FindWindow $0 "Chrome_WidgetWin_1" "BAP-50 Boom Bap Sampler"
  StrCmp $0 0 done
  MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "BAP-50 läuft noch. Bitte das Programm schließen (Projekt wird automatisch gespeichert) und „Wiederholen“ wählen." IDRETRY check
  Abort
  done:
FunctionEnd

Section "BAP-50" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  ; alte Programmdateien entfernen (Benutzerdaten liegen in %APPDATA%\BAP-50 und bleiben)
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  File /r "${SRC}\*.*"
  File "/oname=bap50.ico" "build\icon.ico"
  WriteUninstaller "$INSTDIR\BAP-50 deinstallieren.exe"
  CreateShortCut "$DESKTOP\BAP-50.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\bap50.ico" 0
  CreateDirectory "$SMPROGRAMS\BAP-50"
  CreateShortCut "$SMPROGRAMS\BAP-50\BAP-50.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\bap50.ico" 0
  CreateShortCut "$SMPROGRAMS\BAP-50\BAP-50 deinstallieren.lnk" "$INSTDIR\BAP-50 deinstallieren.exe"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "BAP-50 Boom-Bap-Sampler"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "Orgoner-DE"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\bap50.ico"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\BAP-50 deinstallieren.exe"'
  WriteRegStr HKCU "${UNKEY}" "QuietUninstallString" '"$INSTDIR\BAP-50 deinstallieren.exe" /S'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNKEY}" "EstimatedSize" "$0"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\BAP-50.lnk"
  RMDir /r "$SMPROGRAMS\BAP-50"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNKEY}"
  ; Projekte/Samples in %APPDATA%\BAP-50 bleiben erhalten
SectionEnd
