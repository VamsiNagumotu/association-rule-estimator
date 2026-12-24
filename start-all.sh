#!/usr/bin/env bash
set -e
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Starting AprioriSense services..."

# 1. Python ML Service
cd "$ROOT_DIR/ml-service"
if [ ! -d ".venv" ]; then
  python3 -m venv .venv
  .venv/bin/pip install -r requirements.txt
fi
.venv/bin/python -m uvicorn main:app --host 0.0.0.0 --port "${ML_SERVICE_PORT:-8000}" &
ML_PID=$!

# 2. Spring Boot Backend
cd "$ROOT_DIR/backend"
if [ -f target/estimator-backend-1.0.0.jar ]; then
  java -jar target/estimator-backend-1.0.0.jar &
else
  mvn spring-boot:run &
fi
BE_PID=$!

# 3. React Vite Frontend
cd "$ROOT_DIR/frontend"
if [ ! -d "node_modules" ]; then
  npm install
fi
npm run dev &
FE_PID=$!

trap "kill $ML_PID $BE_PID $FE_PID 2>/dev/null || true" EXIT
echo "Frontend: http://localhost:5173 | Backend: http://localhost:8080 | ML Service: http://localhost:8000"
wait
