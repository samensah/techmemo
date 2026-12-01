# techBible acceptance checks

## Phone and recording

1. Open the Vercel HTTPS site on iOS Safari and Android Chrome. Check the landing/login/signup pages, phone bottom navigation, settings and library without horizontal scrolling. Check a desktop viewport too.
2. Create a talk and allow microphone access. Record while typing notes, pause/resume, add a timestamp, then finish. Replay audio and reload: title, speaker, notes, timestamps and audio must remain.
3. Deny microphone permission and test an unsupported/HTTP context. A clear message and audio import option must remain. Import MP3/M4A/WebM and check playback, duration and notes.
4. During capture, try opening another talk, importing, logging out or deleting. These must be blocked until the recording finishes saving. Interrupt a recording, reopen the app and check recovery of already-written chunks. Do not promise uninterrupted capture under screen lock or a call.
5. Export notes and audio; reopen/play the files. Delete a device-only talk and confirm its audio/chunks are removed too.

## Cloud and accounts

1. Apply migration 002 and keep existing auth settings. Verify Google signup/login and email verification still work and display techBible branding. A device-only library must be clearly separate from an authenticated account.
2. Sync a talk and its audio. Verify the bucket stays private and signed uploads bypass the Vercel body-size limit. Reload and open it on a second signed-in device.
3. Try another account, guessed recording IDs, forged owner/audio paths and direct bucket access. None may expose the original account's recordings or generate signed URLs for them.
4. Type notes while syncing. Those edits must remain local if they were made after the request snapshot. Concurrent cloud revisions must conflict; export notes before reloading another device's changes.
5. Keep cloud audio on the second device and test offline playback. Delete a synced talk and confirm the object and completed Whisper job are removed. A running job must finish before deletion.

## Scripture and offline use

1. Read the bundled BSB John 1, then navigate books, chapters and translations using real API/mirror data. Check verse text, RTL translations, source/license links and verse insertion into notes (including translation/license attribution).
2. Select a translation to download. Confirm progress, cancellation and resumable partial caching; do not mark complete until every chapter is cached. Switch to airplane mode and navigate several books/chapters from that translation.
3. Remove a download and confirm it is unavailable offline. Test storage-full/eviction errors and persistent-storage requests. Browser policies must not be represented as a guarantee of retention.
4. Install/add to home screen, close/reopen offline, and check the app shell, notes, device audio and chosen translations. Auth, syncing and transcription require a connection.
5. Install the entire API archive on the companion volume and check its health flag, translation catalog and arbitrary chapters before setting BIBLE_API_BASE_URL. Until configured, Settings must show upstream use rather than claim a full server mirror exists.

## Local Whisper / Docker

1. Validate Compose, build/start the image and verify ffmpeg, the configured model and persistent volume. Download the weights and run a real short recording through Whisper, checking text/timestamps against the audio.
2. Configure an HTTPS route/tunnel and matching private token. Vercel must submit only an owned recording's signed URL. Wrong bearer tokens, foreign hosts, traversal paths and oversized audio must fail.
3. Confirm queued/running/completed states, transcript review/editing, saving the result back to cloud, and model/network failures. Retry an interrupted job after container restart. Notes must stay editable while the transcript itself is read-only during processing.
4. Inspect traffic: no OpenAI hosted transcription endpoint; no model/Bible archive in Vercel output; no server secret or companion token in browser source/storage. The companion only downloads private audio from the configured Supabase host.

Automated tests do not replace these live hardware/infrastructure checks. No browser-control connection was available during implementation, and the full Bible archive/model weights were not downloaded into the development workspace.
