#!/usr/bin/env bash
# Add http://localhost:9000/#/auth/callback to the OAuth2 public client's redirect URIs.
# The deployment start.sh only configures redirect URIs for port 1080 (production),
# but E2E tests serve the SPA at port 9000.
#
# Sylvia-IoT core 0.5 requires PKCE (S256) for every authorization code request.

set -e

BASE_URL="http://localhost:1080"
REDIRECT_URI="http://localhost:1080/auth/oauth2/redirect"
REDIRECT_URI_ENC="http%3A%2F%2Flocalhost%3A1080%2Fauth%2Foauth2%2Fredirect"

# PKCE: 32 random bytes as base64url (43 characters) and its S256 challenge.
CODE_VERIFIER=$(openssl rand 32 | base64 | tr '+/' '-_' | tr -d '=\n')
CODE_CHALLENGE=$(printf '%s' "${CODE_VERIFIER}" | openssl dgst -sha256 -binary | base64 | tr '+/' '-_' | tr -d '=\n')
PKCE_PARAMS="code_challenge=${CODE_CHALLENGE}&code_challenge_method=S256"

# The login state is the URL-encoded authorization request.
LOGIN_STATE="response_type=code&client_id=public&redirect_uri=${REDIRECT_URI_ENC}&${PKCE_PARAMS}"

SESSION_ID=$(curl -sf -D - -o /dev/null -X POST "${BASE_URL}/auth/oauth2/login" \
    --data-urlencode "state=${LOGIN_STATE}" -d "account=admin&password=admin" \
    | grep -oP 'session_id=\K[^&;\s]+' | tr -d '\r')
if [ -z "${SESSION_ID}" ]; then
    echo "Failed to log in: no session ID" >&2
    exit 1
fi

AUTH_CODE=$(curl -sf -D - -o /dev/null -X POST "${BASE_URL}/auth/oauth2/authorize" \
    -d "allow=yes&session_id=${SESSION_ID}&client_id=public&response_type=code&redirect_uri=${REDIRECT_URI_ENC}&${PKCE_PARAMS}" \
    | grep -oP '[?&]code=\K[^&\s]+' | tr -d '\r')
if [ -z "${AUTH_CODE}" ]; then
    echo "Failed to authorize: no authorization code" >&2
    exit 1
fi

TOKEN=$(curl -sf -X POST "${BASE_URL}/auth/oauth2/token" \
    -d "grant_type=authorization_code&code=${AUTH_CODE}&redirect_uri=${REDIRECT_URI}&client_id=public&code_verifier=${CODE_VERIFIER}" \
    | grep -o '"access_token":"[^"]*"' | cut -d'"' -f4)
if [ -z "${TOKEN}" ]; then
    echo "Failed to get an access token" >&2
    exit 1
fi

curl -sf -X PATCH "${BASE_URL}/coremgr/api/v1/client/public" \
    -H "Authorization: Bearer ${TOKEN}" \
    -H "Content-Type: application/json" \
    -d '{"data":{"redirectUris":["http://localhost:1080/auth/oauth2/redirect","http://localhost:1080/#/auth/callback","http://localhost:9000/#/auth/callback"]}}'

echo "OAuth2 public client patched: added http://localhost:9000/#/auth/callback"
