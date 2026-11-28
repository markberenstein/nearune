# Next app build (1.0.6) — to include

Agreed with Mark on Nov 28, 2026:

1. **Share Nearune image cards for Instagram/Facebook Stories.** The "Share Nearune" button and milestone prompts (first day together, 3 and 7 days in a row) are live on the web and share text + nearune.ai/share. In 1.0.6, let the native share plugins (iOS NearuneSharePlugin in SceneDelegate.swift, Android equivalent) share an image file too, so the web page can pass a branded square card (question + streak, never anyone's answers) straight into Instagram/Facebook Stories.
2. **Android: turn on code shrinking (R8, minifyEnabled true) and upload the deobfuscation file.** Google Play Android vitals flagged "DEX code optimization below threshold", fix by Feb 2027.
3. **Android edge-to-edge:** Play recommends updating deprecated edge-to-edge APIs (cosmetic, newer Android versions).
