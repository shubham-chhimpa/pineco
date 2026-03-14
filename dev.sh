#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
#  Pineco — local build & run script
#  Usage:
#    ./dev.sh          # build + start everything
#    ./dev.sh stop     # stop all containers
#    ./dev.sh restart  # stop → rebuild → start
#    ./dev.sh logs     # tail logs from all services
#    ./dev.sh migrate  # run django migrations inside the container
#    ./dev.sh clean    # stop + remove volumes (wipes DB)
# ─────────────────────────────────────────────────────────────
set -euo pipefail

COMPOSE="docker compose"
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# ── Colours ────────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
RESET='\033[0m'

info()    { echo -e "${CYAN}${BOLD}[pineco]${RESET} $*"; }
success() { echo -e "${GREEN}${BOLD}[✓]${RESET} $*"; }
warn()    { echo -e "${YELLOW}${BOLD}[!]${RESET} $*"; }
error()   { echo -e "${RED}${BOLD}[✗]${RESET} $*"; exit 1; }

# ── Preflight checks ───────────────────────────────────────────
check_deps() {
  command -v docker &>/dev/null || error "Docker not found. Install Docker Desktop first."
  docker info &>/dev/null       || error "Docker daemon is not running. Start Docker Desktop."
  command -v curl &>/dev/null   || warn "curl not found — skipping llama.cpp connectivity check"
}

# ── Check local LLM server ─────────────────────────────────────
check_llm() {
  # Read port from .env if set, default 8080
  local port
  port=$(grep -E '^LOCAL_LLM_BASE_URL=' "$PROJECT_DIR/.env" 2>/dev/null \
    | sed 's|.*:\([0-9]*\)/.*|\1|' || echo "8080")
  port=${port:-8080}

  if command -v curl &>/dev/null; then
    if curl -sf "http://localhost:${port}/v1/models" -o /dev/null 2>&1; then
      success "llama.cpp server is reachable at localhost:${port}"
    else
      warn "llama.cpp server NOT found at localhost:${port}"
      warn "Start it first, e.g.:"
      warn "  llama-server -m /path/to/qwen-3.5-9b.gguf --port ${port}"
      warn "(The app will still work using the fallback keyword parser)"
      echo ""
    fi
  fi
}

# ── Build + start ──────────────────────────────────────────────
cmd_start() {
  check_deps
  check_llm

  cd "$PROJECT_DIR"

  info "Building images..."
  $COMPOSE build --parallel

  info "Starting services (db → backend → frontend → localstack)..."
  $COMPOSE up -d

  info "Waiting for database to be healthy..."
  local retries=20
  while ! $COMPOSE exec -T db pg_isready -U pineco -q 2>/dev/null; do
    retries=$((retries - 1))
    [ $retries -le 0 ] && error "Database never became ready"
    sleep 2
  done
  success "Database is ready"

  info "Running Django migrations..."
  $COMPOSE exec -T backend python3 manage.py migrate --run-syncdb 2>&1 | \
    sed 's/^/    /'

  success "All services are up!"
  echo ""
  echo -e "  ${BOLD}Frontend${RESET}   →  ${GREEN}http://localhost:5173${RESET}"
  echo -e "  ${BOLD}Backend${RESET}    →  ${GREEN}http://localhost:8000${RESET}"
  echo -e "  ${BOLD}LocalStack${RESET} →  ${GREEN}http://localhost:4566${RESET}"
  echo ""
  echo -e "  ${YELLOW}Tip:${RESET} run ${BOLD}./dev.sh logs${RESET} to tail all service logs"
  echo ""
}

# ── Stop ───────────────────────────────────────────────────────
cmd_stop() {
  cd "$PROJECT_DIR"
  info "Stopping all containers..."
  $COMPOSE down
  success "Stopped."
}

# ── Restart ────────────────────────────────────────────────────
cmd_restart() {
  cmd_stop
  cmd_start
}

# ── Logs ───────────────────────────────────────────────────────
cmd_logs() {
  cd "$PROJECT_DIR"
  info "Tailing logs (Ctrl+C to exit)..."
  $COMPOSE logs -f --tail=50
}

# ── Migrate only ───────────────────────────────────────────────
cmd_migrate() {
  cd "$PROJECT_DIR"
  info "Running Django migrations..."
  $COMPOSE exec backend python3 manage.py migrate
  success "Migrations done."
}

# ── Clean (wipes DB volume) ────────────────────────────────────
cmd_clean() {
  cd "$PROJECT_DIR"
  warn "This will DELETE all data (DB volume). Press Ctrl+C to abort."
  sleep 3
  $COMPOSE down -v
  success "Cleaned. All volumes removed."
}

# ── Router ─────────────────────────────────────────────────────
case "${1:-start}" in
  start)   cmd_start   ;;
  stop)    cmd_stop    ;;
  restart) cmd_restart ;;
  logs)    cmd_logs    ;;
  migrate) cmd_migrate ;;
  clean)   cmd_clean   ;;
  *)
    echo "Usage: $0 {start|stop|restart|logs|migrate|clean}"
    exit 1
    ;;
esac
