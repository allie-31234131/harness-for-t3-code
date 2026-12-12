[Setup]
AppId={{01B923BC-A145-41D8-9C1B-EA95A576220C}
AppName=T3 Harness
AppVersion=0.1.0
DefaultDirName={localappdata}\Programs\T3Harness
PrivilegesRequired=lowest
DisableWelcomePage=no
DisableDirPage=no
DisableProgramGroupPage=yes
DisableReadyPage=yes
AllowCancelDuringInstall=no
OutputDir=..\dist
OutputBaseFilename=T3Harness-Setup-0.1.0
WizardStyle=modern
SetupLogging=yes
ArchitecturesAllowed=x64compatible or arm64

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "ko"; MessagesFile: "compiler:Languages\Korean.isl"

[Messages]
en.FinishedLabel=Open a NEW conversation in T3 Code. Your lead AI will run a short final check.
ko.FinishedLabel=T3 Code에서 새 대화를 여세요. 리드 AI가 짧은 최종 점검을 진행합니다.

[Files]
Source: "..\app\*"; DestDir: "{tmp}\app"; Excludes: "tests,.tmp,*.tmp"; Flags: dontcopy recursesubdirs
Source: "run.cjs"; DestDir: "{tmp}"; Flags: dontcopy
Source: "..\app\*"; DestDir: "{app}\app"; Excludes: "tests,.tmp,*.tmp"; Flags: ignoreversion recursesubdirs
Source: "run.cjs"; DestDir: "{app}"; Flags: ignoreversion


[Icons]
Name: "{userprograms}\T3 Harness check"; Filename: "{code:NodePath}"; Parameters: """{app}\run.cjs"" --check ""{app}\app\bin\harness.mjs"" doctor"; WorkingDir: "{app}"

[Registry]
Root: HKCU; Subkey: "Software\T3Harness"; ValueType: string; ValueName: "Node"; ValueData: "{code:NodePath}"; Flags: uninsdeletevalue uninsdeletekeyifempty
Root: HKCU; Subkey: "Software\T3Harness"; ValueType: string; ValueName: "Data"; ValueData: "{code:DataPath}"; Flags: uninsdeletevalue uninsdeletekeyifempty

[Code]
var
  Node, Lang, Data, Ini, TempRoot, OutputText: String;
  NodePage, Agents, Preview: TWizardPage;
  DataPage: TInputDirWizardPage;
  ModePage: TInputOptionWizardPage;
  Download: TDownloadWizardPage;
  Status, Link, AgentNote: TNewStaticText;
  InstallButton, CheckButton: TNewButton;
  Memo: TNewMemo;
  IDs: array[0..2] of String;
  Leads: array[0..2] of TNewRadioButton;
  Workers: array[0..2] of TNewCheckBox;
  Extracted: Boolean;

function T(En, Ko: String): String;
begin
  if Lang = 'ko' then Result := Ko else Result := En;
end;

function Param(Key, Fallback: String): String;
begin
  Result := ExpandConstant('{param:' + Key + '|' + Fallback + '}');
end;

function Q(S: String): String;
begin
  Result := '"' + S + '"';
end;

function NodePath(Param: String): String;
begin
  Result := Node;
end;

function DataPath(Param: String): String;
begin
  Result := Data;
end;

function RunCLI(Root, Args: String): Boolean;
var
  FileName: String;
  Code, I: Integer;
  Lines: TArrayOfString;
begin
  FileName := ExpandConstant('{tmp}\result.txt');
  DeleteFile(FileName);
  Result := Exec(Node, Q(Root + '\run.cjs') + ' ' + Q(FileName) + ' ' +
    Q(Root + '\app\bin\harness.mjs') + ' ' + Args, Root, SW_HIDE, ewWaitUntilTerminated, Code);
  OutputText := '';
  if LoadStringsFromFile(FileName, Lines) then begin
    for I := 0 to GetArrayLength(Lines)-1 do OutputText := OutputText + Lines[I] + #13#10;
  end else begin
    OutputText := Node + ' (' + IntToStr(Code) + ') ' + SysErrorMessage(Code);
    Result := False;
  end;
  Result := Result and (Code = 0);
  if not Result then Log(OutputText);
end;

function Capture(Exe, Args: String; var OutLines: TExecOutput): Boolean;
var Code: Integer;
begin
  Result := ExecAndCaptureOutput(Exe, Args, '', SW_HIDE, ewWaitUntilTerminated, Code, OutLines)
    and (Code = 0) and (GetArrayLength(OutLines.StdOut) > 0);
end;

procedure Probe(Path: String);
var
  Lines: TExecOutput;
  V: String;
begin
  if (Node <> '') or not FileExists(Path) then exit;
  if Capture(Path, '-v', Lines) then begin
    V := Trim(Lines.StdOut[0]);
    if (Copy(V,1,1) = 'v') and (StrToIntDef(Copy(V,2,Pos('.',V)-2),0) >= 22) then
      Node := ExpandFileName(Path);
  end;
end;

procedure ProbeRegistry(Root: Integer);
var Dir: String;
begin
  if RegQueryStringValue(Root, 'Software\Node.js', 'InstallPath', Dir) and (Dir <> '') then
    Probe(AddBackslash(Dir) + 'node.exe');
end;

procedure DetectNode(Sender: TObject);
var
  Lines: TExecOutput;
  I: Integer;
begin
  Node := '';
  Probe(Param('NODE',''));
  if (Node = '') and Capture(ExpandConstant('{sys}\where.exe'), '$PATH:node.exe', Lines) then
    for I := 0 to GetArrayLength(Lines.StdOut)-1 do Probe(Trim(Lines.StdOut[I]));
  ProbeRegistry(HKCU);
  ProbeRegistry(HKLM);
  if IsWin64 then begin
    ProbeRegistry(HKCU64);
    ProbeRegistry(HKLM64);
    Probe(ExpandConstant('{commonpf64}\nodejs\node.exe'));
  end;
  Probe(ExpandConstant('{commonpf}\nodejs\node.exe'));
  InstallButton.Visible := Node = '';
  Link.Visible := Node = '';
  CheckButton.Visible := Node = '';
  if Node = '' then Status.Caption := T('Node.js 22 or later is required.', 'Node.js 22 이상이 필요합니다.')
  else Status.Caption := Node;
end;

procedure OpenNode(Sender: TObject);
var Code: Integer;
begin
  ShellExec('open', 'https://nodejs.org/', '', '', SW_SHOWNORMAL, ewNoWait, Code);
end;

procedure InstallNode(Sender: TObject);
var
  Code: Integer;
  Winget: String;
  OK: Boolean;
begin
  InstallButton.Enabled := False;
  try
    Winget := FileSearch('winget.exe', GetEnv('PATH'));
    OK := False;
    if Winget <> '' then
      OK := Exec(Winget, 'install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements',
        '', SW_SHOWNORMAL, ewWaitUntilTerminated, Code) and (Code = 0);
    DetectNode(nil);
    if OK or (Node <> '') then exit;
    Download.Clear;
    if IsArm64 then Download.Add('{#Urlarm64}', 'node.msi', '{#Hasharm64}')
    else Download.Add('{#Urlx64}', 'node.msi', '{#Hashx64}');
    Download.Show;
    try
      try
        Download.Download;
        if not Exec(ExpandConstant('{sys}\msiexec.exe'), '/i ' + Q(TempRoot + '\node.msi'),
          '', SW_SHOWNORMAL, ewWaitUntilTerminated, Code) or (Code <> 0) then
          Log('MSI: ' + IntToStr(Code));
      except
        if not Download.AbortedByUser then MsgBox(GetExceptionMessage, mbError, MB_OK);
      end;
    finally
      Download.Hide;
    end;
  finally
    DetectNode(nil);
    InstallButton.Enabled := True;
  end;
end;

procedure LeadChanged(Sender: TObject);
var I: Integer;
begin
  for I := 0 to 2 do begin
    Workers[I].Enabled := Leads[I].Enabled and not Leads[I].Checked;
    if not Workers[I].Enabled then Workers[I].Checked := False;
  end;
end;

function DetectAgents: Boolean;
var
  I, Selected: Integer;
  FileName, Section, Names, Wanted: String;
begin
  if not Extracted then begin
    ExtractTemporaryFiles('{tmp}\app\*');
    ExtractTemporaryFile('run.cjs');
    Extracted := True;
  end;
  FileName := TempRoot + '\detect.ini';
  Result := RunCLI(TempRoot, 'detect --ini ' + Q(FileName));
  if not Result then exit;
  Selected := -1;
  Wanted := Param('LEAD','');
  Names := ',' + Param('WORKERS','') + ',';
  for I := 0 to 2 do begin
    Section := 'agent.' + IDs[I];
    Leads[I].Checked := False;
    Leads[I].Enabled := GetIniString(Section,'ready','0',FileName) = '1';
    Leads[I].Caption := IDs[I];
    if GetIniString(Section,'billing','',FileName) = 'paid' then
      Leads[I].Caption := IDs[I] + T(' (paid — will always ask)', ' (유료 — 항상 먼저 확인)');
    if Leads[I].Enabled and (Selected < 0) and ((Wanted = '') or (Wanted = IDs[I])) then Selected := I;
  end;
  if Selected >= 0 then Leads[Selected].Checked := True;
  LeadChanged(nil);
  for I := 0 to 2 do Workers[I].Checked := Workers[I].Enabled and (Pos(','+IDs[I]+',',Names)>0);
  if Selected < 0 then AgentNote.Caption := T('Log in to an agent in T3 Code first. Go back and try again.',
    '먼저 T3 Code에서 에이전트에 로그인한 후 뒤로 가서 다시 시도하세요.')
  else AgentNote.Caption := '';
end;

function MakePreview: Boolean;
var
  I: Integer;
  Lead, List, Mode: String;
  Lines: TArrayOfString;
begin
  Result := False;
  Lead := '';
  List := '';
  for I := 0 to 2 do begin
    if Leads[I].Enabled and Leads[I].Checked then Lead := IDs[I];
    if Workers[I].Enabled and Workers[I].Checked then begin
      if List <> '' then List := List + ',';
      List := List + IDs[I];
    end;
  end;
  if Lead = '' then begin
    OutputText := AgentNote.Caption;
    exit;
  end;
  if ModePage.SelectedValueIndex = 0 then Mode := 'light' else Mode := 'full';
  if WizardSilent then begin
    List := Param('WORKERS',List);
    Mode := Param('MODE',Mode);
  end;
  SetArrayLength(Lines,8);
  Lines[0] := '[install]';
  Lines[1] := 'appDir=' + WizardDirValue;
  Lines[2] := 'dataDir=' + Data;
  Lines[3] := 'nodePath=' + Node;
  Lines[4] := 'lead=' + Lead;
  Lines[5] := 'workers=' + List;
  Lines[6] := 'mode=' + Mode;
  Lines[7] := 'lang=' + Lang;
  OutputText := Ini;
  if not SaveStringsToUTF8File(Ini,Lines,False) then exit;
  Result := RunCLI(TempRoot,'plan --config ' + Q(Ini) + ' --lang ' + Lang);
  Memo.Text := OutputText;
end;

function UnderCloud(Path: String): Boolean;
var Base: String;
begin
  Path := Lowercase(AddBackslash(Path));
  Base := Lowercase(GetEnv('OneDrive'));
  Result := (Pos('onedrive',Path)>0) or (Pos('dropbox',Path)>0) or (Pos('google drive',Path)>0)
    or ((Base <> '') and (Pos(AddBackslash(Base),Path)=1));
end;

function NextButtonClick(CurPageID: Integer): Boolean;
begin
  Result := True;
  if CurPageID = NodePage.ID then begin
    Result := Node <> '';
    OutputText := Status.Caption;
  end else if CurPageID = DataPage.ID then begin
    Data := DataPage.Values[0];
    if UnderCloud(Data) then begin
      Log('Cloud sync folder: ' + Data);
      if not WizardSilent then
        Result := MsgBox(T('Cloud sync may cause conflicts. Continue here?', '동기화 충돌이 발생할 수 있습니다. 계속하시겠습니까?'),
          mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES;
      if not Result then exit;
    end;
    Result := DetectAgents;
  end else if CurPageID = Agents.ID then begin
    Result := Leads[0].Checked or Leads[1].Checked or Leads[2].Checked;
    OutputText := AgentNote.Caption;
  end else if CurPageID = ModePage.ID then Result := MakePreview;
  if not Result then begin
    Log(OutputText);
    SuppressibleMsgBox(OutputText, mbError, MB_OK, IDOK);
  end;
end;

{ File callbacks swallow exceptions. PrepareToInstall can stop both UI and
  silent setup before Inno registers the application and its shortcuts. }
function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  while not RunCLI(TempRoot, 'install --config ' + Q(Ini) + ' ' +
    Q(ExpandConstant('{app}')) + ' ' + Q(Data)) do begin
    Result := OutputText + #13#10 + ExpandConstant('{log}') + #13#10 + Data + '\logs\harness.log';
    if WizardSilent then exit;
    if MsgBox(Result, mbError, MB_RETRYCANCEL) <> IDRETRY then exit;
  end;
  Result := '';
end;
function LabelAt(Page: TWizardPage; X,Y: Integer; Caption: String): TNewStaticText;
begin
  Result := TNewStaticText.Create(Page);
  Result.Parent := Page.Surface;
  Result.Left := ScaleX(X);
  Result.Top := ScaleY(Y);
  Result.AutoSize := False;
  Result.Width := Page.SurfaceWidth - Result.Left;
  Result.Height := ScaleY(44);
  Result.WordWrap := True;
  Result.Caption := Caption;
end;

function ButtonAt(X: Integer; Caption: String; Handler: TNotifyEvent): TNewButton;
begin
  Result := TNewButton.Create(NodePage);
  Result.Parent := NodePage.Surface;
  Result.SetBounds(ScaleX(X),ScaleY(52),ScaleX(140),ScaleY(28));
  Result.Caption := Caption;
  Result.OnClick := Handler;
end;

procedure InitializeWizard;
var I: Integer;
begin
  Lang := Param('HLANG',ActiveLanguage);
  if (Lang <> 'ko') and (Lang <> 'en') then RaiseException('Expected /HLANG=ko or /HLANG=en');
  TempRoot := ExpandConstant('{tmp}');
  Ini := TempRoot + '\wizard.ini';
  NodePage := CreateCustomPage(wpWelcome,'Node.js',T('Check the runtime','실행 환경 확인'));
  Status := LabelAt(NodePage,0,0,'');
  InstallButton := ButtonAt(0,T('Install Node.js','Node.js 설치'),@InstallNode);
  CheckButton := ButtonAt(150,T('Check again','다시 확인'),@DetectNode);
  Link := LabelAt(NodePage,0,100,'https://nodejs.org/');
  Link.Font.Color := clBlue;
  Link.Font.Style := [fsUnderline];
  Link.Cursor := crHand;
  Link.OnClick := @OpenNode;
  Download := CreateDownloadPage('Node.js',T('Downloading the official installer','공식 설치 파일 다운로드 중'),nil);
  DetectNode(nil);
  DataPage := CreateInputDirPage(wpSelectDir,T('Data folder','데이터 폴더'),
    T('Choose where to keep settings, memory and backups.','설정, 메모리 및 백업을 저장할 위치를 선택하세요.'),
    T('Avoid cloud sync folders.','클라우드 동기화 폴더를 피하세요.'),False,'');
  DataPage.Add('');
  if not RegQueryStringValue(HKCU,'Software\T3Harness','Data',Data) then
    Data := GetEnv('USERPROFILE') + '\.t3-harness';
  DataPage.Values[0] := Param('DATADIR',Data);
  Agents := CreateCustomPage(DataPage.ID,T('Agents','에이전트'),
    T('Choose one lead and optional workers.','리드 하나와 필요한 작업자를 선택하세요.'));
  IDs[0] := 'claude';
  IDs[1] := 'codex';
  IDs[2] := 'opencode';
  LabelAt(Agents,0,0,T('Lead','리드'));
  LabelAt(Agents,270,0,T('Workers','작업자'));
  for I := 0 to 2 do begin
    Leads[I] := TNewRadioButton.Create(Agents);
    Leads[I].Parent := Agents.Surface;
    Leads[I].SetBounds(0,ScaleY(25+I*30),ScaleX(265),ScaleY(23));
    Leads[I].OnClick := @LeadChanged;
    Workers[I] := TNewCheckBox.Create(Agents);
    Workers[I].Parent := Agents.Surface;
    Workers[I].SetBounds(ScaleX(270),ScaleY(25+I*30),ScaleX(120),ScaleY(23));
    Workers[I].Caption := IDs[I];
  end;
  AgentNote := LabelAt(Agents,0,125,'');
  ModePage := CreateInputOptionPage(Agents.ID,T('Mode','모드'),T('Choose features','기능 선택'),'',True,False);
  ModePage.Add(T('Light — instructions, memory and handoff','간편 — 지침, 메모리, 인수인계'));
  ModePage.Add(T('Full — also usage routing and Claude hook','전체 — 사용량 기반 배정 및 Claude 훅 포함'));
  if Param('MODE','full') = 'light' then ModePage.SelectedValueIndex := 0 else ModePage.SelectedValueIndex := 1;
  Preview := CreateCustomPage(ModePage.ID,T('Review changes','변경 사항 확인'),
    T('Continue to approve and install these changes.','계속하면 다음 변경 사항을 승인하고 설치합니다.'));
  Memo := TNewMemo.Create(Preview);
  Memo.Parent := Preview.Surface;
  Memo.Align := alClient;
  Memo.ReadOnly := True;
  Memo.ScrollBars := ssVertical;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then begin
    Lang := ActiveLanguage;
    RegQueryStringValue(HKCU,'Software\T3Harness','Node',Node);
    RegQueryStringValue(HKCU,'Software\T3Harness','Data',Data);
    if not RunCLI(ExpandConstant('{app}'),'uninstall') then begin
      SuppressibleMsgBox(OutputText,mbError,MB_OK,IDOK);
      Abort;
    end;
  end;
  if (CurUninstallStep = usPostUninstall) and not UninstallSilent then
    MsgBox(T('Data kept in ', '데이터 보관 위치 ') + Data,mbInformation,MB_OK);
end;
