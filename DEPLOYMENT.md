# Deploy and operate half / half.

## Production

[Public HTTPS booth](https://half-half-chi.vercel.app/) · [GitHub](https://github.com/svkhun/Polaroid) → [Vercel half-half](https://vercel.com/sivakorn/half-half). Use the repository root, Next.js preset, Node 24.x, npm ci, npm run build, default output and branch main. [vercel.json](vercel.json) selects Singapore (sin1) for the Node function near the Redis primary. Static assets use Vercel’s CDN. Vercel provides the public HTTPS alias. There is no local service dependency in production.

The [LiveKit console](https://cloud.livekit.io/) project half-half uses Build. Only WebRTC camera video, control packets and targeted image files are needed. Leave recording, egress and agent workloads off. The project’s US analytics region concerns metadata. Media connections use LiveKit Cloud routing. [Network requirements](https://docs.livekit.io/deploy/admin/firewall/) cover secure signaling, ICE and fallback connectivity. A specific relay path cannot be inferred from connecting two local browsers.

[Upstash console](https://console.upstash.com/) → Redis → half-half is a regional Free database in Singapore. Use a single write region, TLS and no eviction. One Lua transaction claims a guest reservation without changing its expiry. The service never holds prints. Missing records close the booth. Never flush a shared database.

## Environment

In Vercel project Settings → Environment Variables, add each value as a sensitive **Production** secret. Do not prefix any variable with NEXT_PUBLIC. Redeploy after changing values. Keep real files in ignored local paths with access restricted to the owner. No credentials belong in Git, workflow inputs, screenshots or support messages.

| Name | Secure source |
| --- | --- |
| LIVEKIT_URL | Project Settings → API keys, WebSocket URL beginning wss and ending .livekit.cloud |
| LIVEKIT_API_KEY | LiveKit project → Settings → API keys → Create key |
| LIVEKIT_API_SECRET | Corresponding generated secret shown once |
| ROOM_SIGNING_SECRET | 48 random bytes encoded as hex, independent of other keys |
| UPSTASH_REDIS_REST_URL | Redis database → Details → Connect → REST, HTTPS endpoint ending .upstash.io |
| UPSTASH_REDIS_REST_TOKEN | Same panel, read/write token with Read-Only unchecked |

For a new installation the following creates a new ignored file without printing the key or replacing an existing file. Add the remaining five variables privately. The hosted service reads values configured in Vercel.

```powershell
node -e "require('node:fs').writeFileSync('.env.production.local','ROOM_SIGNING_SECRET='+require('node:crypto').randomBytes(48).toString('hex')+'\n',{flag:'wx'})"
```

- The browser receives only the connection endpoint, a short-lived participant token and the seat data it needs. A host receives the guest invitation too.
- Local and CI run `scripts/local.mjs` on loopback with ephemeral credentials. HALF_LOCAL is a runner switch. Do not configure it on Vercel. Previews intentionally refuse entry. Use the local production build for end-to-end validation.
- For the owner’s dedicated cloud database only, the optional `node --env-file=.env.production.local --experimental-transform-types scripts/check-store.mjs` tests a separate six-second reservation on Node 24. It prints only a result.

## Release and recovery

1. Run the checks in [TESTING](TESTING.md). Review staged filenames, scan staged bytes for credentials and private media, and check the Git remote before pushing. Use a pull request for future changes and review the checks before merging.
2. [Actions](https://github.com/svkhun/Polaroid/actions) runs checkout and setup-node with read-only repository access, npm ci, types, lint, Vitest, build and isolated Chromium against a checksum-pinned LiveKit binary. The [hosted Ubuntu runner](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2604-Readme.md) already includes Chrome system libraries. CI installs only the [Playwright Chromium headless shell](https://playwright.dev/docs/browsers) from the locked test version. On a minimal self-hosted runner install browser system dependencies first. The workflow has no deployment step or production secrets. Vercel Git deploys main independently, so a push can deploy while checks are running.
3. Verify Vercel Deployments → Production source SHA, build logs, Ready status and aliases. Open the public alias signed out and run the two-browser smoke test. A green build alone cannot establish camera, Redis or partner access.
4. If admission returns 503 check project environment scope, API health, function logs, Upstash database status and LiveKit usage. If 409 appears, return to the original tab or start a new room. A 410 needs a new invitation. A 429 needs a one-minute pause. Never log request bodies or share invitation URLs in reports.
5. For a regression use Vercel Deployments → last verified Production release → Instant Rollback where available. Verify the alias and test a fresh room. If no usable prior deployment exists, make a corrective commit, run checks and deploy from main. Do not reset shared history. A rollback may use previous configuration.
6. Rotate by generating a replacement LiveKit key, updating both related Production secrets and redeploying. Verify a fresh pair before revoking the old key. Coordinate Upstash token reset and Production update in a maintenance window if immediate invalidation applies. Replace the signing secret during a quiet period. Previously issued invites stop working. Existing transport sessions may persist. Refresh the private local copy, check the new deployment and avoid rolling back to compromised keys.

## Cost controls and monitoring

Personal noncommercial usage only. Expected recurring cost USD 0 inside the included allowances as reviewed on 14 December 2026. No automatic upgrade, paid add-on, payment method or paid alert was requested. Usage is shared with any other workloads in the relevant account. Review built-in usage views before a public event and weekly during active use. Stop accepting new sessions before hitting a cap. Free services can pause or reject work.

| Service and dashboard | Included usage |
| --- | --- |
| [Vercel Hobby](https://vercel.com/docs/plans/hobby) → Usage | 100 GB fast data transfer, 10 GB fast origin transfer, 1M function invocations, 4 CPU-hours and 360 GB-hours memory |
| [LiveKit Build](https://docs.livekit.io/deploy/admin/quotas-and-limits/) → Usage and limits | 5,000 WebRTC participant minutes and 50 GB downstream per month |
| [Upstash Free](https://upstash.com/pricing/redis) → Redis metrics | 250 MB data, 500,000 commands and 10 GB bandwidth per month |
| [GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) → Actions | Standard public repository runners free, 10 GB cache allowance. No uploaded media artifacts |

Two connected people for 15 minutes daily over 30 days consume about 900 participant minutes. At 1.35 Mbit/s per outbound video to one partner, two streams over those 450 minutes are roughly 9.1 GB before overhead, photos or retransmissions. One new room per day without reconnects means 60 admission requests and about 120 Redis script calls plus their internal commands. This is illustrative and excludes other visitors and CI. A public room creation endpoint can attract unexpected traffic even on a personal site.
