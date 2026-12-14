#ifndef AppVer
  #error Build with installer\build.ps1 (it passes /DAppVer from app\package.json)
#endif
[Setup]
AppId={{01B923BC-A145-41D8-9C1B-EA95A576220C}
AppName=T3 Harness
AppVersion={#AppVer}
DefaultDirName={localappdata}\Programs\T3Harness
PrivilegesRequired=lowest
DisableWelcomePage=no
DisableDirPage=no
DisableProgramGroupPage=yes
DisableReadyPage=yes
AllowCancelDuringInstall=no
OutputDir=..\dist
OutputBaseFilename=T3Harness-Setup-{#AppVer}
WizardStyle=modern
WizardSizePercent=125,115
SetupLogging=yes
ArchitecturesAllowed=x64compatible or arm64

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "ko"; MessagesFile: "compiler:Languages\Korean.isl"

[Messages]
en.FinishedLabel=Almost done. Your lead AI finishes the parts that need judgment.%n%n1. Fully quit T3 Code (including the tray) and start it again.%n2. Whenever you are ready, open a NEW chat with your lead AI and paste the text below. Nothing interrupts your other chats until then. The text is also shown by “T3 Harness check” in the Start menu.
ko.FinishedLabel=거의 끝났습니다. 판단이 필요한 마무리는 리드 AI가 합니다.%n%n1. 트레이에서도 T3 Code를 완전히 종료하고 다시 실행하세요.%n2. 준비되면 리드 AI와 새 대화를 열고 아래 문장을 붙여 넣으세요. 그 전까지 다른 대화를 방해하지 않습니다. 이 문장은 시작 메뉴의 “T3 Harness 점검”에서도 다시 볼 수 있습니다.

[CustomMessages]
en.CheckName=T3 Harness check
ko.CheckName=T3 Harness 점검

[Files]
Source: "..\app\*"; DestDir: "{tmp}\app"; Excludes: "tests,.tmp,*.tmp"; Flags: dontcopy recursesubdirs
Source: "run.cjs"; DestDir: "{tmp}"; Flags: dontcopy
Source: "..\app\*"; DestDir: "{app}\app"; Excludes: "tests,.tmp,*.tmp"; Flags: ignoreversion recursesubdirs
Source: "run.cjs"; DestDir: "{app}"; Flags: ignoreversion


[Icons]
Name: "{userprograms}\{cm:CheckName}"; Filename: "{code:NodePath}"; Parameters: """{app}\run.cjs"" --check ""{app}\app\bin\harness.mjs"" doctor"; WorkingDir: "{app}"; Check: CreateShortcut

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
  InstallButton, CheckButton, RefreshButton: TNewButton;
  Memo, PromptMemo: TNewMemo;
  CopyButton: TNewButton;
  IDs, DisplayNames: array[0..2] of String;
  Leads: array[0..2] of TNewRadioButton;
  Workers: array[0..2] of TNewCheckBox;
  Extracted, DeleteData: Boolean;
  NodeVersion: String;

function T(En, Ko: String): String;
begin
  if Lang = 'ko' then Result := Ko else Result := En;
end;

function Param(Key, Fallback: String): String;
begin
  Result := ExpandConstant('{param:' + Key + '|' + Fallback + '}');
end;

function CreateShortcut: Boolean;
begin
  Result := Param('SHORTCUT','1') <> '0';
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
    if (Copy(V,1,1) = 'v') and (StrToIntDef(Copy(V,2,Pos('.',V)-2),0) >= 22) then begin
      if Pos('fnm_multishells', Lowercase(Path)) > 0 then begin
        if not Capture(Path, '-p "require(''fs'').realpathSync(process.execPath)"', Lines) then exit;
        Path := Trim(Lines.StdOut[0]);
        if not FileExists(Path) or (Pos('fnm_multishells', Lowercase(Path)) > 0) then exit;
      end;
      Node := ExpandFileName(Path);
      NodeVersion := V;
    end;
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
  else Status.Caption := 'Node.js ' + NodeVersion + T(' found: ', ' 확인됨: ') + Node;
end;

procedure OpenNode(Sender: TObject);
var Code: Integer;
begin
  ShellExec('open', 'https://nodejs.org/', '', '', SW_SHOWNORMAL, ewNoWait, Code);
end;

procedure InstallingNode;
begin
  Status.Caption := T('Installing in the window that opened; please wait until it finishes.',
    '새 창에서 설치하고 있습니다. 완료될 때까지 기다려 주세요.');
  WizardForm.Update;
end;

procedure InstallNode(Sender: TObject);
var
  Code: Integer;
  Winget: String;
  OK: Boolean;
begin
  InstallButton.Enabled := False;
  try
    InstallingNode;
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
        Download.Hide;
        InstallingNode;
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
    if Node = '' then Status.Caption := T('Administrator approval may be required. Install from nodejs.org, then press Check again.',
      '관리자 승인이 필요할 수 있습니다. nodejs.org에서 설치한 후 다시 확인을 누르세요.');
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

{ wizard.ini is UTF-8 with BOM, which Windows profile APIs misread. }
function PreviousChoice(const Lines: TArrayOfString; Key, Fallback: String): String;
var I: Integer;
begin
  Result := Fallback;
  for I := 0 to GetArrayLength(Lines)-1 do
    if Pos(Key + '=',Lines[I]) = 1 then
      Result := Trim(Copy(Lines[I],Length(Key)+2,Length(Lines[I])));
end;

function DetectAgents: Boolean;
var
  I, Selected: Integer;
  FileName, Section, Names, Wanted, Mode, Reason, Plan, Note: String;
  Previous: TArrayOfString;
  Paid: array[0..2] of Boolean;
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
  if not LoadStringsFromFile(AddBackslash(Data) + 'wizard.ini',Previous) then SetArrayLength(Previous,0);
  Wanted := Param('LEAD', PreviousChoice(Previous,'lead',''));
  Names := Param('WORKERS', PreviousChoice(Previous,'workers','*'));
  Mode := Param('MODE', PreviousChoice(Previous,'mode','full'));
  if Mode = 'light' then ModePage.SelectedValueIndex := 0 else ModePage.SelectedValueIndex := 1;
  for I := 0 to 2 do begin
    Section := 'agent.' + IDs[I];
    Leads[I].Checked := False;
    Leads[I].Enabled := GetIniString(Section,'ready','0',FileName) = '1';
    Plan := GetIniString(Section,'plan','',FileName);
    if Lowercase(Plan) = 'chatgpt' then Plan := 'ChatGPT';
    if Pos(DisplayNames[I] + ' ', Plan) = 1 then Delete(Plan,1,Length(DisplayNames[I])+1);
    if Plan <> '' then Plan := ' ' + Plan;
    Reason := GetIniString(Section,'reason','',FileName);
    if Leads[I].Enabled then Reason := T('ready','준비됨')
    else if Reason = 'not installed' then Reason := T('not installed','설치되지 않음')
    else if Reason = 'turned off in T3' then Reason := T('turned off in T3','T3에서 꺼짐')
    else if Reason = 'sign-in needed' then Reason := T('sign-in needed','로그인 필요')
    else Reason := T('not detected','감지되지 않음');
    Paid[I] := GetIniString(Section,'billing','',FileName) = 'paid';
    Note := '';
    if Paid[I] then Note := T(' (paid — always asks first)', ' (유료 — 항상 먼저 확인)');
    Leads[I].Caption := DisplayNames[I] + Plan + ' — ' + Reason + Note;
    Workers[I].Caption := DisplayNames[I] + Note;
    if Leads[I].Enabled and ((Selected < 0) or (Wanted = IDs[I])) then Selected := I;
  end;
  if Selected >= 0 then Leads[Selected].Checked := True;
  LeadChanged(nil);
  for I := 0 to 2 do Workers[I].Checked := Workers[I].Enabled and
    (((Names = '*') and not Paid[I]) or (Pos(','+IDs[I]+',',','+Names+',')>0));
  if GetIniString('t3','found','0',FileName) <> '1' then
    AgentNote.Caption := T('T3 Code is not installed or has never been started.', 'T3 Code가 설치되지 않았거나 아직 실행된 적이 없습니다.')
  else if Selected < 0 then AgentNote.Caption := T('Log in to an agent in T3 Code first, then press Check again.',
    '먼저 T3 Code에서 에이전트에 로그인한 후 다시 확인을 누르세요.')
  else AgentNote.Caption := '';
end;

procedure RefreshAgents(Sender: TObject);
begin
  if not DetectAgents then MsgBox(OutputText, mbError, MB_OK);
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
    Lead := Param('LEAD',Lead);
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

function StringChange2(S: String): String;
begin
  Result := S;
  StringChangeEx(Result, '''', '''''', True);
end;

function FinishPrompt: String;
begin
  Result := T('Finish the T3 Harness setup: read ' + AddBackslash(Data) + 'FINISH.md and follow it step by step.',
    '하네스 설정을 마무리해줘. ' + AddBackslash(Data) + 'FINISH.md 안내서를 읽고 순서대로 진행해줘.');
end;

procedure CopyPrompt(Sender: TObject);
var
  FileName: String;
  Lines: TArrayOfString;
  Code: Integer;
begin
  FileName := ExpandConstant('{tmp}\prompt.txt');
  SetArrayLength(Lines,1);
  Lines[0] := FinishPrompt;
  if SaveStringsToUTF8File(FileName,Lines,False) and
     Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
       '-NoProfile -NonInteractive -Command "(Get-Content -Raw -Encoding UTF8 -LiteralPath ''' +
       StringChange2(FileName) + ''').Trim() | Set-Clipboard"', '', SW_HIDE, ewWaitUntilTerminated, Code) and (Code = 0) then
    CopyButton.Caption := T('Copied','복사됨')
  else begin
    PromptMemo.SelectAll;
    WizardForm.ActiveControl := PromptMemo;
    CopyButton.Caption := T('Press Ctrl+C','Ctrl+C를 누르세요');
  end;
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = wpFinished then begin
    PromptMemo.Text := FinishPrompt;
    PromptMemo.Top := WizardForm.FinishedLabel.Top + WizardForm.FinishedLabel.Height + ScaleY(12);
    CopyButton.Top := PromptMemo.Top + PromptMemo.Height + ScaleY(8);
    PromptMemo.Visible := True;
    CopyButton.Visible := True;
  end;
  if CurPageID = Preview.ID then WizardForm.NextButton.Caption := SetupMessage(msgButtonInstall);
end;

function CheckT3: Boolean;
var
  Lines: TExecOutput;
  I, Choice: Integer;
  Running: Boolean;
begin
  Result := True;
  repeat
    if not Capture(ExpandConstant('{sys}\tasklist.exe'), '/FO CSV /NH', Lines) then begin
      Log('Could not check for T3 Code');
      exit;
    end;
    Running := False;
    for I := 0 to GetArrayLength(Lines.StdOut)-1 do
      if Pos('t3 code',Lowercase(Copy(Lines.StdOut[I],1,Pos('","',Lines.StdOut[I])-1))) > 0 then
        Running := True;
    if not Running then exit;
    Log('T3 Code is running. Restart it after installation.');
    if WizardSilent then exit;
    Choice := TaskDialogMsgBox(T('T3 Code is running','T3 Code 실행 중'),
      T('Fully quit T3 Code, including the tray, then press Retry. If you continue anyway, restart T3 Code after installation.',
        '트레이에서도 T3 Code를 완전히 종료한 뒤 다시 시도를 누르세요. 그대로 설치하면 설치 후 T3 Code를 다시 실행하세요.'),
      mbConfirmation, MB_YESNOCANCEL, [T('Retry','다시 시도'),T('Continue anyway','그대로 설치'),T('Cancel','취소')], IDYES);
    if Choice = IDCANCEL then Result := False;
  until Choice <> IDYES;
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
  end else if CurPageID = ModePage.ID then Result := MakePreview
  else if CurPageID = Preview.ID then begin
    Result := CheckT3;
    exit;
  end;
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

function GetWindowLong(Wnd: HWND; Index: Integer): Integer;
  external 'GetWindowLongW@user32.dll stdcall';
function SetWindowLong(Wnd: HWND; Index, Value: Integer): Integer;
  external 'SetWindowLongW@user32.dll stdcall';

procedure WrapButton(Wnd: HWND);
begin
  { GWL_STYLE, BS_MULTILINE }
  SetWindowLong(Wnd,-16,GetWindowLong(Wnd,-16) or $2000);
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
  DisplayNames[0] := 'Claude';
  DisplayNames[1] := 'Codex';
  DisplayNames[2] := 'OpenCode';
  LabelAt(Agents,0,0,T('Lead','리드'));
  LabelAt(Agents,335,0,T('Workers','작업자'));
  for I := 0 to 2 do begin
    Leads[I] := TNewRadioButton.Create(Agents);
    Leads[I].Parent := Agents.Surface;
    Leads[I].SetBounds(0,ScaleY(23+I*38),ScaleX(330),ScaleY(36));
    Leads[I].OnClick := @LeadChanged;
    Workers[I] := TNewCheckBox.Create(Agents);
    Workers[I].Parent := Agents.Surface;
    Workers[I].SetBounds(ScaleX(335),ScaleY(23+I*38),Agents.SurfaceWidth-ScaleX(335),ScaleY(36));
    WrapButton(Leads[I].Handle);
    WrapButton(Workers[I].Handle);
  end;
  AgentNote := LabelAt(Agents,0,142,'');
  RefreshButton := TNewButton.Create(Agents);
  RefreshButton.Parent := Agents.Surface;
  RefreshButton.SetBounds(0,ScaleY(187),ScaleX(140),ScaleY(28));
  RefreshButton.Caption := T('Check again','다시 확인');
  RefreshButton.OnClick := @RefreshAgents;
  ModePage := CreateInputOptionPage(Agents.ID,T('Mode','모드'),T('Choose features','기능 선택'),'',True,False);
  ModePage.Add(T('Light — Share instructions, notes and project status.','간편 — 지침, 기록과 프로젝트 현황을 공유합니다.'));
  ModePage.Add(T('Full (recommended) — Also assign work by usage and show usage in Claude.',
    '전체 (권장) — 사용량에 따라 일을 배정하고 Claude에 사용량도 표시합니다.'));
  Preview := CreateCustomPage(ModePage.ID,T('Review changes','변경 사항 확인'),
    T('Continue to approve and install these changes.','계속하면 다음 변경 사항을 승인하고 설치합니다.'));
  Memo := TNewMemo.Create(Preview);
  Memo.Parent := Preview.Surface;
  Memo.Align := alClient;
  Memo.ReadOnly := True;
  Memo.ScrollBars := ssVertical;
  PromptMemo := TNewMemo.Create(WizardForm);
  PromptMemo.Parent := WizardForm.FinishedPage;
  PromptMemo.SetBounds(WizardForm.FinishedLabel.Left,ScaleY(200),WizardForm.FinishedLabel.Width,ScaleY(56));
  PromptMemo.ReadOnly := True;
  PromptMemo.WordWrap := True;
  PromptMemo.Visible := False;
  CopyButton := TNewButton.Create(WizardForm);
  CopyButton.Parent := WizardForm.FinishedPage;
  CopyButton.SetBounds(WizardForm.FinishedLabel.Left,ScaleY(264),ScaleX(160),ScaleY(28));
  CopyButton.Caption := T('Copy text','문장 복사');
  CopyButton.OnClick := @CopyPrompt;
  CopyButton.Visible := False;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  Root, Args, Help: String;
  OK: Boolean;
begin
  if CurUninstallStep = usUninstall then begin
    Lang := ActiveLanguage;
    Root := ExpandConstant('{app}');
    RegQueryStringValue(HKCU,'Software\T3Harness','Node',Node);
    RegQueryStringValue(HKCU,'Software\T3Harness','Data',Data);
    Args := 'uninstall';
    OK := FileExists(Node) and FileExists(Root + '\run.cjs') and FileExists(Root + '\app\bin\harness.mjs');
    if OK and not UninstallSilent then begin
      OK := RunCLI(Root,'detect --json');
      if OK then DeleteData := MsgBox(T('Also delete harness data (memory, handoffs, backups)? Usually No.',
        '하네스 데이터(기록, 인수인계, 백업)도 삭제할까요? 보통은 아니요를 선택하세요.') + #13#10 + Data,
        mbConfirmation, MB_YESNO or MB_DEFBUTTON2) = IDYES;
      if DeleteData then Args := Args + ' --delete-data';
    end;
    if OK then OK := RunCLI(Root,Args);
    if not OK then begin
      Help := T('Automatic unhooking failed. Remove these items manually:',
        '자동 연결 해제에 실패했습니다. 다음 항목을 직접 삭제하세요.') + #13#10 +
        OutputText + #13#10 +
        'CLAUDE.md / AGENTS.md: <!-- t3-harness:begin ... --> ... <!-- t3-harness:end ... -->' + #13#10 +
        'T3 settings.json: mcpServers > t3-harness' + #13#10 +
        'Claude settings.json: UserPromptSubmit ' + T('hook containing --t3h','중 --t3h가 있는 훅') + #13#10 +
        T('Continue removing the program anyway?', '그래도 프로그램을 제거할까요?');
      Log(Help);
      if not UninstallSilent then
        if MsgBox(Help,mbError,MB_YESNO or MB_DEFBUTTON2) <> IDYES then Abort;
    end;
  end;
  if (CurUninstallStep = usPostUninstall) and not UninstallSilent and not DeleteData then
    MsgBox(T('Data kept in ', '데이터 보관 위치 ') + Data,mbInformation,MB_OK);
end;
