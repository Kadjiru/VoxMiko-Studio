#define MyAppName "VoxMiko Studio"
#define MyAppVersion "0.1.0-beta.1"
#define MyAppPublisher "VoxMiko Studio"
#define MyAppExeName "VoxMiko Studio.exe"
#define ProjectRoot SourcePath + "\.."

[Setup]
AppId={{9F52267A-4A4C-4C42-B93F-C933103A4AE6}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppVerName={#MyAppName} {#MyAppVersion} Experimental
AppPublisher={#MyAppPublisher}
VersionInfoVersion=0.1.0.1
VersionInfoDescription=VoxMiko Studio Experimental Beta
DefaultDirName={localappdata}\Programs\VoxMiko Studio
DefaultGroupName=VoxMiko Studio
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=dialog
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir={#ProjectRoot}\dist
OutputBaseFilename=VoxMiko-Studio-0.1.0-beta.1-win-x64-setup
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern dark polar includetitlebar
WizardSizePercent=110
WizardImageFile={#ProjectRoot}\renderer\assets\engineer.png
WizardSmallImageFile={#ProjectRoot}\renderer\assets\engineer.png
WizardImageBackColor=#090A12
WizardSmallImageBackColor=#10121F
InfoBeforeFile={#ProjectRoot}\BETA-NOTES.md
UninstallDisplayIcon={app}\{#MyAppExeName}
CloseApplications=yes
CloseApplicationsFilter={#MyAppExeName}
RestartApplications=no
DisableStartupPrompt=yes
SetupLogging=yes
ChangesAssociations=no
ChangesEnvironment=no

[Languages]
Name: "russian"; MessagesFile: "compiler:Languages\Russian.isl"
Name: "english"; MessagesFile: "compiler:Default.isl"

[Tasks]
Name: "desktopicon"; Description: "Создать ярлык на рабочем столе"; GroupDescription: "Ярлыки:"; Flags: unchecked

[Files]
Source: "{#ProjectRoot}\dist\VoxMiko-Studio-win32-x64\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "{#ProjectRoot}\installer\assets\ambient-loop.wav"; Flags: dontcopy

[Icons]
Name: "{group}\VoxMiko Studio"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"
Name: "{autodesktop}\VoxMiko Studio"; Filename: "{app}\{#MyAppExeName}"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\{#MyAppExeName}"; Description: "Запустить VoxMiko Studio"; Flags: nowait postinstall skipifsilent

[Messages]
BeveledLabel=0.1.0-beta.1 · EXPERIMENTAL
WelcomeLabel1=VOXMIKO STUDIO
WelcomeLabel2=Экспериментальная звуковая лаборатория для микрофона.%n%nУстановщик работает без прав администратора и разместит приложение только для текущего пользователя.
FinishedHeadingLabel=VoxMiko готов к первому тесту
FinishedLabel=Используйте наушники, выберите профиль микрофона и пройдите калибровку перед первым стримом.

[Code]
const
  SND_ASYNC = $0001;
  SND_NODEFAULT = $0002;
  SND_LOOP = $0008;

var
  SoundToggle: TNewCheckBox;
  InstallerSoundPath: String;

function sndPlaySound(lpszSoundName: String; uFlags: Cardinal): Boolean;
  external 'sndPlaySoundW@winmm.dll stdcall';

procedure SetInstallerSound(Enabled: Boolean);
begin
  if Enabled then
    sndPlaySound(InstallerSoundPath, SND_ASYNC or SND_NODEFAULT or SND_LOOP)
  else
    sndPlaySound('', SND_NODEFAULT);
end;

procedure SoundToggleClick(Sender: TObject);
begin
  SetInstallerSound(SoundToggle.Checked);
end;

procedure InitializeWizard;
begin
  ExtractTemporaryFile('ambient-loop.wav');
  InstallerSoundPath := ExpandConstant('{tmp}\ambient-loop.wav');
  SoundToggle := TNewCheckBox.Create(WizardForm);
  SoundToggle.Parent := WizardForm;
  SoundToggle.Left := ScaleX(14);
  SoundToggle.Top := WizardForm.ClientHeight - ScaleY(35);
  SoundToggle.Width := ScaleX(185);
  SoundToggle.Height := ScaleY(20);
  if ActiveLanguage = 'russian' then
    SoundToggle.Caption := '♪ Звук установщика'
  else
    SoundToggle.Caption := '♪ Installer sound';
  SoundToggle.Checked := True;
  SoundToggle.OnClick := @SoundToggleClick;
  SetInstallerSound(True);
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = wpInstalling then
    WizardForm.StatusLabel.Caption := 'Разворачиваем звуковую лабораторию…';
  if CurPageID = wpFinished then
    WizardForm.Caption := 'VoxMiko Studio · Beta установлена';
end;

procedure DeinitializeSetup;
begin
  sndPlaySound('', SND_NODEFAULT);
end;

