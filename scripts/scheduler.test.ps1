[CmdletBinding()]
param([string] $PhpPath)

$ErrorActionPreference = 'Stop'
$candidate = $PhpPath
if (-not $candidate -and $env:EDUCATRAK_PHP_PATH) { $candidate = $env:EDUCATRAK_PHP_PATH }
if (-not $candidate) { $command = Get-Command php.exe -ErrorAction SilentlyContinue; if (-not $command) { $command = Get-Command php -ErrorAction SilentlyContinue }; if ($command) { $candidate = $command.Source } }
if (-not $candidate -or -not (Test-Path -LiteralPath $candidate -PathType Leaf)) { throw 'Supply -PhpPath or make standalone PHP available on PATH.' }
$candidate = (Resolve-Path -LiteralPath $candidate).Path
& $candidate -r 'exit(PHP_VERSION_ID >= 80401 && extension_loaded(\"pdo_mysql\") && extension_loaded(\"zip\") ? 0 : 1);' *> $null
if ($LASTEXITCODE -ne 0) { throw 'Select PHP 8.4.1 or later with pdo_mysql and zip extensions enabled.' }
$name = 'EducatraK Scheduler Test ' + [guid]::NewGuid().ToString('N')
$started = $false
try {
    $action = New-ScheduledTaskAction -Execute $candidate -Argument '-v' -WorkingDirectory $env:TEMP
    $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1)
    $principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType S4U -RunLevel Limited
    $settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
    Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Temporary EducatraK scheduler integration test.' | Out-Null
    Start-ScheduledTask -TaskName $name
    $started = $true
    $deadline = (Get-Date).AddSeconds(20)
    do { Start-Sleep -Milliseconds 500; $info = Get-ScheduledTaskInfo -TaskName $name; $task = Get-ScheduledTask -TaskName $name } while ($task.State -eq 'Running' -and (Get-Date) -lt $deadline)
    if ($task.State -eq 'Running') { throw 'The temporary scheduler task did not finish before timeout.' }
    if ($info.LastTaskResult -ne 0) { throw "The temporary scheduler task returned $($info.LastTaskResult)." }
    Write-Output 'Temporary scheduled task ran PHP successfully.'
}
finally {
    Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue
    if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) { throw 'Temporary scheduler task cleanup failed.' }
}
