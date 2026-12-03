# Lancer tous les services HEWAGRI en arrière-plan

$ErrorActionPreference = "Stop"

Write-Host "=== LANCEMENT DES SERVICES HEWAGRI E-COMMERCE ===" -ForegroundColor Cyan
Write-Host ""

# Fonction pour démarrer un service dans une nouvelle fenêtre
function Start-ServiceWindow {
    param(
        [string]$Name,
        [string]$Path,
        [string]$Command,
        [string]$Url
    )

    Write-Host "🚀 Démarrage de $Name..." -ForegroundColor Green
    Write-Host "   Chemin: $Path" -ForegroundColor Gray
    Write-Host "   Commande: $Command" -ForegroundColor Gray
    Write-Host "   URL: $Url" -ForegroundColor Cyan

    $scriptBlock = {
        param($path, $cmd)
        Set-Location $path
        & cmd /c $cmd
    }

    Start-Process powershell -ArgumentList "-NoExit", "-Command", "& { `$scriptBlock -path '$Path' -cmd '$Command' }" -WindowStyle Normal

    Write-Host "   ✓ Fenêtre ouverte pour $Name" -ForegroundColor Green
    Write-Host ""
}

# 1. Backend
Start-ServiceWindow `
    -Name "Backend API" `
    -Path "C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagri-ecommerce-Backend\ecom-kivugreen-backend-ts-main" `
    -Command "npx ts-node-dev --respawn --transpile-only ./src/__server/" `
    -Url "http://localhost:3002"

# Attendre un peu que le backend démarre
Start-Sleep -Seconds 5

# 2. Frontend E-Commerce
Start-ServiceWindow `
    -Name "Frontend E-Commerce" `
    -Path "C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagri-ecommerce-Frontend" `
    -Command "npx cross-env NODE_OPTIONS='--max-old-space-size=4096' next dev" `
    -Url "http://localhost:3001"

# 3. Frontend Administration
Start-ServiceWindow `
    -Name "Frontend Administration" `
    -Path "C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagreen-administration-Frontend" `
    -Command "npx next dev -p 4003" `
    -Url "http://localhost:4003"

# 4. POS Mobile (Expo Web)
Start-ServiceWindow `
    -Name "POS Mobile (Expo Web)" `
    -Path "C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagri-POS-mobile\ecom-kivugreen-pos-main" `
    -Command "npx expo start --web" `
    -Url "http://localhost:8081"

Write-Host "=== TOUS LES SERVICES ONT ÉTÉ LANCÉS ===" -ForegroundColor Cyan
Write-Host ""
Write-Host "📋 RÉCAPITULATIF DES URLs:" -ForegroundColor Yellow
Write-Host "   Backend API:         http://localhost:3002" -ForegroundColor White
Write-Host "   Frontend E-Commerce: http://localhost:3001" -ForegroundColor White
Write-Host "   Frontend Admin:      http://localhost:4003" -ForegroundColor White
Write-Host "   POS Mobile (Web):    http://localhost:8081" -ForegroundColor White
Write-Host ""
Write-Host "Fermez les fenêtres PowerShell pour arrêter les services." -ForegroundColor Yellow
