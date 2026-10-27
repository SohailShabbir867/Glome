#!/usr/bin/env bash
# ==============================================================================
# GLOME Environment Initializer (Linux / macOS / Git Bash)
# LEAD-003 / INF-002
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

node scripts/init-env.js
