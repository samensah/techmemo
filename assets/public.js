/* Public screens. Account requests go to the same-origin authentication function. */
(() => {
  'use strict';
  const main = document.querySelector('#main');
  const google = '<img class="google-g" src="assets/google-g.svg" width="20" height="20" alt="" aria-hidden="true">';
  function home(){return `<section class="public-hero"><div><span class="eyebrow">LISTEN. REFLECT. RETURN.</span><h1>Listen deeply.<br>Carry it <em>with you.</em></h1><p>Your sermons, your reflections, and Scripture.<br>One quiet place to record what matters and return to it.</p><div class="hero-actions"><a class="button primary" href="#register">Start your library</a><a class="button" href="workspace.html">Try on this device</a></div><span class="hero-caption">Made for your phone. Ready to read offline.</span></div><div class="public-preview"><div class="preview-title"><img src="assets/icon.svg" width="28" height="28" alt="">Your next sermon</div><div class="preview-wave" aria-hidden="true">${Array.from({length:24},(_,i)=>`<i style="height:${15+(i*17)%70}px"></i>`).join('')}</div><span class="preview-state">A little space to listen.</span><h3>Keep the words.<br>Make room for your thoughts.</h3><p>Record a talk, add your notes, and keep the passages that speak to you close by.</p><div class="preview-verse">“In the beginning was the Word…”<small>JOHN 1:1 · BSB</small></div></div></section><section id="product" class="public-features"><span class="eyebrow">A PERSONAL STUDY COMPANION</span><h2>From listening to living it out.</h2><div class="feature-cards"><article><span>Listen</span><h3>Be present. Keep the recording.</h3><p>Record sermons and talks from your phone, or import an audio file. Your recording saves to the device first.</p></article><article><span>Reflect</span><h3>Your thoughts, alongside the words.</h3><p>Take notes with timestamps and turn recordings into editable transcripts using a connected, self-hosted Whisper service.</p></article><article><span>Return</span><h3>Scripture, wherever you are.</h3><p>Read the Bible and download chosen translations to your phone for offline use. Keep important verses in your notes.</p></article></div></section><section class="public-closing"><h2>A library that grows with your faith.</h2><a class="button primary" href="#register">Create your account</a></section>`}
  function auth(mode){const register=mode==='register',reset=mode==='reset',resend=mode==='resend';return `<section class="auth-layout"><div class="auth-story"><span class="eyebrow">YOUR PERSONAL STUDY SPACE</span><h1>Keep the words.<br><em>Grow in the Word.</em></h1><p>Record the messages that matter. Write down what stays with you. Come back to Scripture, wherever you are.</p><div class="auth-quote">“In the beginning was the Word, and the Word was with God, and the Word was God.”<small>JOHN 1:1 · BEREAN STANDARD BIBLE</small></div></div><div class="auth-card"><h2>${register?'Create your library':resend?'Verify your email':reset?'Reset password':'Welcome back'}</h2>${!reset&&!resend?`<a class="button provider" href="/api/auth/start">${google}${register?'Sign up':'Log in'} with Google</a><div class="divider"><span>or use your email</span></div>`:''}<form data-mode="${mode}">${register?'<label for="name">Full name</label><input id="name" name="name" autocomplete="name" required maxlength="150" placeholder="Your full name">':''}<label for="email">Email address</label><input id="email" name="email" type="email" autocomplete="username" required placeholder="you@example.com">${!reset&&!resend?`<div class="password-label"><label for="password">Password</label></div><div class="password-field"><input id="password" name="password" type="password" autocomplete="${register?'new-password':'current-password'}" ${register?'minlength="12" maxlength="128"':''} required><button type="button" class="show-password" aria-label="Show password" aria-pressed="false">Show</button></div>${register?'<p class="field-help">Use at least 12 characters.</p>':''}`:''}<button class="button primary full" type="submit">${register?'Create account':resend?'Resend verification email':reset?'Request reset link':'Log in'}</button></form><p id="auth-status" role="status" aria-live="polite"></p><p class="switch-auth">${register?'Already have an account? <a href="#login">Log in</a>':resend||reset?'<a href="#login">Back to login</a>':'New to techBible? <a href="#register">Create an account</a>'}</p>${!resend&&!reset?'<p class="auth-secondary"><a href="#resend">Resend verification email</a></p>':''}<a class="device-link" href="workspace.html">Continue with a device library</a></div></section>`}
  function pricing(){return `<section class="public-features standalone"><span class="eyebrow">START WITH A LITTLE SPACE</span><h1>Your library, your way.</h1><p>techBible is currently a proof of concept. No paid plans or billing are enabled.</p><div class="feature-cards"><article><span>On your device</span><h3>Start listening.</h3><p>Record and import audio, take notes, and download Bible translations to this browser.</p><a class="button" href="workspace.html">Open device library</a></article><article><span>With an account</span><h3>Keep it connected.</h3><p>Sync talks and notes to private cloud storage when configured, then open them on another device.</p><a class="button primary" href="#register">Create an account</a></article><article><span>On your server</span><h3>Make it your own.</h3><p>Connect the companion Docker service for local Whisper transcription and a full Bible API mirror.</p><a class="button" href="#resources">Learn about setup</a></article></div></section>`}
  function resources(){return `<section class="public-features standalone"><span class="eyebrow">A HELPING HAND</span><h1>Make yourself at home.</h1><div class="help-list"><details open><summary>How do I record a sermon?</summary><p>Open your library, create a new talk, and select Record. Allow microphone access. Keep the page open while recording; a phone call or locked screen can interrupt capture. Finish to save the audio on your device.</p></details><details><summary>Can I use it offline?</summary><p>Open the app online once and use Offline translations to download the versions you want. The app shell, saved device recordings, notes and downloaded Scripture work offline. Browsers may clear stored data, so export important recordings.</p></details><details><summary>How does transcription work?</summary><p>Connect the self-hosted Whisper companion service, sync your recording, then choose Transcribe with Whisper. Model weights run on your computer/server. Audio is transferred to that machine rather than OpenAI’s hosted API. Review transcripts against the audio.</p></details><details><summary>Where are my recordings stored?</summary><p>Recordings start in this browser’s device storage. Sync explicitly backs them up to your private cloud library if configured. Signing in does not automatically upload recordings or move a device-only library to your account.</p></details><details><summary>How do I use it on my phone?</summary><p>Visit over HTTPS, then choose Add to Home Screen or Install app in your browser. Microphone and offline-storage support vary by browser. An audio import option is available when live recording is not supported.</p></details><details><summary>Where does the Bible text come from?</summary><p>The Free Use Bible API provides the text. Every translation includes its license link in the reader and download list. The full server archive and device downloads are separate: your phone only downloads translations you select.</p><a href="https://bible.helloao.org/docs/guide/getting-started.html" target="_blank" rel="noopener noreferrer">Bible data documentation</a></details></div></section>`}
  function render() {
    // Default Supabase confirmation emails return an implicit-flow fragment.
    // Discard provider tokens immediately; only password login can create our app session.
    const confirmation = new URLSearchParams(location.hash.slice(1));
    if (confirmation.has('access_token') || confirmation.has('refresh_token')) {
      history.replaceState(null, '', '/?email_confirmation=returned#login');
    } else if (confirmation.has('error') || confirmation.has('error_code')) {
      history.replaceState(null, '', '/?email_error=verification#login');
    }
    const route = location.hash.slice(1) || 'home';
    main.innerHTML = ['login','register','sso','reset','resend'].includes(route) ? auth(route) : route==='pricing' ? pricing() : route==='resources' ? resources() : home();
    document.title = `techBible | ${({login:'Log in',register:'Create your account',sso:'Work single sign-on',reset:'Reset password',resend:'Resend verification email',pricing:'Pricing',resources:'Help & Resources'})[route] || 'Record, reflect, read'}`;
    document.querySelectorAll('nav a').forEach(a => { if (a.hash === `#${route}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.querySelector('#navigation').classList.remove('open');
    document.querySelector('.menu-toggle').setAttribute('aria-expanded','false');
    const authError = new URLSearchParams(location.search).get('auth_error');
    const status = document.querySelector('#auth-status');
    if (status && authError) status.textContent = ({not_configured:'Google sign-in needs Google Cloud and Vercel configuration. You can still explore the demo.',cancelled:'Google sign-in was cancelled. Please try again.',failed:'Google sign-in could not be completed. Please try again.'})[authError] || 'Google sign-in could not be completed.';
    const params = new URLSearchParams(location.search);
    if (status && params.has('email_confirmation')) status.textContent = 'Your confirmation link has been processed. Log in with your email address and password to continue.';
    if (status && params.has('email_verified')) status.textContent = 'Your email is verified. Log in with your email address and password.';
    if (status && params.has('email_error')) status.textContent = 'This verification link is invalid or has expired. Request a new verification email.';
    if (route === 'product') document.querySelector('#product').scrollIntoView(); else window.scrollTo(0,0);
  }
  document.querySelector('.menu-toggle').addEventListener('click', e => { const open = document.querySelector('#navigation').classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', String(open)); });
  main.addEventListener('click', e => {
    const toggle = e.target.closest('.show-password');
    if(toggle) {const input = document.querySelector('#password'), show = input.type === 'password'; input.type = show ? 'text' : 'password'; toggle.textContent = show ? 'Hide' : 'Show'; toggle.setAttribute('aria-label', `${show ? 'Hide' : 'Show'} password`); toggle.setAttribute('aria-pressed', String(show));}
  });
  main.addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.target, mode = form.dataset.mode, status = document.querySelector('#auth-status');
    if (mode === 'sso' || mode === 'reset') {
      status.textContent = mode === 'sso' ? 'Work SSO requires your organization’s identity provider to be configured.' : 'Password reset is not connected yet. No email was sent.';
      return;
    }
    if (location.protocol === 'file:') { status.textContent = 'Open the deployed techBible website to create an account or log in.'; return; }
    const button = form.querySelector('[type="submit"]');
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = mode === 'register' ? 'Creating your account…' : mode === 'resend' ? 'Requesting verification email…' : 'Logging in…';
    const values = new FormData(form);
    const payload = { email: values.get('email') };
    if (mode !== 'resend') payload.password = values.get('password');
    if (mode === 'register') payload.name = values.get('name');
    try {
      const response = await fetch(`/api/auth/${mode === 'register' ? 'signup' : mode}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify(payload), signal: AbortSignal.timeout(15000)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'The account service is unavailable. Please try again.');
      if (mode === 'login') { location.assign('/workspace.html'); return; }
      status.textContent = result.message || 'Check your inbox for the verification email.';
      form.reset();
    } catch (error) { status.textContent = error.name === 'TimeoutError' ? 'The request timed out. Please try again shortly.' : error.message; }
    finally { button.disabled = false; const password = form.querySelector('[name="password"]'); if (password) password.value = ''; }
  });
  window.addEventListener('hashchange', render);
  render();
})();
