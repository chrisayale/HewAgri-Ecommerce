# Installation du generateur de dossiers de credit (Windows / PowerShell)
# Lancer depuis ce dossier :  powershell -ExecutionPolicy Bypass -File .\installer_windows.ps1
$ErrorActionPreference = "Stop"
Write-Host "1/3 Bibliotheques Python..."
python -m pip install jinja2 qrcode
Write-Host "2/3 Playwright (Node.js) pour le PDF..."
npm install playwright
npx playwright install chromium
Write-Host "3/3 Test sur les deux dossiers d'exemple..."
python tests\test_analyse.py
python generer_dossier.py exemples\membre_pascaline.json
python generer_dossier.py exemples\cooperative_wa_mama.json
Write-Host "Termine : les PDF sont dans le dossier 'sortie'."
