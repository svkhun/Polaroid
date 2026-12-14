# Verification and release checks

## Release checks on 14 December 2026

| Environment | Verified result |
| --- | --- |
| Windows, Node 24.11.1 | Reproducible npm ci, TypeScript, ESLint, production Next.js build and 15 Vitest tests passed (11 unit checks and 4 API handler tests with isolated dependencies). npm audit reported zero published advisories at check time. ESLint 9 emitted a maintenance warning. |
| Local LiveKit 1.14.0 | 8 Playwright tests passed. Chromium pair, Chromium + Firefox pair and unsupported Windows WebKit path. Simulated camera inputs, real WebRTC and reliable data. |
| Installed browsers | Edge passed paired capture and responsive cases. Chrome passed paired capture, interruption and retry cases during refinement. These were targeted runs with isolated profiles. |
| Cloud services | LiveKit room listing and Redis PING passed. Two separate Redis clients raced on a six-second record. Only one proof won, the same proof resumed and neither a resume nor a new claim extended the expiry. |
| Browser coverage | 320, 375, 390, 430, 768, 1024, 1440 and 1920 px plus 844 × 390. Physical Safari, Android Chrome and native OS sharing remain open. |

The final local Chromium run measured 1, 0, 0, 1 and 0 ms absolute differences between the two instrumented drawImage calls using Date.now on one computer. These are browser callback observations with millisecond granularity. Sensor timing, asymmetric latency, suspended tabs and frame buffering may be very different.

## Production acceptance

[Production](https://half-half-chi.vercel.app/) was exercised on 14 December 2026 from Windows against [release 0230a89](https://github.com/svkhun/Polaroid/commit/0230a893bedf54a2f7b41ee382259820fe749fdb). [GitHub Actions](https://github.com/svkhun/Polaroid/actions/runs/49312863577) passed. Vercel reported Ready, sin1, branch main and the matching source SHA. The [next deployment](https://github.com/svkhun/Polaroid/commit/a7308eec4aeb54cf332d342af0b237cef7b4ee9b) passed the same eight public browser checks again. Its measured offsets were 4, 13, 0, 2 and 0 ms. Subsequent CI and documentation changes do not modify the running application.

- A clean unauthenticated Chromium profile received HTTPS 200. The admission API returned HTTP 200 with private no-store caching. Its response matched the expected LiveKit endpoint and omitted provider and signing credentials. The JWT permitted camera publication, subscription and data with a maximum five-minute admission TTL and no room administration. A separate single-participant smoke check confirmed a room limit of two, one published camera and zero remaining participants after Leave.
- The full eight-case browser suite passed on that public URL in about 2.3 minutes through managed Redis and LiveKit Cloud. Both the Chromium pair and the mixed Firefox pair reached the editor. The Chromium pair rejoined after a guest reload, rejected another browser, captured a single and a four-shot strip, saved a bilingual JPEG and a note, and produced byte-identical 1308 × 1535 PNG originals. A separate case recovered after a simulated signaling loss and failed first transfer.
- The five observed absolute Chromium drawImage offsets were 15, 7, 2, 8 and 0 ms. The two contexts shared one Windows computer and one internet connection. Test-induced delays and errors do not establish real network reliability. Malformed invitations and an occupied seat were exercised on the public service. Signed expiry and upstream outages are exercised in isolation, without disabling cloud services or waiting two hours on a live link.
- An additional production session on the second deployment used installed Chrome 159 and Edge 159 in isolated profiles on one PC. The host copied a full link into the guest’s join form. Both saw two live feeds and exported byte-identical 1178 × 1382 PNGs from browser-provided synthetic video. Both tracks stopped in the editor. WebRTC reported UDP and no relay for those samples. This does not cover TURN fallback. The default headless synthetic devices ended early even without a room. Limiting these temporary browser processes to software rendering with `--disable-gpu` kept both synthetic devices active. No system settings were changed.
- A desktop production navigation transferred 151,132 bytes of JavaScript, 145,076 of fonts, 6,813 of CSS and 31,116 for the optimized hero. The earlier local desktop image transfer was 83,832 bytes. Delivery and caching vary. Camera and studio code loads on demand.

To repeat the browser suite against this deployment, use the following from PowerShell with the Playwright browsers installed. It creates temporary rooms and uses cloud quota. Keep results private. Never point it at someone else's site.

```powershell
$env:BOOTH_TEST_URL = "https://half-half-chi.vercel.app"
try { npm run e2e } finally { Remove-Item Env:BOOTH_TEST_URL }
```

## Reproduce on a Windows development machine

See [README](README.md) for the LiveKit binary and Node installation. Run the checks with no other app occupying the local server ports.

```powershell
npm ci
npx playwright install chromium --only-shell
npx playwright install firefox webkit
npm run typecheck
npm run lint
npm test
npm run build
npm run local -- --production
```

In a second PowerShell terminal at the repository root run `npm run e2e`. The tests target http://127.0.0.1:3000 by default. Run against a dedicated test instance. They open live rooms, send synthetic images and regenerate documentation captures. No real camera permission, microphone or user media is required. A test-only Firefox profile permits local ICE candidates. The local server uses temporary credentials, a single process admission map, and automatic media candidate selection. It binds its signaling service to loopback. Capacity monitoring is unavailable in the Windows LiveKit binary. A funded or publicly accessible service is unnecessary.

## Coverage

| Layer | What is checked |
| --- | --- |
| Vitest | Pass role scoping, invalid/expired entry, concurrent guest reservation, re-entry, rate limits, reversible readiness, shutter lock, packet schema, clock selection and expiry, calendar boundaries, crop and strip geometry, invalid JPEG inputs, HTTP expiry, unavailable storage, missing settings, preview isolation and media outages. |
| Chromium with local LiveKit | Independent browser contexts, real room and token API, private invite and third-seat refusal, video publishing, stable placement, readiness, switching and mirror controls, poses, sound state, cancellation, reload, competing shutters, local pixel capture, transfer, independent editing, retake, four separate exposures, leaving and track cleanup. |
| Fault injection | Playwright interrupts guest signaling during the countdown. On a subsequent attempt the guest's first JPEG stream throws before transmission. Both participants must still receive prints through the retry. A separate case rejects a permission request before retrying with Chromium's simulated media device. |
| Browser engines | A Chromium host and Playwright Firefox guest attempt an actual two-person local session. On an engine without camera or WebRTC APIs the compatibility case only verifies the entrance, print flip and unsupported-browser recovery. Windows WebKit is such an engine. |
| Responsive | Chromium screenshots at 320, 375, 390, 430, 768, 1024, 1440 and 1920 px plus 844 × 390. The entrance and live view have width assertions. These are resized browser viewports. They cannot reproduce physical camera rotation, browser chrome or the software keyboard. |

The two camera fixtures are synthetic canvas streams, each containing a different half of the original [entrance image](public/meet.webp), horizontally reversed and padded on both sides. The application must mirror and center crop them to reconstruct the reference. The test decodes both PNGs and compares their raw pixels. It measures the reconstructed square against the source, with tolerance for JPEG compression. That also checks ordering and catches accidental overlays. The strip repeats the same pose because the fixtures are stationary. Five local canvas draws per browser verify that a new still is taken for each exposure. Timing on one host measures draw calls, not physical sensor timing.

### Evidence

- [Entrance](docs/examples/entrance-1440.webp), [waiting](docs/examples/waiting.webp), [paired](docs/examples/live.webp), [countdown](docs/examples/countdown.webp), [reconnect](docs/examples/reconnecting.webp) and [studio](docs/examples/studio.webp).
- The original 1308 × 1535 Chromium PNGs matched both bytes and pixels. The edited [bilingual JPEG](docs/examples/edited.webp), separate note and [872 × 3562 strip](docs/examples/strip.webp) were inspected. Images linked here are reduced WebP copies. No cross-engine byte equality is assumed.
- The suite exercises concurrent shutter actions, guest reload, reverse editing, caption removal, filters and retake with camera selection. Additional browser cases delay ordered data messages by 90 ms, inject a visibility event and track end, leave during countdown, simulate a 503, block storage, interrupt signaling and fail the first photo stream. The clipboard and file-share handlers use test doubles. WebKit lacked the necessary capture APIs. No real device, hardware interruption, independent network, sustained load or measured TURN fallback is covered.

## ทดสอบจริงสองเครือข่าย

1. ให้ A ใช้ Wi-Fi เปิดลิงก์ Production จาก [README](README.md) ในเบราว์เซอร์ปกติ กด Enter the booth แล้ว Invite ส่งลิงก์เต็มให้ B ทางข้อความส่วนตัวเท่านั้น
2. ให้ B ปิด Wi-Fi ใช้ 4G/5G เปิดใน Safari หรือ Chrome โดยตรง เก็บแท็บเดิมไว้ ทั้งสองกด Turn on camera และอนุญาตเฉพาะกล้อง ดูว่า A อยู่ซ้าย B อยู่ขวาทั้งสองเครื่อง ภาพขยับได้และไม่มีไมค์
3. ลอง Switch กล้องหน้าและหลัง สลับ Mirror หมุนเครื่อง เปิดและปิดเส้นไกด์ กดพร้อมแล้วยกเลิก จากนั้นกดพร้อมทั้งคู่และถ่ายหนึ่งภาพ เช็กการนับถอยหลัง ตำแหน่ง รอยต่อ และกรอบ
4. บันทึก PNG ต้นฉบับทั้งคู่ ลองแก้คำไทยและอังกฤษแยกกัน เปิดด้านหลัง บันทึก JPEG และทดสอบแชร์ไปยังปลายทางที่ตนเลือก ตรวจไฟล์ที่บันทึกจริงก่อนถ่ายใหม่
5. ทั้งสองกด Retake แล้ว Return to booth เลือก Settings → Four-cut strip ถ่ายให้ครบสี่ภาพและบันทึก ลองตัดเน็ต B ชั่วคราวระหว่างรอบ กลับมาแท็บเดิม รอเชื่อมต่อหรือกด Reconnect ตรวจว่าภาพที่ถูกขัดจังหวะไม่ซ้ำ แล้วพร้อมถ่ายใหม่
6. กด Leave ทั้งสองฝั่ง ตรวจว่าไฟกล้องดับ จดรุ่นเครื่อง ระบบ เบราว์เซอร์ เครือข่าย และผลแต่ละข้อโดยไม่บันทึกลิงก์เชิญหรือรูปส่วนตัว

**iPhone Safari** เปิดลิงก์เต็มนอกแอปแชต ตรวจสิทธิ์ Camera ในการตั้งค่าเว็บไซต์ ปิดแอปที่ใช้กล้อง แตะ Resume video หากภาพหยุด เก็บหน้าเว็บไว้ด้านหน้า ดูไฟล์ใน Downloads หรือ Files หากไม่อยู่ใน Photos

**Android Chrome** ตรวจสิทธิ์กล้องของ Chrome ใน Android และสิทธิ์เว็บไซต์ผ่านไอคอนข้าง URL เลือกอนุญาตแล้วกด Retry camera หากสลับไม่ได้ให้ปิดแอปกล้องอื่น ตรวจ Downloads และลองเครือข่ายอื่นหากวิดีโอไม่มา บันทึกภาพก่อนรีโหลด หากแท็บเดิมหายให้สร้างห้องใหม่

## Release checklist

- **Completed** — GitHub publication, Actions, Vercel HTTPS, cloud browser integration, local automated checks, cloud credential configuration, Redis atomic admission and expiry, visual passes and synthetic export inspection.
- **Failed and fixed** — ticket persistence during retry, stale seat recovery after missing state, camera choice on retake, repeated share encoding and countdown visibility.
- **External authentication, missing credentials and owner authorization** — no outstanding setup action for the configured services.
- **Physical verification required** — the checklist above, actual permission indicators, camera switching, keyboard, native share targets and two independent networks.
- **Optional** — assistive technology review, a long-running session study and broader network/device coverage.
