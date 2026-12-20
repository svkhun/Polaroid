# half / half.

Two places. One moment. A private, camera-only booth for two browsers. Take one square shot or a four-cut strip, then make a separate print on each device.

**[Open the live booth](https://half-half-chi.vercel.app/)**

[Source on GitHub](https://github.com/svkhun/Polaroid) · [Deployment and operations](DEPLOYMENT.md) · [Tests and Thai device checklist](TESTING.md)

![A sample print with two hands forming a heart](docs/examples/entrance-hands.webp)

![Two simulated cameras meeting in the square viewfinder](docs/examples/booth-hands.webp)

Built with Next.js App Router, React and TypeScript. LiveKit carries WebRTC video and reliable data, regional Upstash Redis holds temporary reservations, and Canvas renders each print in the browser. All examples use a [generated photograph](docs/photography.md) and synthetic inputs.

## Run locally on Windows

Node 24 and npm were used here. The included local runner expects the official LiveKit server at `.local/livekit/livekit-server.exe`, or an absolute path in `LIVEKIT_BIN`. For a Windows x64 checkout, get [LiveKit server v1.14.0](https://github.com/livekit/livekit/releases/tag/v1.14.0), verify the Windows amd64 ZIP with `Get-FileHash -Algorithm SHA256` against the release checksums, and expand the archive to that folder.

```powershell
npm ci
npm run build
npm run local -- --production
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). Use a second browser or a private window **on the same computer** to open the invitation. Two concurrent cameras require hardware or drivers which permit it. Run `npm run local` instead for development. Stop with Ctrl+C. The local runner binds the web and LiveKit signaling servers to loopback, allows automatic WebRTC media candidate selection, generates temporary credentials and enables an in-process reservation store. It uses TCP ports 3000, 7880 and 7881 and UDP 7882. Restarting it invalidates local passes. A local invitation cannot reach another phone.

## Use the booth

1. Select **Enter the booth**, then **Invite**. Send the full private link, including its fragment, to one person. They can open it directly or paste it using the join action.
2. On each device turn on the camera. Align the halves. Settings lets you choose a camera, mirror, film or strip. Pose guides and roulette are shared. Sound starts off.
3. Each person selects **I’m ready**. Either can press the shutter or cancel. Keep both pages visible. Four-cut mode runs four distinct synchronized countdowns.
4. Each browser receives the same pair of source JPEGs. In Print studio, pick a frame, film, caption and optional details. Flip the print to save a separate note. Download each side you want before leaving, refreshing or retaking. Both people must return to the booth to take another picture.

## Production setup

This deployment needs a Vercel project, a [LiveKit Cloud project](https://cloud.livekit.io/) and a single [regional Upstash Redis database](https://console.upstash.com/). Redis holds short-lived seat reservations and rate counters. No photograph ever goes to Redis or to the Next.js application server. Review [the admission and privacy model](ARCHITECTURE.md) before sharing a link.

1. Create or select a LiveKit project. Under project settings copy its WebSocket endpoint and generate a server API key and secret. The account must allow room management. Keep recording and automatic egress disabled. The app creates rooms through the [server SDK](https://docs.livekit.io/reference/server-sdk-js/interfaces/CreateOptions.html).
2. Select a single regional Upstash Redis database close to the Vercel function region. Use its HTTPS REST URL and read/write REST token. Disable eviction to protect active claims. Use a dedicated database for each environment. The application uses [REST commands](https://upstash.com/docs/redis/features/restapi) and [atomic Lua scripts](https://upstash.com/docs/redis/sdks/ts/commands/scripts/eval).
3. Set the six server-only values listed in [.env.example](.env.example) in **Production**. LiveKit provides `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`. Upstash supplies `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. Use independent random bytes for `ROOM_SIGNING_SECRET`. See [operations](DEPLOYMENT.md) for secure creation, Git, regions, free allowances and rollback.
4. Deploy `main` from the project root through Vercel’s native GitHub integration. Use Node 24, Next.js, npm ci and npm run build. Production admission requires HTTPS and cloud credentials. Pull request previews display the entrance with the booth closed.

## Development and verification

```powershell
npm run typecheck
npm run lint
npm test
npm run build
npx playwright install chromium firefox webkit
npm run local -- --production
# In another terminal
npm run e2e
```

Use `npm run local` for local development with its own LiveKit process. `npm run dev` and `npm start` run Next alone. Tests use simulated cameras, with no microphone or video recording. Playwright outputs are ignored. See [test coverage](TESTING.md) for details.

## Privacy and troubleshooting

- Treat invitations as private. The first guest claims the right half for their tab. Reopen the same tab if disconnected. A new browser needs a new room after the previous guest claimed the link. Store access and a secure browser context are required.
- Open the link in Safari or Chrome outside a messaging app. Allow camera access, close competing camera apps and tap Retry camera. Both feeds must play and both people must be ready. If the booth is unavailable, check service status and quotas before retrying.
- The camera starts on request. The app never requests microphone access. Both cameras stop in the studio. Save each side before a reload, retake or exit. Local images are lost when the tab closes. A participant can save their copy. LiveKit forwards media and data. There is no application-level end-to-end encryption.
- Capture clocks and video frames can differ. Mobile devices on two independent networks still require [physical acceptance](TESTING.md). Desktop tests with simulated cameras cannot establish hardware behavior.

## Project guide

- [Architecture, transport, limits and privacy](ARCHITECTURE.md)
- [Creative research and screen review](DESIGN.md)
- [Test instructions and remaining verification](TESTING.md)
- [Original image and prompt](docs/photography.md)
