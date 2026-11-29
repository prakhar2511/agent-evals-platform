$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $RepoRoot

Write-Host "==> bringing stack up with stub Hermes" -ForegroundColor Cyan
$env:HERMES_BIN = "/repo/scripts/hermes-stub.py"
$env:HERMES_GATEWAY_MODE = "disabled"
docker compose up --build -d
if ($LASTEXITCODE -ne 0) { throw "docker compose up failed" }

try {
    Write-Host "==> waiting for API" -ForegroundColor Cyan
    $ready = $false
    for ($i = 0; $i -lt 120; $i++) {
        try {
            $r = Invoke-WebRequest -Uri "http://127.0.0.1:3000/api/tasks" -UseBasicParsing -TimeoutSec 2
            if ($r.StatusCode -eq 200) { $ready = $true; break }
        } catch { }
        Start-Sleep -Seconds 2
    }
    if (-not $ready) { throw "API never became ready; check 'docker compose logs backend'" }

    Write-Host "==> seeding" -ForegroundColor Cyan
    docker compose exec -T backend node dist/scripts/seed.js
    if ($LASTEXITCODE -ne 0) { throw "seed failed" }

    $taskList = Invoke-RestMethod http://127.0.0.1:3000/api/tasks
    $configList = Invoke-RestMethod http://127.0.0.1:3000/api/configs
    $taskCount = if ($taskList -is [array]) { $taskList.Length } else { 1 }
    $configCount = if ($configList -is [array]) { $configList.Length } else { 1 }
    Write-Host "tasks=$taskCount configs=$configCount"
    if ($taskCount -lt 10) { throw "need >=10 tasks; got $taskCount" }
    if ($configCount -lt 2) { throw "need >=2 configs; got $configCount" }

    Write-Host "==> creating experiment" -ForegroundColor Cyan
    $taskIds = @($taskList | ForEach-Object { $_.id })
    $configIds = @($configList | Select-Object -First 2 | ForEach-Object { $_.id })
    $body = @{
        name               = "smoke"
        configIds          = $configIds
        taskIds            = $taskIds
        repetitionsPerTask = 3
    } | ConvertTo-Json
    $exp = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:3000/api/experiments" -Body $body -ContentType "application/json"
    Write-Host "experiment=$($exp.id)"

    Write-Host "==> waiting for completion" -ForegroundColor Cyan
    $status = "PENDING"
    for ($i = 0; $i -lt 180; $i++) {
        $status = (Invoke-RestMethod "http://127.0.0.1:3000/api/experiments/$($exp.id)").status
        Write-Host "  status=$status"
        if ($status -eq "COMPLETED") { break }
        if ($status -eq "FAILED") { throw "experiment FAILED; check 'docker compose logs backend'" }
        Start-Sleep -Seconds 2
    }
    if ($status -ne "COMPLETED") { throw "timeout waiting for experiment completion" }

    Write-Host "==> verifying runs and comparison" -ForegroundColor Cyan
    $runs = Invoke-RestMethod "http://127.0.0.1:3000/api/runs/experiment/$($exp.id)"
    $runCount = if ($runs -is [array]) { $runs.Length } elseif ($null -eq $runs) { 0 } else { 1 }
    $expectedRuns = $taskCount * $configIds.Length * 3
    if ($runCount -ne $expectedRuns) { throw "expected $expectedRuns runs; got $runCount" }
    foreach ($run in $runs) {
        if ($run.status -notin @("PASSED", "FAILED") -or $null -eq $run.score) {
            throw "run $($run.id) did not produce a valid score: $($run.status) $($run.errorMessage)"
        }
    }
    $comparisons = Invoke-RestMethod "http://127.0.0.1:3000/api/experiments/$($exp.id)/comparisons"
    $comparisonCount = if ($comparisons -is [array]) { $comparisons.Length } elseif ($null -eq $comparisons) { 0 } else { 1 }
    if ($comparisonCount -lt 1) { throw "no comparison row was persisted" }

    Write-Host "==> SMOKE PASS" -ForegroundColor Green
}
finally {
    Write-Host "==> tearing down" -ForegroundColor Cyan
    docker compose down
}