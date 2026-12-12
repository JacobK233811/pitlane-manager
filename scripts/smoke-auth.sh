#!/usr/bin/env bash
# Manual smoke test for the login, demo, sign-up and admin flows.
# Run the dev server first, then: bash scripts/smoke-auth.sh
# It expects a fresh database: the setup and sign-up steps answer 409 on a
# second run, which is the guard working, not a failure.
set -u
B=http://127.0.0.1:5173
A=/tmp/pitlane-admin.jar
D=/tmp/pitlane-demo.jar
S=/tmp/pitlane-signup.jar
O=http://127.0.0.1:5173
rm -f "$A" "$D" "$S"

call() { # label, curl args...
  local label=$1
  shift
  echo
  echo "== $label"
  curl -s -w '\n[http %{http_code}]\n' "$@"
}

call "status before setup" "$B/api/auth/status"

call "setup admin" -c "$A" -H "Origin: $O" -H 'content-type: application/json' \
  -d '{"name":"Jacob","email":"jacob@example.com","password":"adminpass123"}' \
  "$B/api/auth/setup"

call "admin me" -b "$A" "$B/api/me"

call "admin workspace is empty" -b "$A" "$B/api/contacts"

call "admin user list" -b "$A" "$B/api/admin/users"

call "second setup is refused" -H "Origin: $O" -H 'content-type: application/json' \
  -d '{"name":"Other","email":"other@example.com","password":"adminpass123"}' \
  "$B/api/auth/setup"

call "demo login" -c "$D" -H "Origin: $O" -X POST "$B/api/auth/demo"

call "demo me" -b "$D" "$B/api/me"

call "demo has seeded leads" -b "$D" "$B/api/contacts?page=1"

call "customer signup" -c "$S" -H "Origin: $O" -H 'content-type: application/json' \
  -d '{"name":"Sam Rivera","dealership":"Rivera Motors","email":"sam@riveramotors.test","password":"rivera12345"}' \
  "$B/api/auth/signup"

call "customer me" -b "$S" "$B/api/me"

call "customer cannot open admin" -b "$S" "$B/api/admin/users"

call "wrong password" -H "Origin: $O" -H 'content-type: application/json' \
  -d '{"email":"sam@riveramotors.test","password":"not-the-password"}' \
  "$B/api/auth/login"

call "cross-origin login is refused" -H 'Origin: https://evil.test' -H 'content-type: application/json' \
  -d '{"email":"sam@riveramotors.test","password":"rivera12345"}' \
  "$B/api/auth/login"

call "demo reset by admin" -b "$A" -H "Origin: $O" -X POST "$B/api/admin/demo/reset"

call "logout" -b "$S" -c "$S" -H "Origin: $O" -X POST "$B/api/auth/logout"

call "me after logout" -b "$S" "$B/api/me"
