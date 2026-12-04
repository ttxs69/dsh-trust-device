#!/bin/sh
# Read-only preflight for driving the plugin in the user's running DSH web.
# Never starts or stops anything. Exit 0 = worth driving.
HOST="${DSH_HOST:-https://saraceds-macbook-pro.tail3aa741.ts.net}"
JAR="${DSH_COOKIE_JAR:-/tmp/dsh-cookie7.txt}"
PW="${DSH_PLAYWRIGHT:-/Users/sarace/jobsync/package.json}"
root=$(cd "$(dirname "$0")/.." && pwd)
fail=0
ok() { echo "ok   $1"; }
bad() { echo "FAIL $1"; fail=1; }

if [ -r "$JAR" ] && grep -q 'dsh-auth-' "$JAR"; then ok "cookie jar has a dsh-auth- line ($JAR)"; else bad "cookie jar missing or without dsh-auth- ($JAR)"; fi

resp=$(curl -s -m 15 -b "$JAR" -w '\n%{http_code}' "$HOST/api/__trust/status" 2>/dev/null)
code=$(printf '%s' "$resp" | tail -1)
body=$(printf '%s' "$resp" | sed '$d')
host_build=$(printf '%s' "$body" | sed -E 's/.*"clientBuild":"([^"]*)".*/\1/')
version=$(printf '%s' "$body" | sed -E 's/.*"version":"([^"]*)".*/\1/')
if [ "$code" = "200" ] && [ -n "$host_build" ] && [ "$host_build" != "$body" ]; then
  ok "status route 200: version=$version clientBuild=$host_build"
else
  bad "status route answered $code (host down, plugin not linked, or cookie expired)"
fi

lib_build=$(grep -oE "CLIENT_BUILD *= *['\"][^'\"]+['\"]" "$root/lib/client.js" | head -1 | sed -E "s/.*['\"]([^'\"]+)['\"]$/\1/")
if [ -n "$host_build" ] && [ "$host_build" = "$lib_build" ]; then
  ok "host clientBuild matches lib/client.js ($lib_build)"
else
  echo "WARN host clientBuild=$host_build lib/client.js=$lib_build: host half is stale; dsh web needs a restart by the user (not from here)"
fi

wall=$(curl -s -m 15 -o /dev/null -w '%{http_code}' "$HOST/")
if [ "$wall" = "401" ]; then ok "auth wall on: cookie-less GET / -> 401"; else bad "cookie-less GET / -> $wall (expected 401)"; fi

if node -e "require('node:module').createRequire(process.argv[1])('playwright')" "$PW" 2>/dev/null; then ok "playwright resolvable from $PW"; else bad "playwright not resolvable from $PW (set DSH_PLAYWRIGHT)"; fi
if [ -d "/Applications/Google Chrome.app" ]; then ok "Google Chrome installed"; else bad "Google Chrome not found in /Applications"; fi

exit $fail
