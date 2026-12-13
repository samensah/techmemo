# takeNotes

A mobile-first space to record sermons and talks, take personal notes, edit transcripts, and read selected Bible translations offline.

The accounting product has been replaced. Existing sign-in accounts still work. Old TechMemo project tables are untouched, and the former API/tests are archived in `legacy/` for reference; they are not deployed or run by the new app.

## What is implemented

- A responsive personal library with phone navigation and an installable web-app shell.
- Microphone recording with pause/resume and five-second audio chunks stored in IndexedDB. Available chunks are recovered when reopening after an interruption. An audio-import alternative is available.
- Persistent device notes, timestamps, verse quotations, an editable transcript and exports of notes/audio.
- Account-scoped device libraries and optional private cloud sync through Supabase. All recordings stay on the device; sync sends only notes and talk details. Audio upload endpoints and remote transcription are disabled. Concurrent cloud note changes are rejected with revision checks.
- A Bible reader powered by the Free Use Bible API, including real translation metadata, book/chapter navigation and per-translation license links. The bundled John 1 BSB passage is genuine provider text, not generated content.
- Translation selection, full chapter-by-chapter device downloads, progress/cancel/resume, removal and offline reading. A translation is marked complete only after all its chapters have been cached.
- A Docker companion that runs local Whisper jobs and serves the entire official Bible API archive from a persistent volume.

All new audio stays in IndexedDB on the device. Sync notes does not upload recordings. Whisper now runs on-device in a browser worker; its former cloud audio transport is disabled. Previously uploaded audio is retained and can still be played or downloaded; this update does not delete existing cloud copies.

## Quick local preview

```bash
npm ci
npm run build
python3 -m http.server 8080 --directory dist
```

Open `http://localhost:8080/workspace.html`. Always run `npm run build` after installing dependencies: it generates the browser Whisper runtime under `assets/whisper/` and includes it in `dist/`. A source-folder preview also needs that build step. Deploy the built `dist/` output, not a source-only copy of the website. A device-only library works without an account or cloud services. Microphone recording requires a secure context: HTTPS or localhost. An HTTP LAN IP opened on a phone generally does not qualify; use the Vercel HTTPS deployment to test the phone microphone.

The static server cannot run auth/cloud API functions. The Bible reader starts with a bundled catalogue and John 1; other online passages and full translation downloads require the Vercel Bible proxy or a matching API server. This avoids pretending that all Bible content is bundled into the website.

## Deploy on the existing Vercel project

The repository name and existing production hostname are unchanged. The product shown to users is **takeNotes**. `vercel.json` publishes the static frontend and routes the small Node.js auth, Bible and recording functions. Whisper, model weights, Docker services, the Bible archive and archived accounting code are excluded from the Vercel deployment.

1. Run [supabase/migrations/002_techbible.sql](supabase/migrations/002_techbible.sql) **once** in your Supabase SQL Editor. It adds `tb_recordings` and the private `techbible-audio` bucket. It does not delete accounts or old projects. The earlier accounting migration is not needed for a fresh takeNotes setup.
2. Retain the existing auth environment variables below. Add the companion variables after deploying Docker.
3. Check Supabase's project-wide Storage upload limit as well as the bucket limit. The application caps files at 128 MB; your Supabase plan/project setting can impose a lower limit. Long recordings may need shorter parts if that limit is lower.
4. Redeploy `main` and test recording/import, cloud Sync and account isolation before using important recordings.

| Vercel variable | Value |
| --- | --- |
| `APP_URL` | Your canonical HTTPS origin; currently `https://techmemo-smoky.vercel.app` |
| `AUTH_SECRET` | Existing private session-signing secret, at least 32 bytes |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Existing Google OAuth web client credentials |
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable/legacy anon key for email Auth |
| `SUPABASE_SECRET_KEY` | **Server-only** secret key for the owner-checked database and Storage API |
| `WHISPER_SERVICE_URL` | Public HTTPS address of your companion, e.g. `https://companion.your-domain.example` |
| `WHISPER_SERVICE_TOKEN` | Same private value as Docker's `COMPANION_TOKEN` |
| `BIBLE_API_BASE_URL` | `https://companion.your-domain.example/bible/api` after the archive is installed |

Without `BIBLE_API_BASE_URL`, the Bible proxy reads from `https://bible.helloao.org/api`. Setting a mirror URL does not install the archive: run the Docker installer below first. Missing cloud setup does not prevent local recording or note-taking; Settings explains the connection state.

Never put real secrets in Git or chat. `.env.example` only documents variable names; it does not configure Vercel. Keep server-secret keys out of `NEXT_PUBLIC_` variables and browser code.

### Existing Google/email accounts

The Google callback remains `/api/auth/callback` on `APP_URL`; existing credentials and accounts continue working. You may update Google Auth Platform's app branding to takeNotes without changing the client secret. If you later change the domain, update `APP_URL`, the Google authorized callback and Supabase Site URL together.

Email signup still requires Supabase **Allow new users to sign up**, **Email provider**, and **Confirm email** enabled. Set the minimum password length to 12 and the Site URL to `APP_URL`. The default confirmation email works; the optional [custom template](templates/confirm-signup.html) is rebranded. For delivery to non-team addresses, configure custom SMTP in Supabase. No billing or enterprise SSO is enabled. Password reset is still not connected.

App session cookies retain their existing internal identifier to avoid signing out every existing user. They expire after eight hours and are not individually revocable; rotating `AUTH_SECRET` invalidates all sessions. Google and password identities are not automatically linked.

## Run the companion Docker service

Requirements: Docker Compose, persistent disk with **at least 20 GB initially free** and enough additional space for the archive's actual uncompressed size, plus sufficient RAM/CPU for your chosen Whisper model. The installer checks space before extraction. A CPU-only starting configuration uses the `base` model; larger models cost more memory and time.

```bash
cd services/companion
cp .env.example .env
```

Edit the ignored `.env` file:

```text
COMPANION_TOKEN=<generate with openssl rand -base64 32>
ALLOWED_AUDIO_HOST=<your-project>.supabase.co
WHISPER_MODEL=base
```

Then:

```bash
docker compose up --build -d companion
curl http://127.0.0.1:8001/health
```

The service listens on loopback by default. Vercel cannot reach `127.0.0.1` on your computer: expose the companion through your own **HTTPS reverse proxy or secure HTTPS tunnel**, then set `WHISPER_SERVICE_URL` and the matching token in Vercel. Keep `/jobs` protected by its bearer token; do not put that token in frontend settings. No browser-to-companion CORS exception is required because the Node API brokers requests.

### Install every Bible API file on the server

```bash
docker compose --profile setup run --rm bible-download
```

This downloads the official `https://bible.helloao.org/api.zip` (listed by the provider as about 1.5 GB compressed), validates paths/ZIP integrity, extracts the **whole archive**, and checks every advertised translation's books and chapters before atomically activating the mirror. License metadata and all other files in the archive are retained on the server. Previous releases are retained; reinstalling needs room for both old and new releases. The reader exposes translation JSON endpoints; the rest of the archive remains on the volume.

Check `/health`: `bible_mirror_ready` must be true. Set `BIBLE_API_BASE_URL` in Vercel to the companion's `/bible/api` URL, redeploy, then confirm a chapter loads from that mirror. Each phone still downloads only the translations its user chooses. The full archive is not put into Git, the Vercel bundle or every phone.

**The full archive is not included or downloaded by this code change.** This command installs it on the machine you choose; deployment credentials and persistent host storage are outside the repository.

### Whisper model and jobs

Whisper uses the official `openai-whisper` Python package and ffmpeg. Model weights download on first inference and persist in the Docker volume. You can pre-download them:

```bash
docker compose exec companion python -c "import os, whisper; whisper.load_model(os.getenv('WHISPER_MODEL', 'base'), download_root='/data/models')"
```

Use the checkboxes in **Recordings** (all are selected by default), then choose **Transcribe** below that list. The **Transcript** tab contains only the resulting transcript, with each recording title followed by its text. The app downloads the quantized English `Xenova/whisper-tiny.en` model from Hugging Face on first use, then runs Whisper in a same-origin worker using WebAssembly on the device. Only model files are downloaded; no audio is uploaded and no companion or sign-in is needed. Model files are cached when browser storage permits. First-use model downloads need internet; later offline transcription requires the runtime and complete model to remain cached.

Selected recordings are decoded to 16 kHz mono locally, processed sequentially with overlapping 30-second windows, and saved as one editable transcript with recording-specific timestamps. **Cancel** stops the worker and preserves the previous transcript; failures also preserve it. Each successful transcription appends its recording titles and text to the existing transcript, preserving prior text and manual edits. Phones may be slow or run out of memory on long recordings; keep the app open and try shorter recordings if needed. The browser runtime is bundled at build time, without model weights. The Docker implementation remains for existing old jobs; new server upload/transcription endpoints remain blocked.

## Multiple recordings per talk

Use **Record** again after finishing to add another recording to the same talk. Each recording has its own playback control and selection checkbox. **Delete selected** removes selected audio while preserving the talk, notes and other recordings. The timer shows the current recording while capturing and the total saved duration when idle. ZIP exports include all recordings available on this device and the original cloud recording.

Every recording is saved on this device only. Sync notes sends notes and talk details, without audio or the device recording list. Whisper transcription runs locally on selected recordings without uploading them. Download a ZIP to keep copies of all audio. Existing single recordings remain available, and interrupted new recordings recover into a separate clip without replacing earlier audio.

## Phone home and device unlock

The welcome page shows the takeNotes wordmark and Log in, Sign up, and Try without signing up. Guest access uses a separate device-only Home and does not restore a remembered account. The signed-in Home header uses the same wordmark styling. The phone navigation uses Home with a home icon.

After signing in with your email, open Profile to choose **Set up PIN** or **Set up phone unlock** (when supported). These controls are also in Settings → Unlock this device. Choose and confirm a six-digit PIN, or register phone unlock without creating a PIN first. Phone unlock registers a platform WebAuthn credential: the operating system chooses Face ID, fingerprint or device-passcode verification. It requires HTTPS (or a supported localhost browser) and a compatible platform authenticator. PIN enrollment and changes require a currently verified server session. Five wrong PIN attempts trigger a persisted cooldown.

Returning to the login page on the same browser offers local unlock. Use **Lock** in the profile menu or **Lock now** in Settings to lock immediately. Unlock tickets are limited to the current browser tab and expire after 15 minutes; reopening without a valid ticket prompts again. A fresh successful email/password sign-in also unlocks the local app, allowing PIN recovery in Settings. Logging out clears the remembered quick-unlock profile and ticket, so a new email sign-in is required.

This is an app lock for saved device content, not encryption of IndexedDB and not a replacement for server authentication. PIN/phone unlock never creates or extends a cloud session; cloud sync requires a valid server session. A forgotten PIN can be recovered by signing in with email again. Clearing site storage removes both the lock configuration and local recordings, so export important recordings first.

## Editing responsiveness

Typing changes are held in memory and saved after a 350 ms pause, with a two-second maximum delay during continuous typing. Pending edits flush when leaving a field or talk, creating/importing another talk, syncing, locking or logging out, and on page lifecycle events. Browser shutdown or crashes still cannot guarantee the final unsaved input.

Pane toggles, recording/library selection and verse selection update existing controls without recreating the editor. Tab switches replace only the editor body. Phone Home rows put the modified date below the title while retaining date sorting, checkboxes and labels.

## Library organization

My library lists talks by title and last modified, with reversible date sorting and search. Select rows to download a ZIP of notes and available audio, delete talks, or apply named colored labels. Archiving has been removed; previously archived talks appear on Home again. Label choices are saved per account on this device and do not sync between devices. Deleting a synced talk also removes its cloud copy; downloads fetch cloud-only audio before creating the ZIP.

## Device/offline behavior and phone limits

- Install from your browser's **Add to Home Screen / Install app** option after opening online. The app shell and a small starter passage are cached. No authenticated API response or signed audio URL is cached by the service worker.
- Offline Bible packages are public text and are shared within the device/browser. Talks are listed by the current account's ID, or in an explicitly separate device-only library. A device-only library is not automatically uploaded or migrated when signing in.
- Device audio/notes are stored in IndexedDB. They are not an encrypted vault; someone with access to the browser/device can inspect local storage. The last signed-in profile can reopen its local library offline; this does not authorize cloud access.
- Browser storage can be evicted. Request persistent storage from Offline translations, and export important notes/audio. Use **Keep audio on this device** after opening a cloud recording on another phone if you want offline playback there.
- Keep the app open while recording. Calls, screen locking, background suspension and browser crashes can interrupt capture. Periodic chunks allow best-effort recovery but cannot guarantee uninterrupted background recording or preservation of the final unsaved seconds. This is a web app, not a native background-audio service.
- Downloading a full translation makes many chapter requests and may take time/data. Cancelling keeps partial chapters; resuming reuses them. A partial package is never marked complete.
- Notes sync is explicit. New edits made while a sync is in flight remain local and are not overwritten; sync again for those edits. Concurrent cloud revisions produce a conflict instead of silently replacing another device's notes. No sharing, live collaboration, speaker diarization or AI-written sermon summaries are implemented.

## Verification

```bash
npm ci
npm test
npm run build
docker compose --env-file services/companion/.env.example -f services/companion/compose.yaml config --quiet
```

Python companion tests need only its lightweight web dependencies, without Whisper weights:

```bash
python -m venv .venv-tests
source .venv-tests/bin/activate
pip install fastapi httpx
python -m unittest discover -s tests -p 'test_companion.py'
```

Tests cover account-scoped cloud access, signed audio handoff, device persistence and chunk recovery, actual Bible fixture parsing, complete/partial offline downloads, the browser application's library/notes routes, auth and companion path/token/queue guards. They mock microphone/model behavior and remote services. A real phone microphone, a built Docker image, live Supabase migration, full archive installation and real Whisper inference must still be tested on the deployment. See [tests/MANUAL_TESTS.md](tests/MANUAL_TESTS.md).

## Primary sources

- [OpenAI Whisper](https://github.com/openai/whisper) — local inference and model requirements.
- [Free Use Bible API: getting started](https://bible.helloao.org/docs/guide/getting-started.html) and [downloads](https://bible.helloao.org/docs/guide/downloads.html).
- [Supabase signed uploads](https://supabase.com/docs/reference/javascript/storage-from-createsigneduploadurl) and [private signed downloads](https://supabase.com/docs/reference/javascript/storage-from-createsignedurl).
