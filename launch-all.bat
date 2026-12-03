@echo off
chcp 65001 >nul
echo ============================================
echo  LANCEMENT DES SERVICES HEWAGRI E-COMMERCE
echo ============================================
echo.

echo 🚀 Démarrage du Backend API (Port 3002)...
start "Backend API" cmd /k "cd /d C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagri-ecommerce-Backend\ecom-kivugreen-backend-ts-main && npx ts-node-dev --respawn --transpile-only ./src/__server/"

echo Attente de 5 secondes pour le backend...
timeout /t 5 /nobreak >nul

echo 🚀 Démarrage du Frontend E-Commerce (Port 3001)...
start "Frontend E-Commerce" cmd /k "cd /d C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagri-ecommerce-Frontend && npx cross-env NODE_OPTIONS=--max-old-space-size=4096 next dev"

echo 🚀 Démarrage du Frontend Administration (Port 4003)...
start "Frontend Administration" cmd /k "cd /d C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagreen-administration-Frontend && npx next dev -p 4003"

echo 🚀 Démarrage du POS Mobile - Expo Web (Port 8081)...
start "POS Mobile (Expo Web)" cmd /k "cd /d C:\Users\MC\HEWAGRI-ECOMMERCE\Hewagri-POS-mobile\ecom-kivugreen-pos-main && npx expo start --web"

echo.
echo ============================================
echo  TOUS LES SERVICES ONT ÉTÉ LANCÉS
echo ============================================
echo.
echo 📋 RÉCAPITULATIF DES URLs:
echo    Backend API:         http://localhost:3002
echo    Frontend E-Commerce: http://localhost:3001
echo    Frontend Admin:      http://localhost:4003
echo    POS Mobile (Web):    http://localhost:8081
echo.
echo Fermez les fenêtres de commande pour arrêter les services.
echo.
pause
