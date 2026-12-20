# One print between two people

Each browser holds one edge of a square photograph. The entrance shows the outcome first. Two different skies and one hand from each side make a heart at the join. The slash in the wordmark, the dark reserved half, the optional hand guide and the final unbroken image carry the same idea.

![Finished entrance](docs/examples/entrance-hands.webp)

## Research log

I opened the references directly with web research tools and inspected temporary Chromium captures at 1280 × 850 and 390 × 844 before building the interface. These are first-view observations. Text about features and animation on case pages is attributed to the authors. I did not run private sessions on competitors’ services, accept their cookies or copy their media. The reference images are excluded from the project deliverables.

| Reference | Observation and use |
| --- | --- |
| [Polaroid I‑2 case](https://www.buildinamsterdam.com/case/polaroid-i-2) and [minisite article](https://www.buildinamsterdam.com/article/unveiling-polaroids-new-showpiece-minisite) | A camera close-up against black stayed recognizable at phone size. Consent dialogs obscured detail. The case describes a light leak and guided gallery. Here the quick exposure change is reserved for a real shot. |
| [DENOIR](https://denoir.me/), [photobooth](https://denoir.me/photobooth) and [about](https://denoir.me/about) | Widely spaced capitals, a quiet black field and a thin entry control. The vertical strip under the booth title previews the format. Keep the viewfinder continuous and put frame choices beside the developed print. |
| [FLASHFRAME](https://flashframe.app/) | Chromium rendered its italic lime accent, tightly stacked type and group of prints despite the text browser failing. The group moved below the copy on mobile. One print serves this particular product. |
| [35mm, CSS Winner](https://www.csswinner.com/details/35mm/18765) | A line-drawn camera, bold type and a black field made the optical mechanism feel central. Referenced for the shutter. [UI Coach](https://www.uicoach.io/inspirations/award-winning/35mm) returned a paused deployment. CSS Winner was the usable alternative. No motion of the original site was verified. |
| [Majestic Photobooth, Luum](https://www.helloluum.com/work/majestic-photobooth-strategy-branding-website) | An unguarded laugh and close cropping carried the brand against a quiet cream grid. The human gesture should be legible even at thumbnail size. |
| [LensBooth](https://lensbooth.app/) | A physical machine and a clear entrance explain its offer. The published workflow supports remote sessions. Invite stays close to the waiting photograph. |
| [PairBooth](https://pairbooth.com/) | Its adjacent empty seat illustrates absence and its code/link field offers a second route in. This booth uses both cameras at once. |
| [Flashback Booth](https://flashbackbooth.me/) | Cork, pins, several taped prints and a curtain create a room. One strip of tape and a paper shadow are enough material here. |
| [Photomatic](https://www.photomatic.co.kr/) and [Classic](https://www.photomatic.co.kr/type_classicphotobooth) | Stark black lettering, white space, booth signage and a checker motif on narrow screens. The home notice covered much of the page. The Classic page showed the physical booth. Consistent gutters make four shots read as one object. |
| [Duet Studio](https://letsduet.studio/) | Blocked deployment, HTTP 403. PairBooth supplied a verified example of two-person storytelling. |
| [The Art of Noticing](https://hankatt.com/en/projects/the-art-of-noticing) | A light case-study grid frames a much darker gallery. Their description prioritizes uninterrupted playback. Keep controls outside the image. |
| [Polaroid flagship](https://www.buildinamsterdam.com/case/polaroid) and [article](https://www.buildinamsterdam.com/article/polaroid-a-new-take-on-digital-tangibility) | Lifestyle photographs and compact product views link the physical object to its use. The case explains a consistent design system. The cookie layer limited direct inspection. Use the same photograph throughout selection and saving. |

### Other discoveries

- The [Siteinspire magazine index](https://www.siteinspire.com/websites/category/magazines) preserves recognizable covers at small sizes. The studio now uses a miniature of the user’s image inside each sample border.
- [ZEE PHOTO on Behance](https://www.behance.net/gallery/218226413/ZEE-PHOTO-Brand-Design-Development-Project) connects a spoken name to a smiling pose. Our heart cue ties the name to a gesture.
- [A1 experimental work](https://www.a1.gallery/style/experimental) included a black-and-white photography portfolio in indexed results. Its direct browser view stopped at verification. The [Dribbble camera concept listing](https://dribbble.com/Eja), [Godly index](https://godly.website/), [Land-book](https://land-book.com/experts/14), [Awwwards](https://www.awwwards.com/) and [CSS Winner](https://www.csswinner.com/) were discovery searches for tactile camera controls, analog storytelling, independent portfolios and experimental typography. These secondary searches carried less weight than the rendered booth references.

## Directions compared

Scores are design judgments from 1 to 5, not results of a user study.

| Criterion | Analog Love Letter | Midnight Photobooth | The Distance Club |
| --- | --- | --- | --- |
| Originality | 4 | 3 | 5 |
| Emotional immediacy | 5 | 4 | 3 |
| Visual sophistication | 5 | 5 | 4 |
| Memorability | 5 | 3 | 5 |
| Mobile legibility | 5 | 4 | 3 |
| Accessibility potential | 4 | 4 | 3 |
| Performance | 5 | 5 | 3 |
| Ease of use | 5 | 4 | 3 |
| Two-halves concept | 5 | 3 | 5 |

**Analog Love Letter** places a single joined photograph on warm paper with an ink note. **Midnight Photobooth** would surround a monochrome exposure with charcoal, film numbers and a red release. That treatment suits editing in low light but makes the arrival feel less personal. **The Distance Club** would break the headline across two independently scrolling columns of contact sheets. Its asymmetry loses the seam on small screens and consumes the space needed for one clear next action.

I chose Analog Love Letter. The entrance is built around an [original generated diptych](docs/photography.md). The handwritten city pair, drawn heart, changing missing seat and the two tabs receiving the same exposure are specific to this product. All controls, icon compositions, paper treatment, shutter, pose paths and print geometry are implemented here. Lucide supplies utility icons. No external reference art ships.

## System

- Paper `#F7F4EC`, ink `#24231F`, cherry `#BC352D`, secondary text `#655F54`, rules `#D6D1C6`. The only large shadow belongs to the lifted print. A small repeating monochrome noise layer softens the paper.
- Instrument Serif regular and italic carry the two-part line. DM Sans handles controls, IBM Plex Mono labels rooms and dates, Caveat writes the note, Noto Sans Thai supports Thai. Fontsource packages are served from this origin. System serif, sans, monospace and cursive faces provide fallback.
- Layouts use 4–8 px spacing increments, 44 px or larger primary hit areas, bordered secondary controls, a solid red action and an inset red shutter. Text and pressed states communicate readiness. Native dialogs handle focus and Escape. Reduced motion removes transitions and keyframes.
- On phones the photograph comes between the headline and the entrance. The camera uses a single square with its controls underneath. Short landscape screens place controls beside the image. The editing tools move below the print on phones. Slim strips preserve all four frames.
- The Original, Midnight, Love Letter, 35mm Memories, Postcard to You, Just Us, Day of Us and the four-shot Seoul, 1998 share one compositor. The bare template removes the foot when all marks are off. The annotation layer can be omitted completely.
- Paper flip, center-out reveal, pulsing countdown and a short bright-to-color development indicate different actions. Development starts only after both images arrive. Touching the image ends the animation. Live pose guides follow both users and are excluded from the photograph.

## Three visual passes

1. **Composition.** First screenshots showed the annotation brushing the footer and the photo’s transformed bounds adding 16 px of overflow at 1024. Repositioned the note, gave the two headline words breathing space, enlarged the phone print and lowered the heart guide toward the hands. [Desktop](docs/examples/entrance-1440.webp) · [Phone](docs/examples/entrance-390.webp) · [Waiting](docs/examples/waiting.webp)
2. **Type and usability.** The first studio thumbnail was an abstract swatch. Real print miniatures make frame choice clearer. The lone date is larger and centered. Tightened the mobile controls and changed short landscape composition to keep the entrance and camera actions in view. [Landscape](docs/examples/landscape.webp) · [Phone studio](docs/examples/studio-mobile.webp) · [Frames](docs/examples/frames.webp)
3. **Interaction.** Rapid reattachment produced a stale playback prompt. Attachment now checks the actual stream and clears the message on playback. Windows WebKit drew the reverse through the front. Explicit visibility at the midpoint fixes that rendering. Unsupported browsers are stopped before seat reservation. Reconnection and retry paths were exercised with interrupted signaling and bytes. [Countdown](docs/examples/countdown.webp) · [Development](docs/examples/developing.webp) · [Reconnection](docs/examples/reconnecting.webp) · [Error](docs/examples/error.webp)

Physical touch ergonomics, real front-camera crops, native share sheets, screen readers, color-managed printing and external accessibility evaluation still need hands-on review.

## Launch review

1. **Photography.** The paired photograph and handwritten place names carry the entrance. Kept the paper, tape and two-line serif composition. Added responsive image sizing and preload. Replaced the numerical room prefix with the format and the viewer’s side. Framing marks appear only on an empty half. Compare [waiting before](docs/examples/before-waiting.webp) and [waiting after](docs/examples/waiting.webp).
2. **Reading and touch.** Checked the entrance at eight widths plus landscape. Increased the invitation field to 16 px, maintained 44 px control targets and provided a fallback if native sharing fails. Reviewed the [mobile finder](docs/examples/live-mobile.webp), [landscape](docs/examples/landscape.webp) and [studio](docs/examples/studio-mobile.webp).
3. **Shutter and print.** The old countdown faded against the faces. A thin circular mark, more persistent white numbers and less scaling improve contrast. Reserved the shutter row height during cancellation. Reduced development glare, distinguished preparation, export and back-of-print states and kept the sharing control in place during edits. Compare [countdown before](docs/examples/before-countdown.webp) and [countdown after](docs/examples/countdown.webp). The [finished print](docs/examples/edited.webp) has no controls or guide overlays.

The before images come from the earlier synthetic local run. The examples are resized WebP documentation copies. No original invitation URL or personal camera input is included.
