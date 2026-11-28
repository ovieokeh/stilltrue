# StillTrue security hardening plan

Keep each account’s map private across browser sessions, assistant connections, AI requests, and backups. Start with the paths that expose the most data. Then add a small authorization module at the points where the server reads, changes, or sends sensitive data.

Revisit an external policy engine if several services or organization-specific rules need shared enforcement.

This plan tracks the 28 November 2026 audit of `c26e99e33f9b`. At that revision, 80 tests and type checking passed. Both npm advisory scans returned zero findings. Production settings, stored copies, access logs, and provider account settings still need verification.

## Work order

| Slice | Can start after | Status |
| --- | --- | --- |
| 1. Contain exposure | Now | Verified locally. Production inventory open. |
| 2. Isolate browser workspaces | Slice 1 | Verified locally |
| 3. Protect account operations | Slice 1 | Planned |
| 4. Limit assistant access | Policy and account checks from slice 3 | Planned |
| 5. Make backup and recovery safe | Slice 1 | Planned |
| 6. Control AI disclosures | Slice 1. Coordinate with slice 2 on browser storage | Planned |
| 7. Harden the edge and public routes | Slice 1 | Planned |
| 8. Verify and roll out | Slices 1 through 7 | Planned |

Update each row as work progresses. Link the change and the evidence before marking a slice verified. Use synthetic accounts and maps for regression tests.

## 1. Contain exposure

- Close the browser route that downloads the full SQLite database. Keep the existing scheduled backups available during the change.
- Cache only approved public pages and static assets. Exclude authenticated pages, APIs, OAuth, and unsubscribe URLs. Purge the old navigation cache when the replacement service worker activates. Set `private, no-store` on sensitive responses.
- Exclude runtime data, database files, keys, and exports from Docker build inputs and Next.js standalone output. Inventory migrated plaintext, old snapshots, and any builders that received a populated checkout. Record which copies are confirmed and who can access them.
- Disable implicit use of the server’s AI credentials in production. Leave public server-funded AI disabled until slice 6 adds authorization and limits.

**Done when** an upgrade from the old service worker removes its navigation cache, sensitive responses stay out of browser storage managed by the worker, and the signed-in owner cannot download the database through the web app. Verify that build inputs exclude dummy data and that production-configured AI requests cannot fall back to server credentials. [Service worker](public/sw.js) · [Backup route](src/app/api/backup/route.ts) · [Docker ignore rules](.dockerignore) · [AI credentials](src/lib/refine/server/anthropic.ts)

**Local verification.** The 83 tests and production build passed. A loopback production server returned `410 Gone` for the signed-in owner and `private, no-store` on sensitive paths. Chrome confirmed that the worker purges the old cache, excludes private paths, and opens the public map shell offline. A synthetic Docker build excluded all private fixtures. The rebuilt Next.js standalone output excluded the runtime data directories. [Worker regression tests](src/lib/server/service-worker.test.ts) · [AI credential regression test](src/lib/refine/server/anthropic.test.ts) · [Build tracing exclusions](next.config.ts)

**Copy inventory.** The local data directory had one nightly snapshot with file mode `0644` and a development key with mode `0600`. There were no legacy map or history files at the standard paths. The snapshot’s effective access depends on its parent directory permissions. Production copies, production access controls, and historical builder caches still need verification.

## 2. Isolate browser workspaces

- Bind sync requests and account mutations to the expected account. Use the authenticated account for authorization and reject a request if its expected account differs.
- Cancel work when the session changes. Ignore late responses from the previous session. Preserve the confirmation before a local map moves to another account.
- Store maps, reviews, and settings by workspace. Give signed-out local work its own workspace. Keep prior review text out of a different workspace’s AI request.
- Add a clear local-data action for shared devices. Explain what signing out and deleting an account do to the browser’s copy. Preserve existing local maps during the storage migration.

**Done when** a two-account, two-tab test covers sign-out and sign-in during a pending sync or account action. The current account receives only its own data. A previous workspace’s resolved suggestions stay out of new AI requests. Existing local work remains available after migration. [Sync hook](src/lib/sync/useSync.ts) · [Browser map storage](src/lib/map/storage.ts) · [Review storage](src/lib/refine/useRefine.ts)

**Local verification.** On the production build, two Chrome tabs switched accounts while one tab held a sync response. The old request was cancelled and its response stayed out of the new workspace. Refine sent the current account’s saved review and key. The test also covered legacy map migration, confirmed copying of a signed-out draft, and clearing browser data while preserving the server copy. Each saved map now carries its own sync checkpoint, so two tabs opening a workspace together cannot pair a blank map with the other tab’s established server version. [Account boundary tests](src/lib/sync/server/account-boundary.test.ts) · [Browser workspace tests](src/lib/workspace/storage.test.ts)

## 3. Protect account operations

- Add a shared server authorization module. Make each sensitive operation declare the actor, account, action, and destination where applicable. Require an explicit grant at the data boundary. Cover browser sessions, assistant grants, and operator jobs.
- Require recent, user-verified passkey authentication for operator access, account deletion, credential changes, and assistant write grants. Define account recovery before treating a passkey-enrolled account as protected from mailbox-only sign-in. Set session lifetimes and expose session and passkey revocation.
- Replace unkeyed hashing of short email codes with keyed verification. Clear used or expired challenges promptly and remove account-linked verification records when deleting an account.

**Done when** API tests cover anonymous requests, the wrong account, a missing grant, and a stale session. A normal session alone cannot perform a protected action. Recovery and revocation have documented tests. [Session configuration](src/lib/auth/server.ts) · [Session guard](src/lib/sync/server/http.ts) · [Account deletion](src/app/api/account/route.ts) · [NIST authentication guidance](https://pages.nist.gov/800-63-4/sp800-63b.html)

## 4. Limit assistant access

- Default new grants to current-map read access. Grant history access and ordinary writes separately. Require confirmation inside StillTrue for restore and destructive changes. Apply the policy both when listing tools and when calling them.
- Bind each access token to the consent grant that issued it. Reject tokens from earlier grants after disconnect, reconnect, or a permission change. Check that the registered client is enabled. Decide how to migrate existing grants before enabling the new enforcement.
- Show the actual callback destination and requested access on the consent screen. Label self-registered clients as unverified. Review open registration and identity scopes, including whether the assistant needs `email` or `profile`.
- Keep tool permissions independent of map text, coaching notes, and model output. Record the client, grant, operation, and outcome for sensitive assistant activity without recording map content.

**Done when** signed-token tests prove that read-only cannot write, missing history permission blocks history access, and a revoked token stays revoked after reconnect. A consent test checks the displayed destination for a client with multiple registered callbacks. [MCP route](src/app/api/mcp/route.ts) · [Connection store](src/lib/server/connections.ts) · [Consent page](src/app/connect/allow/page.tsx) · [MCP authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)

## 5. Make backup and recovery safe

- Move backup generation and retrieval to a dedicated operator job. Encrypt complete backup artifacts, including identity metadata. Keep transient sessions, verification challenges, and tokens out of portable backups. Separate backup access from ordinary account access.
- Keep account deletions and credential revocations outside restorable snapshots. Require and verify the current records during recovery. Replay them and clear pending authentication and authorization state before serving traffic.
- Make plaintext migration and file cleanup resumable. Verify that old content is gone from the live database and SQLite write-ahead log after cleanup. Handle legacy archives and pre-encryption snapshots under the approved retention policy.
- Bind encrypted snapshots to their specific records. Document how to rotate the master key, replace compromised data keys, and recover older approved backups. Set retention for history, backups, exports, and deletion records. Keep a tested recovery copy with separately managed keys.

**Done when** an isolated restore drill preserves surviving data, replays deletion and passkey revocation, clears transient credentials, and rejects an incomplete recovery. A simulated interrupted migration resumes cleanup. Record where each approved backup lives, who can access it, and when it expires. [Recovery code](src/lib/server/account-deletions.ts) · [Encryption and migration](src/lib/server/encryption.ts) · [Backup job](src/lib/server/backup.ts) · [SQLite cleanup behavior](https://www.sqlite.org/pragma.html#pragma_wal_checkpoint)

## 6. Control AI disclosures

- Require an explicit user action and an approved provider destination. Show the data categories being sent. Send only the context needed for the task, including in the request from the browser to StillTrue.
- Make browser API-key persistence opt-in. Keep keys, map content, prompts, and provider responses out of operational logs. Return sanitized errors to clients.
- Choose which AI modes to support in production. Put authentication and quotas on server-funded AI. If anonymous bring-your-own-key use remains available, require a supplied key and apply request, concurrency, and output limits. Verify the provider’s actual retention arrangement and document what happens to copies after disconnect or deletion.

**Done when** a stub provider captures exactly the allowed context for each feature, including after switching accounts. Production settings fail closed when credentials or destination policy are missing. Tests use dummy keys and make no provider calls. [Review request](src/app/api/refine/route.ts) · [Test assistance](src/app/api/assist/route.ts) · [AI settings](src/lib/refine/settings.ts) · [Anthropic retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data)

## 7. Harden the edge and public routes

- Enforce exact origin and expected content type on browser mutations. Set CSP, anti-framing, and referrer rules. Preserve the offline public shell. Build outbound links from the configured site origin.
- Verify HTTPS and secure cookies through the production proxy. Confirm that the proxy overwrites forwarding headers, preserves trustworthy client IPs, and keeps the origin private. Verify no shared cache stores sensitive responses.
- Cap input sizes, MCP batches, concurrent work, and per-account storage. Paginate history and avoid decrypting the full history to restore one version. Limit OTP issuance per recipient and network. Apply limits to feedback, client registration, and outbound metadata fetches.
- Require TLS to the SMTP relay. Give unsubscribe tokens a dedicated production secret and redact them from logs. Give the reminder job access to due-item metadata only. Keep email content generic and coordinate sends across overlapping processes.

**Done when** deployment-equivalent checks cover headers, trusted forwarding, origin checks, request limits, and TLS to the mail relay. A normal offline launch still works. [Next configuration](next.config.ts) · [MCP transport](src/lib/mcp/server/serve.ts) · [SMTP transport](src/lib/server/mail.ts) · [Next.js CSP guidance](https://nextjs.org/docs/app/guides/content-security-policy)

## 8. Verify and roll out

- Use OWASP ASVS 5.0 Level 2 as the baseline. Add stronger checks for backup access, credential changes, and assistant grants. Keep the authorization and two-account browser regression tests in the release pipeline. Scan the actual container and track dependency updates.
- Record security events for device and credential changes, grant and revocation activity, backup access, restore, and deletion. Limit log access and retention. Alert on failed backups, incomplete cleanup, and missing keys. Check app, proxy, and provider logs for accidental sensitive fields using synthetic requests.
- Verify the deployed revision, proxy and origin settings, backup access, provider configuration, and restore evidence. Update the privacy page and user-facing consent to match the verified behavior. Publish a vulnerability-reporting contact in `SECURITY.md`.

**Done when** the high-priority findings have verified fixes, the restore drill passes, and production-only checks have recorded evidence and an owner. Use this as the gate for widening hosted sync and assistant access. [OWASP ASVS](https://asvs.owasp.org/) · [Privacy page](src/app/privacy/page.tsx)

## Product decisions to record

- Which existing assistant grants should expire or require new consent when permissions change?
- What recovery options should passkey-enrolled accounts have, and how long should sessions last?
- How long should history and off-host backups live? How much data loss and recovery time can the service tolerate?
- Which AI providers, credential modes, and retention arrangements should be available in production?
- Does the service need to protect content from the server operator? If so, evaluate client-held keys and decide which server-side assistant and reminder features can remain.
