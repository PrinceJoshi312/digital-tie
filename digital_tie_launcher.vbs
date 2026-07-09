Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
WshShell.Run "cmd.exe /c cd /d " & Chr(34) & scriptDir & Chr(34) & " && .\venv\Scripts\python.exe app.py", 0, false
