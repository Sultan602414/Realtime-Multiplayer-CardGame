# Start-Game.ps1 - One command to run the entire Card Game
Write-Host ""
Write-Host "============================================" -ForegroundColor Cyan
Write-Host "   Real-Time Multiplayer Card Game Launcher" -ForegroundColor Cyan
Write-Host "============================================" -ForegroundColor Cyan
Write-Host ""

# 1. Start Docker Desktop if not running
Write-Host "[1/5] Checking Docker..." -ForegroundColor Yellow
$dockerRunning = docker info 2>&1 | Select-String "Server Version"
if (-not $dockerRunning) {
    Write-Host "  Starting Docker Desktop..." -ForegroundColor Gray
    Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
    $maxWait = 30
    for ($i = 0; $i -lt $maxWait; $i++) {
        Start-Sleep -Seconds 5
        $check = docker info 2>&1 | Select-String "Server Version"
        if ($check) { break }
        Write-Host "  Waiting for Docker... ($($i*5)s)" -ForegroundColor Gray
    }
}
Write-Host "  Docker is ready!" -ForegroundColor Green

# 2. Start SQL Server container
Write-Host "[2/5] Starting SQL Server..." -ForegroundColor Yellow
$sqlRunning = docker ps --filter "name=cardgame-sqlserver" --format "{{.Names}}" 2>&1
if ($sqlRunning -ne "cardgame-sqlserver") {
    $sqlExists = docker ps -a --filter "name=cardgame-sqlserver" --format "{{.Names}}" 2>&1
    if ($sqlExists -eq "cardgame-sqlserver") {
        docker start cardgame-sqlserver 2>&1 | Out-Null
    } else {
        docker run -d --name cardgame-sqlserver -e "ACCEPT_EULA=Y" -e "MSSQL_SA_PASSWORD=CardGame@123!" -p 1433:1433 mcr.microsoft.com/mssql/server:2022-latest 2>&1 | Out-Null
    }
    Start-Sleep -Seconds 10
}
Write-Host "  SQL Server running on port 1433" -ForegroundColor Green

# 3. Start Redis container
Write-Host "[3/5] Starting Redis..." -ForegroundColor Yellow
$redisRunning = docker ps --filter "name=cardgame-redis" --format "{{.Names}}" 2>&1
if ($redisRunning -ne "cardgame-redis") {
    $redisExists = docker ps -a --filter "name=cardgame-redis" --format "{{.Names}}" 2>&1
    if ($redisExists -eq "cardgame-redis") {
        docker start cardgame-redis 2>&1 | Out-Null
    } else {
        docker run -d --name cardgame-redis -p 6379:6379 redis:alpine 2>&1 | Out-Null
    }
}
Write-Host "  Redis running on port 6379" -ForegroundColor Green

# 4. Start Backend (.NET)
Write-Host "[4/5] Starting Backend API..." -ForegroundColor Yellow
$backendJob = Start-Process -FilePath "dotnet" -ArgumentList "run --environment Development" -WorkingDirectory "$PSScriptRoot\CardGame.API" -PassThru -WindowStyle Normal
Start-Sleep -Seconds 5
Write-Host "  Backend API running on http://localhost:5000" -ForegroundColor Green

# 5. Start Frontend (Angular)
Write-Host "[5/5] Starting Frontend..." -ForegroundColor Yellow
$frontendJob = Start-Process -FilePath "cmd" -ArgumentList "/c npm start" -WorkingDirectory "$PSScriptRoot\card-game-frontend" -PassThru -WindowStyle Normal
Start-Sleep -Seconds 3

Write-Host ""
Write-Host "============================================" -ForegroundColor Green
Write-Host "   All services are starting!" -ForegroundColor Green
Write-Host "============================================" -ForegroundColor Green
Write-Host ""
Write-Host "  Frontend:  http://localhost:4200" -ForegroundColor Cyan
Write-Host "  Swagger:   http://localhost:5000/swagger" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Press Enter to stop all services..." -ForegroundColor Gray
Read-Host

# Cleanup
Write-Host "Stopping services..." -ForegroundColor Yellow
Stop-Process -Id $backendJob.Id -Force -ErrorAction SilentlyContinue
Stop-Process -Id $frontendJob.Id -Force -ErrorAction SilentlyContinue
Get-Process -Name "node" -ErrorAction SilentlyContinue | Stop-Process -Force
docker stop cardgame-sqlserver cardgame-redis 2>&1 | Out-Null
Write-Host "All services stopped." -ForegroundColor Green
