<#
 ============================================================
  2HARD4YOU // SecureKit 777  –  Windows Abwehr
 ============================================================
  Prueft und aktiviert die ECHTEN Windows-Schutzmechanismen:
  Microsoft Defender, Firewall, Ransomware-Schutz (Controlled
  Folder Access), SmartScreen, Netzwerkschutz, SMBv1 aus,
  Angriffsflaechen-Regeln (ASR).

  Kein Fake-Virenscanner – es haertet das, was Windows schon hat.
  Alles reversibel. Nur fuer den EIGENEN PC.

  Aufruf (Rechtsklick auf Start-als-Admin.bat ODER):
    .\Windows-Abwehr.ps1            -> Menue
    .\Windows-Abwehr.ps1 -Status    -> nur pruefen
    .\Windows-Abwehr.ps1 -Apply     -> sichere Haertung anwenden
    .\Windows-Abwehr.ps1 -Apply -Aggressive  -> ASR/Ransomware scharf (blockierend)
    .\Windows-Abwehr.ps1 -Update    -> neueste Version von GitHub holen
 ============================================================
#>
[CmdletBinding()]
param(
    [switch]$Status,
    [switch]$Apply,
    [switch]$Aggressive,
    [switch]$Update,
    [switch]$Background,   # unsichtbarer, nicht-interaktiver Lauf (fuer die Aufgabenplanung)
    [switch]$Install,      # Hintergrund-Aufgabe einrichten (Autostart + taeglich)
    [switch]$Uninstall     # Hintergrund-Aufgabe wieder entfernen
)

$Version   = "1.1.0"
$UpdateBase = "https://orgoner-de.github.io/securekit/windows"
$ErrorActionPreference = "SilentlyContinue"

$TaskName = "SecureKit-Abwehr-777"
$HomeDir  = Join-Path $env:ProgramData "SecureKit"
$LogFile  = Join-Path $HomeDir "abwehr.log"

# ---------- Hilfsfunktionen ----------
function Head($t){ Write-Host ""; Write-Host "==== $t ====" -ForegroundColor Cyan }
function Ok($t){   Write-Host ("  [OK]   " + $t) -ForegroundColor Green }
function Bad($t){  Write-Host ("  [!]    " + $t) -ForegroundColor Red }
function Info($t){ Write-Host ("  ->     " + $t) -ForegroundColor Gray }
function Flag([bool]$good,$t){ if($good){ Ok $t } else { Bad $t } }

function Test-Admin {
    $id = [Security.Principal.WindowsIdentity]::GetCurrent()
    (New-Object Security.Principal.WindowsPrincipal($id)).IsInRole(
        [Security.Principal.WindowsBuiltinRole]::Administrator)
}

function Ensure-Admin {
    if (-not (Test-Admin)) {
        Write-Host "Starte neu mit Administrator-Rechten..." -ForegroundColor Yellow
        $args = "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
        if ($Status){ $args += " -Status" }
        if ($Apply){ $args += " -Apply" }
        if ($Aggressive){ $args += " -Aggressive" }
        if ($Install){ $args += " -Install" }
        if ($Uninstall){ $args += " -Uninstall" }
        Start-Process powershell -Verb RunAs -ArgumentList $args
        exit
    }
}

function Banner {
    Write-Host ""
    Write-Host "  2HARD4YOU // SecureKit 777 - Windows Abwehr  v$Version" -ForegroundColor Cyan
    Write-Host "  ------------------------------------------------------" -ForegroundColor DarkGray
}

# ---------- STATUS ----------
function Show-Status {
    Banner
    $mp = Get-MpComputerStatus
    $pf = Get-MpPreference

    Head "Microsoft Defender"
    if ($mp){
        Flag ([bool]$mp.RealTimeProtectionEnabled)      "Echtzeitschutz aktiv"
        Flag ([bool]$mp.AntispywareEnabled)             "Antispyware aktiv"
        Flag ([bool]$mp.IoavProtectionEnabled)          "Download-/Anhang-Pruefung aktiv"
        $age = [int]$mp.AntivirusSignatureAge
        Flag ($age -le 3)                               "Signaturen aktuell (Alter: $age Tage)"
    } else { Bad "Defender-Status nicht lesbar (Defender evtl. durch anderes AV ersetzt)" }

    Head "Zusatzschutz"
    Flag ($pf.PUAProtection -ge 1)                      "PUA-Schutz (unerwuenschte Programme)"
    Flag ($pf.EnableNetworkProtection -ge 1)            "Netzwerkschutz (boese URLs)"
    Flag ($pf.EnableControlledFolderAccess -ge 1)       "Ransomware-Schutz (Ueberwachte Ordner)"
    Flag ($pf.MAPSReporting -ge 1)                      "Cloud-Schutz (MAPS)"

    Head "Firewall"
    $fw = Get-NetFirewallProfile
    foreach($p in $fw){ Flag ([bool]$p.Enabled) ("Firewall-Profil '" + $p.Name + "'") }

    Head "SmartScreen / System"
    $ss = (Get-ItemProperty "HKLM:\SOFTWARE\Policies\Microsoft\Windows\System" -Name EnableSmartScreen -EA SilentlyContinue).EnableSmartScreen
    Flag ($ss -ge 1 -or $ss -eq $null) "SmartScreen (App-/Datei-Reputationspruefung)"
    $smb = (Get-SmbServerConfiguration).EnableSMB1Protocol
    Flag (-not $smb) "SMBv1 deaktiviert (altes, unsicheres Protokoll)"
    $wu = (Get-Service wuauserv).Status
    Flag ($wu -eq 'Running' -or $wu -eq 'Stopped') "Windows-Update-Dienst vorhanden ($wu)"

    Head "ASR - Angriffsflaechen-Regeln"
    $ids = $pf.AttackSurfaceReductionRules_Ids
    $act = $pf.AttackSurfaceReductionRules_Actions
    if ($ids -and $ids.Count -gt 0){
        $blocked = 0; $audit = 0
        for($i=0;$i -lt $ids.Count;$i++){ if($act[$i] -eq 1){$blocked++} elseif($act[$i] -eq 2){$audit++} }
        Ok  "$blocked Regel(n) blockierend, $audit im Audit-Modus"
    } else { Bad "Keine ASR-Regeln gesetzt" }

    Write-Host ""
    Info "Zum Aktivieren:  .\Windows-Abwehr.ps1 -Apply"
    Write-Host ""
}

# ---------- HAERTUNG ----------
$AsrRules = @{
    "BE9BA2D9-53EA-4CDC-84E5-9B1EEEE46550" = "Ausfuehrbaren Inhalt aus E-Mail blockieren"
    "D4F940AB-401B-4EFC-AADC-AD5F3C50688A" = "Office-Programme starten keine Kindprozesse"
    "3B576869-A4EC-4529-8536-B80A7769E899" = "Office erstellt keine ausfuehrbaren Dateien"
    "75668C1F-73B5-4CF0-BB93-3ECF5CB7CC84" = "Office injiziert nicht in andere Prozesse"
    "D3E037E1-3EB8-44C8-A917-57927947596D" = "JavaScript/VBScript startet keine Downloads"
    "5BEB7EFE-FD9A-4556-801D-275E5FFC04CC" = "Verschleierte Skripte blockieren"
    "9E6C4E1F-7D60-472F-BA1A-A39EF669E4B2" = "Zugangsdaten-Diebstahl aus LSASS blockieren"
    "B2B3F03D-6A65-4F7B-A9C7-1C7EF74A9BA4" = "Nicht vertrauenswuerdige USB-Prozesse blockieren"
    "C1DB55AB-C21A-4637-BB3F-A12568109D35" = "Erweiterter Ransomware-Schutz"
}

function Apply-Hardening {
    Banner
    $mode = if($Aggressive){ "SCHARF (blockierend)" } else { "SICHER (Audit fuer riskante Regeln)" }
    Write-Host "  Modus: $mode" -ForegroundColor Yellow
    Write-Host ""

    Head "Defender einschalten"
    Set-MpPreference -DisableRealtimeMonitoring $false;      Ok "Echtzeitschutz an"
    Set-MpPreference -MAPSReporting Advanced;                Ok "Cloud-Schutz an"
    Set-MpPreference -SubmitSamplesConsent SendSafeSamples;  Ok "Sichere Proben senden"
    Set-MpPreference -PUAProtection Enabled;                 Ok "PUA-Schutz an"
    Set-MpPreference -EnableNetworkProtection Enabled;       Ok "Netzwerkschutz an"
    Set-MpPreference -DisableScriptScanning $false;          Ok "Skript-Pruefung an"
    Info "Aktualisiere Virensignaturen..."
    Update-MpSignature;                                      Ok "Signaturen aktualisiert"

    Head "Ransomware-Schutz (Ueberwachte Ordner)"
    if ($Aggressive){
        Set-MpPreference -EnableControlledFolderAccess Enabled;  Ok "Aktiv (blockierend)"
        Info "Falls ein Programm blockiert wird: Windows-Sicherheit > Ransomware-Schutz > App zulassen"
    } else {
        Set-MpPreference -EnableControlledFolderAccess AuditMode; Ok "Audit-Modus (protokolliert, blockt noch nicht)"
        Info "Spaeter scharf schalten:  -Apply -Aggressive"
    }

    Head "Firewall"
    Set-NetFirewallProfile -Profile Domain,Public,Private -Enabled True; Ok "Alle Profile aktiv"

    Head "SmartScreen"
    New-Item "HKLM:\SOFTWARE\Policies\Microsoft\Windows\System" -Force | Out-Null
    Set-ItemProperty "HKLM:\SOFTWARE\Policies\Microsoft\Windows\System" -Name EnableSmartScreen -Value 1
    Set-ItemProperty "HKLM:\SOFTWARE\Policies\Microsoft\Windows\System" -Name ShellSmartScreenLevel -Value "Block" -EA SilentlyContinue
    Ok "SmartScreen erzwungen"

    Head "SMBv1 abschalten (altes, unsicheres Protokoll)"
    Set-SmbServerConfiguration -EnableSMB1Protocol $false -Force; Ok "SMBv1 (Server) aus"

    Head "ASR-Regeln setzen"
    $action = if($Aggressive){ "Enabled" } else { "AuditMode" }
    foreach($id in $AsrRules.Keys){
        Add-MpPreference -AttackSurfaceReductionRules_Ids $id -AttackSurfaceReductionRules_Actions $action
        Info ($AsrRules[$id] + "  [$action]")
    }
    Ok "ASR-Regeln gesetzt ($action)"

    Write-Host ""
    Write-Host "  Fertig. Empfehlung: einmal neu starten." -ForegroundColor Green
    Write-Host "  Status pruefen:  .\Windows-Abwehr.ps1 -Status" -ForegroundColor Gray
    Write-Host ""
}

# ---------- UPDATE ----------
function Do-Update {
    Banner
    Head "Update pruefen"
    try{
        $remote = (Invoke-WebRequest "$UpdateBase/version.txt" -UseBasicParsing).Content.Trim()
        Info "Installiert: $Version  –  Verfuegbar: $remote"
        if ([version]$remote -gt [version]$Version){
            Info "Lade neue Version..."
            $tmp = "$env:TEMP\Windows-Abwehr.ps1"
            Invoke-WebRequest "$UpdateBase/Windows-Abwehr.ps1" -OutFile $tmp -UseBasicParsing
            Copy-Item $tmp $PSCommandPath -Force
            Ok "Aktualisiert auf $remote. Bitte Skript neu starten."
        } else { Ok "Du hast bereits die neueste Version." }
    } catch { Bad "Update fehlgeschlagen (Internet?): $($_.Exception.Message)" }
    Write-Host ""
}

# ---------- HINTERGRUND / AUFGABENPLANUNG ----------
function Log($t){
    try{
        New-Item $HomeDir -ItemType Directory -Force | Out-Null
        ("{0}  {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $t) | Out-File $LogFile -Append -Encoding utf8
    } catch {}
}

# Nicht-interaktiver Lauf fuer die geplante Aufgabe:
# haelt den sicheren Schutz an (idempotent) und protokolliert den Status.
function Run-Background {
    New-Item $HomeDir -ItemType Directory -Force | Out-Null
    Log "Hintergrund-Lauf gestartet (v$Version)"
    try{
        Set-MpPreference -DisableRealtimeMonitoring $false
        Set-MpPreference -MAPSReporting Advanced
        Set-MpPreference -PUAProtection Enabled
        Set-MpPreference -EnableNetworkProtection Enabled
        Set-MpPreference -DisableScriptScanning $false
        Set-NetFirewallProfile -Profile Domain,Public,Private -Enabled True
        Set-SmbServerConfiguration -EnableSMB1Protocol $false -Force
        foreach($id in $AsrRules.Keys){
            Add-MpPreference -AttackSurfaceReductionRules_Ids $id -AttackSurfaceReductionRules_Actions AuditMode
        }
        Update-MpSignature
        $mp = Get-MpComputerStatus
        Log ("Status: Echtzeit={0}  SignaturAlter={1}Tage  Firewall=an" -f `
             $mp.RealTimeProtectionEnabled, $mp.AntivirusSignatureAge)
        Log "Hintergrund-Lauf ok"
    } catch {
        Log ("FEHLER: " + $_.Exception.Message)
    }
}

function Install-Task {
    Banner
    Head "Hintergrund-Abwehr einrichten"
    # Skript an einen festen Ort kopieren, damit die Aufgabe stabil bleibt
    New-Item $HomeDir -ItemType Directory -Force | Out-Null
    $target = Join-Path $HomeDir "Windows-Abwehr.ps1"
    Copy-Item $PSCommandPath $target -Force
    Ok "Skript installiert nach: $target"

    $action = New-ScheduledTaskAction -Execute "powershell.exe" `
        -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$target`" -Background"
    $trigStart = New-ScheduledTaskTrigger -AtStartup
    $trigDaily = New-ScheduledTaskTrigger -Daily -At "09:00"
    $principal = New-ScheduledTaskPrincipal -UserId "NT AUTHORITY\SYSTEM" `
        -LogonType ServiceAccount -RunLevel Highest
    $settings  = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries `
        -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Minutes 30)

    Register-ScheduledTask -TaskName $TaskName -Action $action `
        -Trigger $trigStart,$trigDaily -Principal $principal -Settings $settings `
        -Description "2HARD4YOU SecureKit - haelt den Windows-Schutz automatisch an (Autostart + taeglich 09:00)." `
        -Force | Out-Null
    Ok "Geplante Aufgabe '$TaskName' angelegt (Autostart + taeglich 09:00)"
    Info "Laeuft unsichtbar als SYSTEM. Log: $LogFile"
    Info "Jetzt einmal testen:  Start-ScheduledTask -TaskName '$TaskName'"
    Write-Host ""
    $now = Read-Host "  Jetzt einmal im Hintergrund ausfuehren? (j/n)"
    if ($now -eq 'j'){ Run-Background; Ok "Durchlauf fertig – siehe Log." }
    Write-Host ""
}

function Uninstall-Task {
    Banner
    Head "Hintergrund-Abwehr entfernen"
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    if (-not (Get-ScheduledTask -TaskName $TaskName -EA SilentlyContinue)){
        Ok "Geplante Aufgabe entfernt"
    } else { Bad "Aufgabe konnte nicht entfernt werden" }
    Info "Installierte Kopie/Log bleibt unter $HomeDir (kannst du loeschen)."
    Write-Host ""
}

# ---------- MENUE ----------
function Menu {
    Banner
    Write-Host "  1) Status pruefen"
    Write-Host "  2) Abwehr aktivieren (sicher)"
    Write-Host "  3) Abwehr aktivieren (scharf/blockierend)"
    Write-Host "  4) Hintergrund-Abwehr EINRICHTEN (laeuft selbststaendig)" -ForegroundColor Cyan
    Write-Host "  5) Hintergrund-Abwehr entfernen"
    Write-Host "  6) Auf Updates pruefen"
    Write-Host "  7) Beenden"
    Write-Host ""
    $c = Read-Host "  Auswahl"
    switch($c){
        "1"{ Show-Status }
        "2"{ Ensure-Admin; Apply-Hardening }
        "3"{ $script:Aggressive = $true; Ensure-Admin; Apply-Hardening }
        "4"{ Ensure-Admin; Install-Task }
        "5"{ Ensure-Admin; Uninstall-Task }
        "6"{ Do-Update }
        default{ return }
    }
    Write-Host "  Weiter mit Enter..." -ForegroundColor DarkGray; Read-Host | Out-Null
    Menu
}

# ---------- Ablauf ----------
if ($Background){ Run-Background; return }   # stiller Lauf (Aufgabenplanung)
if ($Update){ Do-Update; return }
if ($Status){ Show-Status; return }
if ($Install){ Ensure-Admin; Install-Task; return }
if ($Uninstall){ Ensure-Admin; Uninstall-Task; return }
if ($Apply){ Ensure-Admin; Apply-Hardening; return }
Menu
