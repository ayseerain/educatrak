[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('install', 'status', 'remove')]
    [string] $Action,
    [string] $PhpPath,
    [switch] $DryRun
)

$ErrorActionPreference = 'Stop'
$taskName = 'EducatraK Scheduler'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$backendRoot = Join-Path $projectRoot 'backend'
$artisanPath = Join-Path $backendRoot 'artisan'

function Resolve-PHP {
    param([string] $RequestedPath)
    $candidate = $RequestedPath
    if (-not $candidate -and $env:EDUCATRAK_PHP_PATH) { $candidate = $env:EDUCATRAK_PHP_PATH }
    if (-not $candidate) {
        $command = Get-Command php.exe -ErrorAction SilentlyContinue
        if (-not $command) { $command = Get-Command php -ErrorAction SilentlyContinue }
        if ($command) { $candidate = $command.Source }
    }
    while (-not $candidate -or -not (Test-Path -LiteralPath $candidate -PathType Leaf)) {
        if ([Console]::IsInputRedirected) { throw 'PHP executable was not found. Supply -PhpPath with the full path to php.exe.' }
        $candidate = Read-Host 'Enter the full path to the standalone PHP executable'
    }
    $resolved = (Resolve-Path -LiteralPath $candidate).Path
    if ([IO.Path]::GetFileName($resolved) -notin @('php.exe', 'php')) { throw 'The selected executable must be named php.exe or php.' }
    & $resolved -r 'exit(PHP_VERSION_ID >= 80401 && extension_loaded(\"pdo_mysql\") && extension_loaded(\"zip\") ? 0 : 1);' *> $null
    if ($LASTEXITCODE -ne 0) { throw 'Select PHP 8.4.1 or later with pdo_mysql and zip extensions enabled.' }
    Push-Location $backendRoot
    try { & $resolved $artisanPath --version *> $null } finally { Pop-Location }
    if ($LASTEXITCODE -ne 0) { throw 'The selected PHP executable cannot run this Laravel application.' }
    return $resolved
}

function Show-TaskStatus {
    $task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
    if (-not $task) { Write-Output "$taskName is not installed."; return }
    $info = Get-ScheduledTaskInfo -TaskName $taskName
    $task.Actions | ForEach-Object {
        [pscustomobject]@{
            Name = $taskName
            State = $task.State
            Execute = $_.Execute
            Arguments = $_.Arguments
            WorkingDirectory = $_.WorkingDirectory
            LastRunTime = $info.LastRunTime
            LastTaskResult = $info.LastTaskResult
            CurrentProjectPath = $projectRoot
            ProjectPathMatches = ($_.WorkingDirectory -eq $backendRoot)
        }
    }
}

switch ($Action) {
    'status' { Show-TaskStatus; break }
    'install' {
        if (-not (Test-Path -LiteralPath $artisanPath -PathType Leaf)) { throw "Laravel artisan entry point is missing: $artisanPath" }
        $resolvedPhp = Resolve-PHP $PhpPath
        $principal = [Security.Principal.WindowsIdentity]::GetCurrent().Name
        $trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 1)
        $taskAction = New-ScheduledTaskAction -Execute $resolvedPhp -Argument ('"{0}" schedule:run' -f $artisanPath) -WorkingDirectory $backendRoot
        $taskPrincipal = New-ScheduledTaskPrincipal -UserId $principal -LogonType S4U -RunLevel Limited
        $settings = New-ScheduledTaskSettingsSet -MultipleInstances Parallel -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Hours 1)
        if ($DryRun) {
            [pscustomobject]@{ Name=$taskName; User=$principal; PHP=$resolvedPhp; WorkingDirectory=$backendRoot; Arguments='artisan schedule:run'; Repetition='Every minute'; MultipleInstances='Parallel (backup lock prevents duplicate work)'; LogonType='S4U'; DryRun=$true }
            break
        }
        Register-ScheduledTask -TaskName $taskName -Action $taskAction -Trigger $trigger -Principal $taskPrincipal -Settings $settings -Description 'Runs EducatraK Laravel scheduled tasks every minute.' -Force | Out-Null
        Write-Output "$taskName installed for $principal. Confirm that this account can access each enabled local backup drive."
    }
    'remove' {
        $task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
        if (-not $task) { Write-Output "$taskName is not installed."; break }
        if ($DryRun) { Write-Output "Would remove scheduled task: $taskName"; break }
        $answer = Read-Host "Remove $taskName? Enter Y to confirm"
        if ($answer -notin @('Y', 'y')) { Write-Output 'Removal cancelled.'; break }
        Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
        Write-Output "$taskName removed."
    }
}
