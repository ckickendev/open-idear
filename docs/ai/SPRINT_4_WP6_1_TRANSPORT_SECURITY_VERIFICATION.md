# Sprint 4 WP6.1 — Transport-Level SSRF Security Verification

**Verification Date**: 2026-12-10  
**Runtime**: Node.js `v23.6.1`  
**Mode**: Strict READ-ONLY verification (zero modifications to source, tests, packages, `.env`, or configuration)

---

## 1. Final Verdict: **NO-GO**

**Reason**: Real-socket verification on Node.js `v23.6.1` confirmed a **P0 transport defect** in `ai/research/safeWebFetcher.ts:330-340`: the custom `pinnedLookup` callback does not implement Node.js 20+ `{ all: true }` lookup semantics (`autoSelectFamily`), causing **every real `http.request` / `https.request` socket connection to fail immediately with `ERR_INVALID_IP_ADDRESS: Invalid IP address: undefined`**. In addition, existing WP6.1 tests (`tests/sprint4Wp61ResearchAgent.test.js`) mocked `httpRequest` exclusively and therefore did **not** verify real socket-level pinning, TLS SNI/certificate checks, or `res.on("data")` stream overflow/timeout cleanup.

---

## 2. Requirement Verification Matrix

| # | Requirement | Verdict | Summary |
| :---: | :--- | :---: | :--- |
| **1** | **Actual Socket IP Pinning** | **FAIL** | `pinnedLookup` (`safeWebFetcher.ts:330-336`) ignores `options.all === true` (passed by Node.js 20+/23 `net.Socket` via `autoSelectFamily`), crashing real socket connections with `ERR_INVALID_IP_ADDRESS`. Also untested against a real socket. |
| **2** | **TLS Hostname Verification** | **NOT VERIFIED** | Source (`safeWebFetcher.ts:360-375`) correctly sets `hostname: url.hostname`, `servername: url.hostname`, `Host: url.host`, and keeps default `rejectUnauthorized: true`. However, real HTTPS socket connections fail at Requirement 1 before TLS handshake and no real TLS test exists. |
| **3** | **Proxy Behavior (`HTTP_PROXY` / `HTTPS_PROXY` / `ALL_PROXY`)** | **PASS** *(with note)* | `SafeWebFetcher` uses Node.js built-in `http`/`https` directly (NOT Axios), which does **not** honor `HTTP_PROXY`/`HTTPS_PROXY`/`ALL_PROXY`. *(Note: `TavilyWebSearchProvider` in `webSearch.provider.ts:207` uses `axios.post` without `proxy: false`, so search API calls would honor env proxies.)* |
| **4** | **Response Resource Limits & Decompression** | **PARTIAL / NOT VERIFIED** | Streaming `receivedBytes > maxBytes` destroys `req` (`safeWebFetcher.ts:381-395`) and `Accept-Encoding: identity` prevents accidental decompression bombs. However: (a) forced `Content-Encoding: gzip/br` responses are not rejected; (b) `3xx` redirect bodies are buffered up to `maxBytes` before following; (c) streaming overflow/timeout/cancel in `defaultPinnedHttpRequest` has no real-socket test coverage. |

---

## 3. Detailed Source & Runtime Evidence

### Requirement 1 — Actual Socket IP Pinning (**FAIL**)
- **Source**: `open-trash-tech-be/ai/research/safeWebFetcher.ts:330-340`
  ```ts
  const pinnedLookup = (
    _host: string,
    _opts: unknown,
    cb: (err: NodeJS.ErrnoException | null, address: string, fam: number) => void
  ) => {
    cb(null, pinnedIp, family);
  };

  const agent = isHttps
    ? new https.Agent({ keepAlive: false, lookup: pinnedLookup as any })
    : new http.Agent({ keepAlive: false, lookup: pinnedLookup as any });
  ```
- **Observed Runtime Reproduction on Node.js `v23.6.1`**:
  Executing an identical `new http.Agent({ keepAlive: false, lookup: (host, opts, cb) => cb(null, "127.0.0.1", 4) })` against a local `http.createServer` produced:
  ```text
  REAL_SOCKET_ERROR: ERR_INVALID_IP_ADDRESS Invalid IP address: undefined RECEIVED_OPTS: {"hints":1024,"all":true}
  ```
- **Root Cause**: Since Node.js 20, `net.connect` defaults to `autoSelectFamily: true`, invoking `lookup(hostname, { hints: 1024, all: true }, cb)` and expecting `cb(null, [{ address, family }])` (an array of `{ address, family }` objects). Passing `(null, string, number)` causes Node's internal `autoSelectFamily` handler to read `addresses[0].address` on a string, yielding `undefined` → `ERR_INVALID_IP_ADDRESS`.
- **Additional Signature Gap**: `pinnedLookup` also does not handle the 2-argument `(host, cb)` invocation form if `opts` is omitted.
- **Test Gap**: `open-trash-tech-be/tests/sprint4Wp61ResearchAgent.test.js` Tests 1–3 passed `httpRequest` mocks into `new SafeWebFetcher({ dnsLookup, httpRequest })`; **`defaultPinnedHttpRequest` was never executed in any test**.

### Requirement 2 — TLS Hostname Verification (**NOT VERIFIED**)
- **Source**: `open-trash-tech-be/ai/research/safeWebFetcher.ts:360-375`
  - Uses `https.request` with `hostname: url.hostname`, `servername: url.hostname`, and `headers: { Host: url.host }`.
  - Does not disable `rejectUnauthorized` or override `checkServerIdentity`, so Node's default TLS certificate + hostname verification against `url.hostname` (not `pinnedIp`) is preserved by design.
- **Gap**: Cannot be marked `PASS` until Requirement 1 is fixed and verified against a real local HTTPS server (both valid SNI/hostname match and mismatched cert rejection).

### Requirement 3 — Proxy Behavior (**PASS** for `SafeWebFetcher`)
- **Source**: `open-trash-tech-be/ai/research/safeWebFetcher.ts:327, 360`
  - `SafeWebFetcher` does **not** use Axios; it calls Node.js `http.request` / `https.request` directly with a custom `Agent`.
  - Node.js core `http`/`https` ignores `HTTP_PROXY`, `HTTPS_PROXY`, and `ALL_PROXY`, so environment proxy variables cannot silently divert `SafeWebFetcher` away from the pinned IP socket.
- **Related Note**: `open-trash-tech-be/ai/research/webSearch.provider.ts:207` calls `axios.post("https://api.tavily.com/search", ...)` without `proxy: false`. That targets the fixed search API endpoint rather than arbitrary user/search URLs, but if corporate/env proxies are used, outbound proxy egress controls apply to Tavily requests.

### Requirement 4 — Response Resource Limits (**PARTIAL / NOT VERIFIED**)
- **Source**: `open-trash-tech-be/ai/research/safeWebFetcher.ts:373, 381-403`
  - Sends `Accept-Encoding: identity` (`L373`), so compliant servers do not compress responses.
  - Accumulates `receivedBytes += buf.length` on `res.on("data")` (`L381-395`) and destroys `req` immediately when `receivedBytes > maxBytes` (`1 MB`), independent of `Content-Length`.
  - Destroys `req` and `agent` in `finish()` on timeout (`connectTimer` / `totalTimer`), overflow, or `AbortSignal`.
- **Uncovered Edge Cases**:
  1. **Forced `Content-Encoding`**: If an origin ignores `Accept-Encoding: identity` and returns `Content-Encoding: gzip` / `deflate` / `br`, `defaultPinnedHttpRequest` does not check `res.headers["content-encoding"]` and decodes raw compressed bytes as UTF-8.
  2. **Redirect body buffering**: On `3xx` status codes, `defaultPinnedHttpRequest` reads the redirect response body (up to `maxBytes`) instead of destroying/draining immediately once `res.statusCode` is `3xx`.
  3. **No real-socket streaming test**: `res.on("data")` overflow, `connectTimer`, `totalTimer`, and `AbortSignal` mid-stream destruction were not tested on a real local HTTP server.

---

## 4. Minimal Recommended Remediation (To Reach GO)

1. **Fix `pinnedLookup` in `ai/research/safeWebFetcher.ts:330-336`** to support both `(host, cb)` and `(host, opts, cb)` and both `opts.all === true` (`cb(null, [{ address: pinnedIp, family }])`) and `opts.all !== true` (`cb(null, pinnedIp, family)`), and set `autoSelectFamily: false` on the `Agent` or return the array cleanly.
2. **Reject unexpected `Content-Encoding`** (any value other than absent / `identity`) in `defaultPinnedHttpRequest` or `fetchAndExtract` (or add bounded streaming decompression if compressed origins must be supported).
3. **Short-circuit `3xx` responses** on headers in `defaultPinnedHttpRequest` (resume/destroy response body immediately without buffering) while returning `statusCode` and `headers`.
4. **Add real local socket tests** (e.g. `tests/sprint4Wp61TransportSocket.test.js`) using `http.createServer` / `https.createServer` (self-signed test cert) with an injectable test-only allowlist or loopback harness to prove:
   - Real TCP connection connects to `pinnedIp` with zero second DNS lookup.
   - Real HTTPS connection sends `servername === url.hostname` and rejects certificate hostname mismatch.
   - Real streaming response exceeding `maxBytes` aborts the socket mid-stream even when `Content-Length` is omitted or spoofed.
   - Real `connectTimeoutMs`, `totalTimeoutMs`, and mid-stream `AbortSignal` destroy the socket cleanly.
