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


## On-device Whisper

- On a real Android phone, record two short English clips, rename them, and check the Recordings list. Both should be selected, with Transcribe below that same list. The Transcript tab must not contain a second selection list. Deselect all: Transcribe must be greyed out.
- Select one clip and transcribe. On first use, verify model download progress; inspect network requests to confirm there are only static runtime/model downloads and no audio upload or remote transcription requests. Verify actual recognized speech and timestamp playback against the selected clip.
- Select both clips, transcribe again, and verify each recording title and recognized text are appended beneath the existing transcript. No replacement prompt or Transcript timestamps section should appear.
- Cancel during download and inference. The previous transcript must remain; retry must work. Missing local audio or an unsupported codec must show an error without uploading audio.
- After a successful run, reload with the network disconnected and retry. Offline operation requires the complete model and runtime to remain cached; browser eviction may require downloading again.
- Check a longer recording on the target phone for memory and speed. Real-device inference and model downloads are not covered by the mocked automated tests.


## Pane layout and Bible navigation

- Open a talk on desktop. Toggle the left navigation and Bible panes independently; the editor should expand and retain unsaved typing and scroll position.
- Scroll a long note, then a long Bible chapter. The editor and Bible content must scroll independently within the screen height; translation/book/chapter/verse controls should stay visible.
- Check that book, chapter and verse selectors occupy one row. Select a verse: it should highlight and scroll into the Bible pane, with no chapter fetch needed. Change chapters and check the verse menu updates.
- On a phone, use the navigation menu and Show Bible / Hide Bible controls. The Bible pane should open within the available screen height and remain dismissible from the top bar.


## Phone unlock and minimal login

- Sign in with a verified email account, then set a six-digit PIN in Settings. Lock from the profile menu; ensure the Home list, notes and recordings are absent until unlocked.
- Close/reopen in the same browser: unlock with the PIN. Wrong PINs must not display content; five attempts trigger cooldown.
- Enable phone unlock on a real HTTPS phone. Verify the platform Face ID/fingerprint/passcode prompt opens Home only after successful verification. Cancelling must keep the app locked with PIN fallback.
- Expire the server session and unlock locally: saved content must open, but cloud sync must still require email sign-in. Log out: quick unlock must not silently reopen the signed-out account.
- Choose Use email instead and sign in with the correct password to recover a forgotten PIN. Login should show takeNotes and compact controls without the marketing copy.


## Phone responsiveness

- On a real phone, type a long note while recording. Toggle either pane and select/deselect recordings; the notes field should stay mounted, with its text, cursor and scroll retained. Keyboard focus should remain when the interaction permits it.
- Type and immediately navigate away, create a new talk, import audio, sync, lock or log out. Reopen the original talk and verify the final edit was saved. Test continuous typing and a background/foreground cycle.
- On a 320–430 px phone viewport, verify Home rows show the title with the date below, aligned checkboxes/tags, a usable date-sort control, and no horizontal overflow. Verify checkbox selection does not reset search or replace rows.
