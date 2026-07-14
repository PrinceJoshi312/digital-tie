WScript.Sleep 10000  ' Wait 10 seconds after login

Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)

WshShell.Run "cmd.exe /c cd /d """ & scriptDir & """ && .\venv\Scripts\python.exe app.py", 0, False