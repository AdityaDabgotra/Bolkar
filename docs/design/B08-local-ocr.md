# B08 | Local OCR

**Acceptance** — Read a safe image-only fixture locally and return text and bounding boxes. A non-vision model receives only permitted text. Missing language data, weak confidence, unsafe regions and expired authorization require a manual handoff.

**Design** — Keep the native OCR engine local to a short-lived worker. Supply raw pixels only through a successful capture scope. Use Tesseract with a fixed English model, retain word confidence and translate boxes to physical screen coordinates. Validate every word and region. Bind results to the approved reference and pass bounded, explicitly untrusted text through a separate model-input adapter. No downloads at inference time.

**Verification** — Render known text without a text control. Exercise the engine, word bounds, blocked inputs, confidence limits, cancellation and a text-only provider. Review dependencies and licenses before distribution. Roll back with a reviewed change preserving the existing capture gate.
