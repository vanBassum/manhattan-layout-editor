#!/usr/bin/env bash
# The checks every branch must pass (docs/parallelle-werkpakketten.md §6 WP-0).
# Usage: scripts/ci.sh [backend|frontend|golden|all]
#   GOLDEN_REQUIRE=geometry,netlist  a function of these modules without an adapter fails instead of being skipped
#   MANHATTAN_RANDOM_CASES=n         random cases per JS built-in in the numerics tests (default 1000000)
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
backend="$root/backend"
# Until the repo is split into frontend/ and backend/ (WP-R), the frontend lives in the root.
frontend="$root/frontend"
[ -f "$frontend/package.json" ] || frontend="$root"
# dotnet reads backend/global.json (SDK, and the Microsoft.Testing.Platform runner for dotnet test) from the working directory.
cd "$backend"

dotnet_test() {
  dotnet test --project "$backend/tests/$1" -c Release --no-build "${@:2}"
}

backend() {
  dotnet build "$backend/Manhattan.slnx" -c Release
  dotnet_test Manhattan.Domain.Tests
  # The domain must give the same answer under every culture (main plan §11.2 #4): tr-TR has the dotted
  # and dotless i, nl-NL the decimal comma. The full random run above already covers the arithmetic.
  for culture in nl-NL tr-TR; do
    MANHATTAN_TEST_CULTURE=$culture MANHATTAN_RANDOM_CASES="${MANHATTAN_RANDOM_CASES:-100000}" dotnet_test Manhattan.Domain.Tests
  done
  # Tests that run ngspice need its container (WP-S1); exit code 8 means none ran.
  dotnet_test Manhattan.Simulation.Tests --filter-not-trait "RequiresNgspice=true" --ignore-exit-code 8
  dotnet_test Manhattan.Api.Tests
}

golden() {
  dotnet build "$backend/tests/Manhattan.Domain.Tests" -c Release
  dotnet build "$backend/tools/Manhattan.Parity" -c Release
  dotnet_test Manhattan.Domain.Tests --filter-class Manhattan.Domain.Tests.Golden.GoldenReplayTests --output Detailed
  # The parity tool answers a function that has no port yet with "missing" (§3.3).
  local answer
  answer="$(echo '{"id":1,"fn":"geometry.unionOutline","args":[]}' | dotnet run --project "$backend/tools/Manhattan.Parity" -c Release --no-build)"
  [ "$answer" = '{"id":1,"missing":true}' ] || { echo "Manhattan.Parity answered: $answer" >&2; exit 1; }
}

frontend() {
  (cd "$frontend" && pnpm install --frozen-lockfile && pnpm build && pnpm test)
}

case "${1:-all}" in
  backend) backend ;;
  frontend) frontend ;;
  golden) golden ;;
  all) backend; golden; frontend ;;
  *) echo "usage: $0 [backend|frontend|golden|all]" >&2; exit 2 ;;
esac
