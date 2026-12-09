Option Explicit

Const TASK_NAME = "Digital Tie V1 Host"

Dim fso, shell, projectRoot, pythonPath, appPath, cmdPath, logPath
Dim stamp, logFile, scheduledMode, netstatProcess, netstatText, netstatLine
Dim expression, match, listeners, listenerPid, processSet, processItem
Dim commandLine, isV1, unknownOwner, markerPath, markerText, markerFile
Dim launchCommand, exitCode

Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
projectRoot = fso.GetParentFolderName(WScript.ScriptFullName)
pythonPath = projectRoot & "\venv\Scripts\python.exe"
appPath = projectRoot & "\app.py"
cmdPath = shell.ExpandEnvironmentStrings("%ComSpec%")

stamp = CStr(Year(Now)) _
    & Right("0" & CStr(Month(Now)), 2) _
    & Right("0" & CStr(Day(Now)), 2) & "-" _
    & Right("0" & CStr(Hour(Now)), 2) _
    & Right("0" & CStr(Minute(Now)), 2) _
    & Right("0" & CStr(Second(Now)), 2)
logPath = projectRoot & "\startup-" & stamp & ".log"

Set logFile = fso.CreateTextFile(logPath, True, False)
logFile.WriteLine "Digital Tie V1 guarded launcher"
logFile.WriteLine "Started: " & CStr(Now)
logFile.WriteLine "Project: " & projectRoot
logFile.WriteLine "Launcher: " & WScript.ScriptFullName
logFile.WriteLine "Interpreter: " & pythonPath
logFile.WriteLine "Entry point: " & appPath

scheduledMode = False
If WScript.Arguments.Count = 1 Then
    scheduledMode = (LCase(WScript.Arguments(0)) = "--scheduled")
End If

If Not scheduledMode Then
    logFile.WriteLine "Requesting the interactive-user Task Scheduler instance."
    logFile.Close
    On Error Resume Next
    shell.CurrentDirectory = projectRoot
    exitCode = shell.Run("""" & shell.ExpandEnvironmentStrings("%WINDIR%\System32\schtasks.exe") _
        & """ /run /tn """ & TASK_NAME & """", 0, True)
    If Err.Number <> 0 Then
        WScript.Echo "Could not request the Digital Tie V1 scheduled launch: " & Err.Description
        WScript.Quit 2
    End If
    On Error GoTo 0
    WScript.Quit exitCode
End If

logFile.WriteLine "Running as the scheduled interactive-user task."
If Not fso.FileExists(pythonPath) Or Not fso.FileExists(appPath) Then
    logFile.WriteLine "ERROR: Required V1 interpreter or app.py is missing."
    logFile.Close
    WScript.Quit 2
End If

' Fail closed if the listener table cannot be read or its owner cannot be verified.
On Error Resume Next
Set netstatProcess = shell.Exec("netstat.exe -ano -p tcp")
If Err.Number <> 0 Then
    logFile.WriteLine "ERROR: Could not inspect TCP listeners: " & Err.Description
    logFile.Close
    WScript.Quit 3
End If
netstatText = netstatProcess.StdOut.ReadAll
netstatProcess.StdErr.ReadAll
Do While netstatProcess.Status = 0
    WScript.Sleep 100
Loop
If netstatProcess.ExitCode <> 0 Then
    logFile.WriteLine "ERROR: netstat failed with exit code " & CStr(netstatProcess.ExitCode)
    logFile.Close
    WScript.Quit 3
End If
On Error GoTo 0

Set expression = New RegExp
expression.Pattern = "^\s*TCP\s+(\S+)\s+\S+\s+LISTENING\s+(\d+)\s*$"
expression.IgnoreCase = True
expression.Global = False
Set listeners = CreateObject("Scripting.Dictionary")
For Each netstatLine In Split(netstatText, vbCrLf)
    If expression.Test(netstatLine) Then
        Set match = expression.Execute(netstatLine)(0)
        If LCase(Right(match.SubMatches(0), 5)) = ":5000" Then
            listenerPid = CStr(match.SubMatches(1))
            If Not listeners.Exists(listenerPid) Then listeners.Add listenerPid, match.SubMatches(0)
        End If
    End If
Next

If listeners.Count > 0 Then
    unknownOwner = False
    For Each listenerPid In listeners.Keys
        isV1 = False
        commandLine = ""
        On Error Resume Next
        Set processSet = GetObject("winmgmts:{impersonationLevel=impersonate}!\\.\root\cimv2").ExecQuery( _
            "SELECT CommandLine FROM Win32_Process WHERE ProcessId=" & CStr(listenerPid))
        If Err.Number = 0 Then
            For Each processItem In processSet
                commandLine = processItem.CommandLine
                If Not IsNull(commandLine) Then
                    isV1 = (InStr(1, commandLine, pythonPath, vbTextCompare) > 0 _
                        And InStr(1, commandLine, "app.py", vbTextCompare) > 0)
                    If isV1 Then
                        markerPath = projectRoot & "\key-hold-diagnostics.log"
                        If fso.FileExists(markerPath) Then
                            Set markerFile = fso.OpenTextFile(markerPath, 1, False, 0)
                            markerText = markerFile.ReadAll
                            markerFile.Close
                            isV1 = (InStr(1, markerText, "pid=" & CStr(listenerPid) _
                                & " app=" & appPath, vbTextCompare) > 0)
                        Else
                            isV1 = False
                        End If
                    End If
                End If
            Next
        End If
        Err.Clear
        On Error GoTo 0

        If isV1 Then
            logFile.WriteLine "Port 5000 already belongs to V1 PID " & listenerPid & _
                " (" & listeners(listenerPid) & "); refusing a duplicate launch."
        Else
            unknownOwner = True
            logFile.WriteLine "Port 5000 is occupied by PID " & listenerPid & _
                " (" & listeners(listenerPid) & "); owner is not confirmed as V1. Refusing launch."
        End If
    Next
    If unknownOwner Or listeners.Count > 0 Then
        logFile.WriteLine "No new V1 process was started."
        logFile.Close
        WScript.Quit 0
    End If
End If

logFile.WriteLine "Port 5000 is free; starting V1 hidden with stdout/stderr captured."
logFile.WriteLine "Working directory: " & projectRoot
logFile.Close

shell.CurrentDirectory = projectRoot
launchCommand = """" & cmdPath & """ /d /s /c " _
    & """" & """" & pythonPath & """ -u """ & appPath & """ >> """ & logPath & """ 2>&1"""
On Error Resume Next
exitCode = shell.Run(launchCommand, 0, True)
If Err.Number <> 0 Then
    Set logFile = fso.OpenTextFile(logPath, 8, False, 0)
    logFile.WriteLine "VBS launch error " & CStr(Err.Number) & ": " & Err.Description
    logFile.Close
    WScript.Quit 4
End If
On Error GoTo 0

Set logFile = fso.OpenTextFile(logPath, 8, False, 0)
logFile.WriteLine "V1 process exited with code " & CStr(exitCode) & " at " & CStr(Now)
logFile.Close
WScript.Quit exitCode
