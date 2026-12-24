@echo off
title AprioriSense - Launcher
echo =================================================================
echo   Scalable Association-Rule Mining Estimator (Apriori Baseline)
echo =================================================================
echo.
echo Make sure MySQL 8.0 is running and database "apriori_estimator" exists!
echo (Run database\schema.sql once in MySQL Workbench if not done yet.)
echo.

echo [1/3] Starting Python FastAPI ML Service on port 8000...
start "AprioriSense - Python ML Service" cmd /k "cd /d %~dp0ml-service && if not exist .venv (python -m venv .venv && .venv\Scripts\pip install -r requirements.txt) && .venv\Scripts\python -m uvicorn main:app --host 0.0.0.0 --port 8000"

timeout /t 3 /nobreak >nul

echo [2/3] Starting Spring Boot Backend on port 8080...
start "AprioriSense - Spring Boot Backend" cmd /k "cd /d %~dp0backend && mvn spring-boot:run"

timeout /t 6 /nobreak >nul

echo [3/3] Starting React Vite Frontend on port 5173...
start "AprioriSense - React Frontend" cmd /k "cd /d %~dp0frontend && if not exist node_modules (npm install) && npm run dev"

echo.
echo All 3 services are starting in separate windows!
echo Open your browser to: http://localhost:5173
pause
