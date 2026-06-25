; ============================================================
;  Bharatpay Integration - Inno Setup 6 Installer Script
;  Packages: backend\dist\* (exe + frontend + .env + logs)
;  Service:  MagnumBharatIntegration  (via nssm.exe)
; ============================================================

#define AppName      "Bharatpay Integration"
#define AppVersion   "1.0.0"
#define AppPublisher "Magnum"
#define AppExeName   "BharatpayIntegration.exe"
#define ServiceName  "MagnumBharatIntegration"
#define InstallDir   "C:\BharatpayIntegration"

; ── Setup section ─────────────────────────────────────────────────────────────
[Setup]
AppId={{B78C23D4-E5F6-7890-ABCD-EF1234567890}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher={#AppPublisher}
AppPublisherURL=https://magnum.org.in
AppSupportURL=https://magnum.org.in
AppUpdatesURL=https://magnum.org.in
DefaultDirName={#InstallDir}
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
OutputDir=output
OutputBaseFilename=BharatpayIntegration_Setup_v{#AppVersion}
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64compatible

; ── Languages ─────────────────────────────────────────────────────────────────
[Languages]
Name: "english"; MessagesFile: "compiler:Default.isl"

; ── Installer tasks shown to the user ─────────────────────────────────────────
[Tasks]
Name: "desktopicon";  Description: "Create a desktop shortcut to the web interface"; GroupDescription: "Shortcuts:"
Name: "startservice"; Description: "Start the service immediately after install";               GroupDescription: "Service:"
Name: "autostart";    Description: "Start service automatically on Windows startup (recommended)"; GroupDescription: "Service:"

; ── Files to install (from dist folder only) ──────────────────────────────────
[Files]
; Main executable (built by pkg)
Source: "backend\dist\BharatpayIntegration.exe"; DestDir: "{app}";           Flags: ignoreversion

; Frontend static assets (served by the exe)
Source: "backend\dist\frontend\*";               DestDir: "{app}\frontend";  Flags: ignoreversion recursesubdirs createallsubdirs

; .env – only copy if it does NOT already exist (preserve user settings on upgrade)
Source: "backend\dist\.env";                     DestDir: "{app}";           Flags: ignoreversion onlyifdoesntexist

; Sync state – only copy on fresh install so previous state is not lost
Source: "backend\dist\sync_state.json";          DestDir: "{app}";           Flags: ignoreversion onlyifdoesntexist

; NSSM service manager (placed in project root)
Source: "nssm.exe";                              DestDir: "{app}";           Flags: ignoreversion

; ── Pre-create writable directories ───────────────────────────────────────────
[Dirs]
Name: "{app}\logs"

; ── Shortcuts ─────────────────────────────────────────────────────────────────
[Icons]
; Desktop shortcut → opens web UI in browser
Name: "{autodesktop}\{#AppName}";           Filename: "http://localhost:5000"; Tasks: desktopicon
; Start Menu
Name: "{group}\{#AppName} Web Interface";  Filename: "http://localhost:5000"
Name: "{group}\Uninstall {#AppName}";      Filename: "{uninstallexe}"

; ── Post-install steps ────────────────────────────────────────────────────────
[Run]
; Step 1 – Stop & remove any old service (clean upgrade)
Filename: "{app}\nssm.exe"; Parameters: "stop ""{#ServiceName}""";          Flags: runhidden waituntilterminated; StatusMsg: "Stopping existing service..."; Check: ServiceExists('{#ServiceName}')
Filename: "{app}\nssm.exe"; Parameters: "remove ""{#ServiceName}"" confirm"; Flags: runhidden waituntilterminated; StatusMsg: "Removing old service...";     Check: ServiceExists('{#ServiceName}')

; Step 2 – Install the service
Filename: "{app}\nssm.exe"; Parameters: "install ""{#ServiceName}"" ""{app}\{#AppExeName}"""; Flags: runhidden waituntilterminated; StatusMsg: "Installing Windows service..."

; Step 3 – Configure service properties
Filename: "{app}\nssm.exe"; Parameters: "set ""{#ServiceName}"" AppDirectory ""{app}""";                     Flags: runhidden waituntilterminated
Filename: "{app}\nssm.exe"; Parameters: "set ""{#ServiceName}"" AppStdout ""{app}\logs\service.log""";       Flags: runhidden waituntilterminated
Filename: "{app}\nssm.exe"; Parameters: "set ""{#ServiceName}"" AppStderr ""{app}\logs\error.log""";         Flags: runhidden waituntilterminated
Filename: "{app}\nssm.exe"; Parameters: "set ""{#ServiceName}"" AppRestartDelay 3000";                       Flags: runhidden waituntilterminated
Filename: "{app}\nssm.exe"; Parameters: "set ""{#ServiceName}"" DisplayName ""{#AppName}""";                 Flags: runhidden waituntilterminated
Filename: "{app}\nssm.exe"; Parameters: "set ""{#ServiceName}"" Description ""Magnum Bharatpay Attendance Sync"""; Flags: runhidden waituntilterminated

; Step 4 – Startup type (auto vs manual, based on user task selection)
Filename: "{app}\nssm.exe"; Parameters: "set ""{#ServiceName}"" Start SERVICE_AUTO_START";   Flags: runhidden waituntilterminated; Tasks: autostart
Filename: "{app}\nssm.exe"; Parameters: "set ""{#ServiceName}"" Start SERVICE_DEMAND_START"; Flags: runhidden waituntilterminated; Tasks: not autostart

; Step 5 – Start the service now (if user checked the task)
Filename: "{app}\nssm.exe"; Parameters: "start ""{#ServiceName}"""; Flags: runhidden waituntilterminated; StatusMsg: "Starting Bharatpay Integration service..."; Tasks: startservice

; ── Uninstall steps ───────────────────────────────────────────────────────────
[UninstallRun]
Filename: "{app}\nssm.exe"; Parameters: "stop ""{#ServiceName}""";          Flags: runhidden waituntilterminated; Check: ServiceExists('{#ServiceName}')
Filename: "{app}\nssm.exe"; Parameters: "remove ""{#ServiceName}"" confirm"; Flags: runhidden waituntilterminated; Check: ServiceExists('{#ServiceName}')

; ── Pascal code helpers ───────────────────────────────────────────────────────
[Code]
// Check whether a Windows service is already registered
function ServiceExists(ServiceName: string): Boolean;
var
  ResultCode: Integer;
begin
  Exec('sc.exe', 'query "' + ServiceName + '"', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  Result := (ResultCode = 0);
end;
