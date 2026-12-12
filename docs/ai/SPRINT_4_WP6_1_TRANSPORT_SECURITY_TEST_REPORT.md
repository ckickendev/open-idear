# OpenIdear AI — Sprint 4 WP6.1 Transport Security Test Report

**Execution Date**: 2026-12-10  
**Node.js Version**: `v23.6.1`  
**Mode**: Real local `http.createServer` / `https.createServer` sockets (zero live external websites, zero live Gemini calls, zero MongoDB writes)

---

## 1. Aggregate Results

| Layer | Suites | Passed | Assertions | Failures | Notes |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **WP6.1 Real Socket Transport Suite** | 1 | **1** | **6** | 0 | `tests/sprint4Wp61TransportSocket.test.js` (Node `v23.6.1`) |
| **Backend (`open-trash-tech-be`) Total** | 24 | **24** | **208** | 0 | All Sprint 1–4 backend suites green |
| **Frontend (`open-trash-tech`) Total** | 8 | **8** | **70** | 0 | All Sprint 2–3 frontend suites green |
| **Backend TypeScript (`ai/research/*`)** | 1 | **1** | 0 errors | 0 | Clean under `tsc --noEmit --skipLibCheck` |
| **Frontend TypeScript (`tsc`)** | 1 | **1** | 0 errors | 0 | `npx tsc --noEmit --skipLibCheck` exited `0` |
| **Combined Automated Tests** | **32** | **32** | **278** | **0** | All gates green |

---

## 2. Real Socket Transport Evidence (`tests/sprint4Wp61TransportSocket.test.js` — 6/6 PASSED)

Command:
```bash
cd /Users/mac/Documents/workspace/workspace_coding/open-trash-tech-be
node -r ts-node/register tests/sprint4Wp61TransportSocket.test.js
```

1. **`createPinnedLookup` Signatures**: Verified `(host, cb)`, `(host, { all: true, hints: 1024 }, cb)` returning `[{ address, family }]`, and fail-closed `ERR_INVALID_IP_ADDRESS` on invalid pinned IP.
2. **Real HTTP Pinned Socket**: Connected `http://safe-origin.example:<port>/article` (unresolvable fake hostname — proving zero secondary DNS resolution) pinned to `127.0.0.1` via real `http.Agent`; server received `Host: safe-origin.example:<port>` and `Accept-Encoding: identity`; invalid pinned IP failed closed (`PROHIBITED_IP`).
3. **Real HTTPS TLS SNI & Hostname Verification**:
   - Ephemeral self-signed SAN cert (`DNS:safe-origin.example`) generated via `openssl` in temp dir and cleaned up immediately.
   - Server observed `req.socket.servername === "safe-origin.example"` (SNI preserved).
   - Explicitly trusted test CA succeeded (`200`).
   - Omitting test CA failed (`NETWORK_ERROR` — proving `rejectUnauthorized: true` is active).
   - Hostname mismatch (`https://wrong-host.example:<port>/secure` against `safe-origin.example` cert) failed (`NETWORK_ERROR` — proving hostname verification checks the original hostname, not `pinnedIp`).
4. **Real Streaming Overflow**: Chunked 256 KB stream (no `Content-Length`) against `maxBytes: 8192` terminated mid-stream with `RESPONSE_TOO_LARGE` and server observed `req.socket.on("close")`.
5. **Real `Content-Encoding` & `3xx` Hardening**: Server returning `Content-Encoding: gzip` rejected with `UNSUPPORTED_CONTENT_ENCODING`; server returning `302` with 64 KB body short-circuited on headers (`statusCode: 302`, `body.length === 0`, `location` preserved).
6. **Real Timeout & Mid-Stream `AbortSignal`**: Stalled server triggered `TIMEOUT` (`totalTimeoutMs: 120`) and mid-stream `CANCELLED` (`AbortController.abort()`), with server observing `closedCount >= 2` socket closures.

---

## 3. Full Sprint 1–4 Regression Results

- **Backend (24/24 suites, 208/208 assertions, 0 failed)**: `sprint4Wp61TransportSocket`, `sprint4Wp61ResearchAgent`, `sprint3Wp51dCheckpointsRecovery`, `sprint3Wp51cPublishingPipeline`, `sprint3Wp51bAgentUnification`, `sprint3Wp51aCanonicalContracts`, `sprint3Phase0WriterConcurrency`, `sprint2P1ContentStudioOutlineContract`, `sprint2P0SecurityRemediation`, `wp41aSecurityHotfix`, `wp41bContentInventory`, `wp42PromptGovernance`, `wp43StudioEditorHandoff`, `wp1AiSecurityHardening`, `wp2RuntimeCrashFixes`, `wp3RetryPolicy`, `wp3RateLimit`, `wp3ConcurrencyLimiter`, `wp3SecondaryPathHardening`, `adminAuthorization`, `productionReadiness`, `collections`, `articleVersioning` (offline), `bilingualPost` (offline).
- **Frontend (8/8 suites, 70/70 assertions, 0 failed)** + `npx tsc --noEmit --skipLibCheck` exited `0`.
- **Skipped**: Live MongoDB write blocks in `articleVersioning.test.ts` and `bilingualPost.test.ts` via empty Mongo env vars.
