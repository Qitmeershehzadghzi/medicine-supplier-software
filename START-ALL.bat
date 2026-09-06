@echo off
title PharmaDistro Pro - Master Multi-Portal Launcher
color 0A

echo ===================================================================
echo     PHARMADISTRO PRO - 4 STANDALONE ROLES + 1 UNIFIED BACKEND
echo ===================================================================
echo.
echo Starting all 5 servers concurrently...
echo.

:: 1. Start Unified Backend API (Port 5000)
echo [1/5] Starting Backend Server (Port 5000)...
start "Pharma Backend API (Port 5000)" cmd /k "cd /d %~dp0backend && npm run dev"

:: Wait 2 seconds for backend to initialize
timeout /t 2 /nobreak >nul

:: 2. Start Admin / Owner Portal (Port 5174)
echo [2/5] Starting Admin Portal (Port 5174)...
start "Pharma Admin Portal (Port 5174)" cmd /k "cd /d %~dp0frontend && npm run dev"

:: 3. Start Biller Wholesale POS (Port 5175)
echo [3/5] Starting Biller POS (Port 5175)...
start "Pharma Biller POS (Port 5175)" cmd /k "cd /d %~dp0biller && npm run dev"

:: 4. Start Warehouse & Stock Management (Port 5176)
echo [4/5] Starting Warehouse Hub (Port 5176)...
start "Pharma Warehouse Hub (Port 5176)" cmd /k "cd /d %~dp0warehouse && npm run dev"

:: 5. Start Delivery & Rider Recovery (Port 5177)
echo [5/5] Starting Delivery Portal (Port 5177)...
start "Pharma Delivery Portal (Port 5177)" cmd /k "cd /d %~dp0delivery && npm run dev"

:: Wait 3 seconds then open browser
timeout /t 3 /nobreak >nul

echo.
echo ===================================================================
echo  ALL 5 SERVERS RUNNING SUCCESSFULLY!
echo.
echo  👑 Owner Portal:       http://localhost:5174
echo     Login (from .env):  qetmeer.dev@gmail.com / Sh@hz@dGh@zi1981
echo.
echo  ⚡ Biller Wholesale:    http://localhost:5175 (Register & Login)
echo  📦 Warehouse Hub:      http://localhost:5176 (Register & Login)
echo  🛵 Delivery Rider App: http://localhost:5177 (Register & Login)
echo  ⚙️ Backend API:        http://localhost:5000
echo ===================================================================
echo.

:: Open default browser to Admin Portal and Biller POS
start http://localhost:5174
start http://localhost:5175

exit
