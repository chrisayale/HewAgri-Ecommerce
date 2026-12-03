# Lancer tous les services HEWAGRI dans des fenêtres PowerShell persistantes

Write-Host "=== LANCEMENT DES SERVICES HEWAGRI ===" -ForegroundColor Cyan

# 1. Backend API - Port 3002
Write-Host "Démarrage Backend API (3002)..." -ForegroundColor Green
Start-Process powershell.exe -ArgumentList "-NoExit", "-Command", "cd 'C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagri-ecommerce-Backend\ecom-kivugreen-backend-ts-main'; node_modules\.bin\ts-node-dev --respawn --transpile-only .\src\__server\" -WindowStyle Normal

Start-Sleep -Seconds 5

# 2. Frontend E-Commerce - Port 3000
Write-Host "Démarrage Frontend E-Commerce (3000)..." -ForegroundColor Green
Start-Process powershell.exe -ArgumentList "-NoExit", "-Command", "cd 'C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagri-ecommerce-Frontend'; node_modules\.bin\next dev" -WindowStyle Normal

Start-Sleep -Seconds 3

# 3. Frontend Administration - Port 4003
Write-Host "Démarrage Frontend Administration (4003)..." -ForegroundColor Green
Start-Process powershell.exe -ArgumentList "-NoExit", "-Command", "cd 'C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagreen-administration-Frontend'; node_modules\.bin\next dev -p 4003" -WindowStyle Normal

Start-Sleep -Seconds 3

# 4. POS Mobile Web - Port 8081
Write-Host "Démarrage POS Mobile Web (8081)..." -ForegroundColor Green
Start-Process powershell.exe -ArgumentList "-NoExit", "-Command", "cd 'C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagri-POS-mobile\ecom-kivugreen-pos-main'; npx expo start --web" -WindowStyle Normal

Write-Host ""
Write-Host "=== SERVICES LANCÉS ===" -ForegroundColor Cyan
Write-Host "Backend API:         http://localhost:3002" -ForegroundColor White
Write-Host "Frontend E-Commerce: http://localhost:3000" -ForegroundColor White
Write-Host "Frontend Admin:      http://localhost:4003" -ForegroundColor White
Write-Host "POS Mobile Web:      http://localhost:8081" -ForegroundColor White
Write-Host ""
Write-Host "Vérification des ports dans 10 secondes..." -ForegroundColor Yellow
Start-Sleep -Seconds 10

Get-NetTCPConnection -LocalPort 3000,3002,4003,8081 -State Listen 2>$null | Format-Table LocalAddress, LocalPort, State, OwningProcess -AutoSize
