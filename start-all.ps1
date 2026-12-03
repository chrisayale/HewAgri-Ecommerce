#!/usr/bin/env pwsh
<#
.SYNOPSIS
    Lance tous les services HEWAGRI E-Commerce en local
.DESCRIPTION
    Ce script démarre le backend, les 2 frontends (e-commerce et administration) et l'application POS mobile
#>

param(
    [switch]$SkipInstall = $false,
    [switch]$BackendOnly = $false,
    [switch]$FrontendOnly = $false,
    [switch]$AdminOnly = $false,
    [switch]$PosOnly = $false
)

# Couleurs pour l'affichage
$colors = @{
    Reset = [char]27 + "[0m"
    Red = [char]27 + "[31m"
    Green = [char]27 + "[32m"
    Yellow = [char]27 + "[33m"
    Blue = [char]27 + "[34m"
    Magenta = [char]27 + "[35m"
    Cyan = [char]27 + "[36m"
    White = [char]27 + "[37m"
}

function Write-Color([string]$message, [string]$color = "White") {
    Write-Host "$($colors[$color])$message$($colors.Reset)"
}

function Write-Header([string]$message) {
    Write-Host ""
    Write-Color "╔══════════════════════════════════════════════════════════════╗" "Cyan"
    Write-Color "║ $message" "Cyan"
    Write-Color "╚══════════════════════════════════════════════════════════════╝" "Cyan"
    Write-Host ""
}

function Check-Prerequisites {
    Write-Header "VÉRIFICATION DES PRÉREQUIS"

    $errors = @()

    # Vérifier Node.js
    try {
        $nodeVersion = node --version
        Write-Color "✓ Node.js: $nodeVersion" "Green"
    } catch {
        $errors += "Node.js n'est pas installé ou n'est pas dans le PATH"
    }

    # Vérifier npm
    try {
        $npmVersion = npm --version
        Write-Color "✓ npm: $npmVersion" "Green"
    } catch {
        $errors += "npm n'est pas installé ou n'est pas dans le PATH"
    }

    # Vérifier MySQL (optionnel, peut être dans Docker)
    try {
        $mysqlVersion = mysql --version
        Write-Color "✓ MySQL: $mysqlVersion" "Green"
    } catch {
        Write-Color "⚠ MySQL non trouvé dans PATH (peut être dans Docker)" "Yellow"
    }

    # Vérifier Expo CLI pour POS
    try {
        $expoVersion = npx expo --version 2>$null
        Write-Color "✓ Expo CLI: $expoVersion" "Green"
    } catch {
        Write-Color "⚠ Expo CLI non installé globalement (sera installé via npx)" "Yellow"
    }

    if ($errors.Count -gt 0) {
        Write-Color "ERREURS:" "Red"
        $errors | ForEach-Object { Write-Color "  ✗ $_" "Red" }
        exit 1
    }
}

function Install-Dependencies {
    param([string]$Path, [string]$Name)

    Write-Color "📦 Installation des dépendances pour $Name..." "Yellow"
    Push-Location $Path
    try {
        npm install 2>&1 | Out-Null
        Write-Color "✓ Dépendances installées pour $Name" "Green"
    } catch {
        Write-Color "✗ Échec de l'installation pour $Name" "Red"
        throw
    } finally {
        Pop-Location
    }
}

function Start-Backend {
    Write-Header "DÉMARRAGE DU BACKEND (Port 3002)"

    $backendPath = "C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagri-ecommerce-Backend\ecom-kivugreen-backend-ts-main"

    if (-not (Test-Path "$backendPath\node_modules") -and -not $SkipInstall) {
        Install-Dependencies $backendPath "Backend"
    }

    Write-Color "🚀 Démarrage du backend sur http://localhost:3002" "Green"
    Write-Color "   API Docs: http://localhost:3002/api-docs (si configuré)" "Cyan"

    # Démarrer en arrière-plan
    $backendJob = Start-Job -ScriptBlock {
        param($path)
        Set-Location $path
        npm run dev
    } -ArgumentList $backendPath -Name "Backend"

    return $backendJob
}

function Start-FrontendEcommerce {
    Write-Header "DÉMARRAGE FRONTEND E-COMMERCE (Port 3001)"

    $frontendPath = "C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagri-ecommerce-Frontend"

    if (-not (Test-Path "$frontendPath\node_modules") -and -not $SkipInstall) {
        Install-Dependencies $frontendPath "Frontend E-Commerce"
    }

    Write-Color "🚀 Démarrage du frontend e-commerce sur http://localhost:3001" "Green"

    $frontendJob = Start-Job -ScriptBlock {
        param($path)
        Set-Location $path
        npm run dev
    } -ArgumentList $frontendPath -Name "FrontendEcommerce"

    return $frontendJob
}

function Start-FrontendAdmin {
    Write-Header "DÉMARRAGE FRONTEND ADMINISTRATION (Port 4003)"

    $adminPath = "C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagreen-administration-Frontend"

    if (-not (Test-Path "$adminPath\node_modules") -and -not $SkipInstall) {
        Install-Dependencies $adminPath "Frontend Administration"
    }

    Write-Color "🚀 Démarrage du frontend administration sur http://localhost:4003" "Green"

    $adminJob = Start-Job -ScriptBlock {
        param($path)
        Set-Location $path
        npm run dev
    } -ArgumentList $adminPath -Name "FrontendAdmin"

    return $adminJob
}

function Start-POSMobile {
    Write-Header "DÉMARRAGE POS MOBILE (Expo - Port 8081)"

    $posPath = "C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagri-POS-mobile\ecom-kivugreen-pos-main"

    if (-not (Test-Path "$posPath\node_modules") -and -not $SkipInstall) {
        Install-Dependencies $posPath "POS Mobile"
    }

    Write-Color "🚀 Démarrage de l'application POS Mobile (Expo)" "Green"
    Write-Color "   Interface Web: http://localhost:8081" "Cyan"
    Write-Color "   Scannez le QR code avec l'app Expo Go sur mobile" "Cyan"

    $posJob = Start-Job -ScriptBlock {
        param($path)
        Set-Location $path
        npx expo start --web
    } -ArgumentList $posPath -Name "POSMobile"

    return $posJob
}

function Wait-ForServices {
    param([array]$Jobs)

    Write-Header "SERVICES EN COURS D'EXÉCUTION"
    Write-Color "Appuyez sur Ctrl+C pour arrêter tous les services" "Yellow"
    Write-Host ""

    # Afficher les URLs
    Write-Color "📋 RÉCAPITULATIF DES URLs:" "Cyan"
    Write-Color "   Backend API:         http://localhost:3002" "White"
    Write-Color "   Frontend E-Commerce: http://localhost:3001" "White"
    Write-Color "   Frontend Admin:      http://localhost:4003" "White"
    Write-Color "   POS Mobile (Web):    http://localhost:8081" "White"
    Write-Host ""

    try {
        # Attendre indéfiniment
        $Jobs | Wait-Job -Timeout -1
    } catch [System.Management.Automation.JobException] {
        # Ignorer les erreurs de job
    } finally {
        Stop-AllServices $Jobs
    }
}

function Stop-AllServices {
    param([array]$Jobs)

    Write-Host ""
    Write-Header "ARRÊT DE TOUS LES SERVICES"

    foreach ($job in $Jobs) {
        if ($job.State -eq "Running") {
            Write-Color "Arrêt de $($job.Name)..." "Yellow"
            $job | Stop-Job
            $job | Remove-Job -Force
        }
    }

    # Aussi tuer les processus node restants sur nos ports
    $ports = @(3001, 3002, 4003, 8081)
    foreach ($port in $ports) {
        $process = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty OwningProcess
        if ($process) {
            try {
                Stop-Process -Id $process -Force -ErrorAction SilentlyContinue
                Write-Color "Processus sur le port $port arrêté" "Green"
            } catch { }
        }
    }

    Write-Color "✅ Tous les services ont été arrêtés" "Green"
}

# Point d'entrée principal
Write-Header "HEWAGRI E-COMMERCE - LANCEMENT LOCAL"

Check-Prerequisites

$jobs = @()

if ($BackendOnly) {
    $jobs += Start-Backend
} elseif ($FrontendOnly) {
    $jobs += Start-FrontendEcommerce
} elseif ($AdminOnly) {
    $jobs += Start-FrontendAdmin
} elseif ($PosOnly) {
    $jobs += Start-POSMobile
} else {
    # Lancer tout par défaut
    $jobs += Start-Backend
    Start-Sleep -Seconds 3  # Attendre que le backend soit prêt
    $jobs += Start-FrontendEcommerce
    $jobs += Start-FrontendAdmin
    $jobs += Start-POSMobile
}

Wait-ForServices $jobs
