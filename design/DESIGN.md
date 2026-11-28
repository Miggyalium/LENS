# LENS visual comparison

![Reference and implementation, home and circle](comparison.png)

The official mark is the first attachment, a 282 × 226 PNG. The header, loading state and About use the original file, verified byte-for-byte against the attachment. The 32, 180 and 192 px square icons use proportional reductions and white padding. No vector tracing or upscaling was needed.

| Reference | What carried into LENS |
|---|---|
| Annotated home | Location strip, illustrated prompt, one large circular SOS action and thumb-accessible icon navigation. The surrounding callouts belong to the presentation and stay outside the product. |
| Onboarding and login | White space, left-aligned dark headings, rounded inputs and compact form labels in Menu. Pairing uses a demo code. No account screen interrupts SOS. |
| Home and active emergency | Pale signal pad, warm radial button, layered white rim and brief confirmation motion. The original kit illustration substitutes for the supplied character. The snapshot map uses two markers and a straight dashed line. |
| Circle and explore | Rounded contact rows, distinct circular initials, right-aligned status and an active cyan navigation accent. Only circle membership is relevant to the demo. |

**Layout and type.** One padded column uses 14 px phone gutters and a 540 px desktop content width. The mobile bottom bar reserves safe-area space. Desktop moves the same destinations into the masthead. Segoe UI approximates the references’ rounded sans-serif hierarchy with bold 27–37 px headings, roughly 16 px body text and smaller status labels. Compact stroke icons repeat in navigation and status. Rounded 17–22 px panels separate tasks without extra headings.

**Palette.** The logo includes coral (EB655A), red (EA4549) and yellow (FDD037). The inspiration adds pale lavender (F6F5FA), mint (C7E9A5), white, dark navy type and cyan navigation. Peach, lilac and darker blue extend those sampled colors. The source is web/tokens.css.

**Intentional differences.** One tap sends the SOS. The button uses dark type for contrast. LENS keeps DEMO, snapshot labels and the Estimate tag. Categories, call controls, media capture, accounts and the Explore feed are outside the research prototype. Member initials identify fictional contacts. The relay confirms explicit acceptance. It does not confirm travel or dispatch.

**Capture method.** The LENS panels are actual browser renderings of test sessions at a 360 × 640 viewport, exported through the browser print renderer and rasterized. Reduced motion was enabled for the stills. The left panels are cropped from the supplied design references. Incoming and accepted captures are alongside this file.
