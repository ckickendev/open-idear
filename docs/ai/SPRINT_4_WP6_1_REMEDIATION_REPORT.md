# OpenIdear AI — Sprint 4 WP6.1 Transport-Level SSRF Remediation Report

**Date**: 2026-12-10  
**Runtime**: Node.js `v23.6.1`  
**Final Gate**: **GO**  
**WP6.2 Status**: **NOT STARTED**

---

## 1. Root Cause & Remediation Summary

### P0 — `pinnedLookup` Node.js 20+/23 Compatibility (`ai/research/safeWebFetcher.ts`)
- **Root Cause**: `defaultPinnedHttpRequest` previously passed `(_host, _opts, cb) => cb(null, pinnedIp, family)`. On Node.js 20+ / `v23.6.1`, `net.connect` defaults to `autoSelectFamily: true` and calls `lookup(hostname, { hints: 1024, all: true }, cb)`, expecting `cb(null, [{ address, family }])`. Passing a string caused every real `http.request`/`https.request` socket to fail with `ERR_INVALID_IP_ADDRESS: Invalid IP address: undefined`.
- **Fix**: Implemented and exported `createPinnedLookup(pinnedIp, family)`:
  - Validates `pinnedIp` against `net.isIPv4` / `net.isIPv6` matching `family` (fails closed with `ERR_INVALID_IP_ADDRESS` if invalid).
  - Supports `(hostname, cb)`, `(hostname, options, cb)`, and `options.all === true` (`cb(null, [{ address: pinnedIp, family }])`).
  - Never invokes DNS again and never returns any address other than the pre-validated `pinnedIp`; preserves default `autoSelectFamily` behavior.
  - Explicitly enforces `rejectUnauthorized: true` and `servername: url.hostname` on HTTPS requests; supports optional `ca` bundle strictly for explicit trust without ever weakening certificate verification.

### P1 — Response Encoding & 3xx Redirect Hardening (`ai/research/safeWebFetcher.ts`)
- **Content-Encoding Enforcement**: Added `UNSUPPORTED_CONTENT_ENCODING` error code. Since `SafeWebFetcher` sends `Accept-Encoding: identity`, `defaultPinnedHttpRequest` now rejects any response carrying a `Content-Encoding` other than absent or `identity` (e.g., forced `gzip`, `br`, `deflate`), destroying `res` and `req` immediately.
- **3xx Redirect Short-Circuit**: On `3xx` responses, `defaultPinnedHttpRequest` immediately drains/destroys the response without buffering the redirect body (`body: Buffer.alloc(0)`), returning `statusCode` and `headers` to the manual 3-hop redirect validator.
- **Stream Destruction**: Overflow (`receivedBytes > maxBytes`), `connectTimer`, `totalTimer`, and `AbortSignal` all explicitly destroy both `activeRes` and `req` as well as the ephemeral `Agent`.

---

## 2. Exact Files Changed

### Backend (`open-trash-tech-be`)
- `ai/research/safeWebFetcher.ts` *(modified)*: Added `createPinnedLookup`, exported `defaultPinnedHttpRequest`, enforced `Content-Encoding: identity`-only, short-circuited `3xx` redirect bodies, hardened `activeRes.destroy()` cleanup, and enforced explicit `rejectUnauthorized: true`.
- `ai/research/index.ts` *(modified)*: Exported `createPinnedLookup` and `defaultPinnedHttpRequest`.
- `tests/sprint4Wp61TransportSocket.test.js` *(created)*: 6 real-socket HTTP, HTTPS/TLS, and stream lifecycle tests.

---

## 3. Remaining Limitations

- Origin servers that ignore `Accept-Encoding: identity` and force `Content-Encoding: gzip/br` are rejected safely (`UNSUPPORTED_CONTENT_ENCODING`) rather than decompressed; bounded streaming decompression can be added later if needed.
- `TavilyWebSearchProvider` (`ai/research/webSearch.provider.ts`) uses `axios.post` to the fixed `api.tavily.com` endpoint (not arbitrary URLs); if deployed behind an outbound HTTP proxy, proxy egress controls apply to Tavily API calls.
