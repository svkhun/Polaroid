# Architecture

## Trust and lifetime

Next.js App Router serves the entrance and a Node API on Vercel. The browser loads the booth and LiveKit client on demand. No route holds a WebSocket. A LiveKit server forwards video and reliable data over WebRTC. The operator must use HTTPS and WSS in production.

| Component | Responsibility |
| --- | --- |
| [Seat route](app/api/seat/route.ts) and [gate](lib/admission.ts) | Validate the request origin, shape, signing key, expiry, guest claim, rate budget and LiveKit grants. Errors do not echo request data. |
| [Ticket](lib/ticket.ts) | Hold the re-entry pass in sessionStorage. Keep the LiveKit JWT in memory. Remove incoming fragments from browser history. |
| [Protocol](lib/protocol.ts) and [session](lib/session.ts) | Validate small packets with Zod, own the camera lifecycle, run the two-party capture transaction and exchange bounded JPEGs. |
| [Booth](components/booth.tsx) | Show stable A and B video elements, missing half, readiness, guides, camera actions, invitations and recovery. |
| [Camera](lib/camera.ts), [film](lib/film.ts) and [rendering](lib/print.ts) | Capture from the local video, crop, validate incoming images and render a single canvas for both preview and export. |
| [Studio](components/studio.tsx) | Manage independent print options, interruptible development, reverse side, native sharing and files. |

### Entry

A successful creation makes a 160-bit random room ID and two HMAC-SHA256 capabilities over role, room and expiry. Only the creator receives A. The URL fragment carries B. The server receives it in a JSON POST when the page is opened. Do not paste invites into tickets, logs or analytics. Each booth link permits entry for two hours. JWTs minted by this app last at most five minutes and carry room join, camera video, subscribe and data permissions. [LiveKit token refresh](https://docs.livekit.io/frontends/reference/tokens-grants/) means this is an admission deadline, not a forced cutoff for an established participant. There is no room-admin privilege in a browser. A two-seat room uses a 120-second empty timeout and 60-second departure grace.

A capacity limit alone allows a later guest to replace B using the same identity. The first B request instead binds a random 256-bit per-tab proof. A Redis Lua script creates a pending record with a 7,200-second TTL on host admission. A subsequent script atomically changes pending to a keyed digest of room and proof using KEEPTTL. Host resumes require an existing record. Guest resumes compare the digest. A second browser presenting the link alone receives 409. This requires a shared store across Vercel instances. A failed store request fails closed. Keep Redis eviction disabled and separate environments. Losing a room record closes further admissions with 410. An unavailable store returns 503. The local runner substitutes a process-local map and rotates signing material each time.

The limit is 12 creations and 45 entry attempts per minute per hashed client IP, using [Vercel’s forwarding headers](https://vercel.com/docs/headers/request-headers). Deploy behind Vercel or implement trusted proxy mapping for other hosts. A local process has one bucket. These counters limit token requests, not all possible traffic or media usage.

No accounts or identity verification. The first link holder can claim B. A missing sessionStorage record requires a new booth. A copied browser profile, duplicated tab with cloned storage, exposed pass and proof, or a copied LiveKit JWT can act as the original seat. The app has no global logout, guest replacement or remote deletion. Leave closes this client and clears its resume record. It cannot revoke a link or erase a partner's copy. A pending guest proof is retained separately across a lost response. A rejected invitation cannot overwrite a previously confirmed reservation.

## Shared state

Both clients use the same orientation. A is always left. Mirroring belongs to the source and is sent to both displays before capture. A is the sole writer of shared state. B sends numbered intents and periodic health reports. A distributes versioned snapshots after changes and approximately every 1.1 seconds. Only packets from the other seat on the expected topic are processed. Controls are limited to 2400 bytes. A new peer connection resets the old packet sequence and clock history. Lost state can be refreshed by a subsequent snapshot. Readiness resets on layout changes, camera loss, disconnection, hidden pages or cancellation. Strip, film and optional pose are shared while posing. Editing and saving never mutate another user's print.

| Phase | Entry and exit |
| --- | --- |
| Connecting / waiting | Obtain seat, connect to LiveKit, request video only after a tap. Wait for usable frames on both sides. Permission waits time out after 22 seconds. |
| Ready | Both people may toggle readiness. Either can request the shutter. An active shot blocks further starts. |
| Prepare | A selects a UUID, shot number and future A-clock time 3.5 seconds ahead. B checks health and the clock sample, then acknowledges the proposal. |
| Count | A commits the countdown. B acknowledges and converts the target to its clock. A checks that acknowledgement before the exposure. Each uses a monotonic browser clock and repeatedly computes remaining time. |
| Send | Draw only the current local camera frame, encode once, exchange targeted JPEG files. The joiner reports completion when both its local receipt and its remote image are available. |
| Next / done | A requires its local pair and peer completion. For strips a fresh transaction is scheduled for each additional exposure. Each participant keeps the identical A then B source pairs. On the last exposure, cameras stop and each opens their own editor. |
| Retake / leave | Retake clears only the local roll and requests the previous camera and mirror state. Both must opt in to the next capture. Leave stops tracks, timers and audio, removes listeners, disconnects and drops the tab pass. |

For clock estimation B samples round-trip time and subtracts the midpoint of its send and receive times from A’s reply timestamp. It uses the lowest-latency recent sample of up to eight, rejecting RTT ≥ 850 ms and samples older than 12 seconds. Late prepare/count requests, an absent peer heartbeat, or a local timer more than 220 ms late cause a retry path. This estimates timing. Network asymmetry, camera exposure and frame buffering, operating-system scheduling and tab suspension can all shift the result. No claim of simultaneous sensor exposures. A network partition at the shutter boundary can leave one browser with a local exposure. The pair must complete the transaction to open the editor.

On signal interruption the SDK attempts automatic recovery. A reconnect button can request a fresh JWT for the same seat. A refresh also reuses the tab pass. In-flight exposures are discarded on interruption. Refresh and browser termination lose unsaved images. The booth has no durable shot history.

## Image transport and rendering

[LiveKit byte streams](https://docs.livekit.io/transport/data/byte-streams/) carry a File named for the capture UUID on a dedicated topic with a specific recipient. The receiver checks identity, ID, MIME, declared and actual length, JPEG header dimensions and bitmap decode. Each half is at most 1,800,000 bytes and 1080 × 2160. Photos stay out of JSON, analytics, Redis and the web API. A missing receipt schedules another attempt after seven seconds with at most three sends. The transaction has a 26-second watchdog. The percentage is outbound SDK progress. The two-way receipt controls completion.

A center crop matches the 1:2 CSS window on each camera. Native drawImage and toBlob use the local unfiltered source. The mirror is baked once into the transmitted JPEG. Print rendering picks the smaller available source height, capped at 2048 for a single and 800 per strip tile. The original frame at a source height of 1200 is 1308 × 1535. A full four-shot Seoul strip is 872 × 3562. Resolution can be lower for small cameras. Border and caption space are added outside the square. The same visible canvas is encoded as PNG or quality .95 JPEG. JPEG compression and cross-browser rasterization may change pixels. Guides and interface elements are siblings of videos and never enter the draws.

Photos are decoded as needed. Bitmaps close after drawing, superseded render jobs abort, temporary canvases shrink, and download URLs expire. Required webfonts load before caption rendering. Text wraps by grapheme and truncates with an ellipsis to fit. Unsupported glyphs depend on OS fonts. Canvas filters have a pixel fallback where unavailable. Those fallback colors can vary from the CSS live look. The studio canvas is the export reference.

The default date-only stamp uses UTC to keep the two originals consistent. Enabling local time uses the device's calendar. Our Days compares date-only values to the capture date on the editing device, counts the first day as 1 and avoids daylight-saving offsets through UTC day arithmetic. City clocks use the user's manually selected IANA zones at the shared capture timestamp. Nothing requests location. A reverse note is rendered and saved as a separate file.

## Boundaries

Transport uses WebRTC through LiveKit. No application-level end-to-end encryption, recording, server photo archive or microphone. Participants and the media provider are within the trust boundary. Either participant can retain images. Service providers can retain operational metadata under their own policies. The authority model coordinates cooperative people and cannot attest camera content or prevent a modified browser from recording its screen. Review service logging, retention, region, abuse controls and costs before inviting real users.

## Deployment and cleanup

The public Next.js page is static. The Node function in Singapore reads only server environment variables. A Vercel preview has no service credentials and refuses admission. Explicit loopback development uses a fresh map. A hosted function never substitutes that map. Each admission uses one rate-limit script and at most one reservation script. Heartbeats and JPEG traffic go through LiveKit, with no Redis polling. Session identifiers never appear in the printed metadata. The browser removes the invite fragment before connecting and uses no-referrer. Copying the invitation deliberately gives its holder the unclaimed seat.

The live tab cancels a pending shutter when hidden and schedules camera shutdown after 30 seconds. A 15-minute local input timeout disconnects an inactive booth outside a shot. Background scheduling may be delayed by the OS. Timers, device handlers and tracks are released on exit or pagehide. A disconnected editor can still export its local print. Share encoding waits for 500 ms without an edit and the download path can reuse that PNG. Temporary object URLs are revoked after 15 seconds.
