import * as device from './device.mjs';
const encoder=new TextEncoder();
const keyFor=id=>`device-lock:${id}`;
const bytes=value=>new Uint8Array(value);
const equal=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
export const encode=value=>btoa(String.fromCharCode(...bytes(value))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export const decode=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
export async function pinDigest(pin,salt){
 const key=await crypto.subtle.importKey('raw',encoder.encode(pin),'PBKDF2',false,['deriveBits']);
 return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},key,256));
}
export const lockConfig=id=>device.get('kv',keyFor(id));
export async function rememberedProfile(){return device.get('kv','quick-unlock-profile');}
export function clearTicket(id){globalThis.sessionStorage?.removeItem(`takeNotes-unlock:${id}`);}
export function isUnlocked(id){return Number(globalThis.sessionStorage?.getItem(`takeNotes-unlock:${id}`)||0)>Date.now();}
export function unlockTicket(id){globalThis.sessionStorage?.setItem(`takeNotes-unlock:${id}`,String(Date.now()+15*60*1000));}
export async function setupPin(profile,pin,confirmation){
 if(profile.id==='device')throw new Error('Sign in with your email first.');
 if(!/^\d{6}$/.test(pin))throw new Error('Choose a six-digit PIN.');
 if(pin!==confirmation)throw new Error('The PINs do not match.');
 const salt=crypto.getRandomValues(new Uint8Array(16)),previous=await lockConfig(profile.id);
 await device.put('kv',{salt:encode(salt),digest:encode(await pinDigest(pin,salt)),attempts:0,blockedUntil:0,credential:previous?.credential||null},keyFor(profile.id));
 await device.put('kv',profile,'quick-unlock-profile');unlockTicket(profile.id);
}
export async function verifyPin(id,pin){
 const config=await lockConfig(id);if(!config?.digest)throw new Error('Use phone unlock, or sign in with email to set up your device PIN.');
 if(config.blockedUntil>Date.now())throw new Error(`Try again in ${Math.ceil((config.blockedUntil-Date.now())/1000)} seconds.`);
 const valid=/^\d{6}$/.test(pin)&&equal(await pinDigest(pin,decode(config.salt)),decode(config.digest));
 if(!valid){config.attempts=(config.attempts||0)+1;if(config.attempts>=5){config.blockedUntil=Date.now()+Math.min(15*60,60*2**Math.floor((config.attempts-5)/5))*1000;}await device.put('kv',config,keyFor(id));throw new Error(config.blockedUntil>Date.now()?`Too many attempts. Try again in ${Math.ceil((config.blockedUntil-Date.now())/1000)} seconds.`:'Incorrect PIN.');}
 config.attempts=0;config.blockedUntil=0;await device.put('kv',config,keyFor(id));unlockTicket(id);return true;
}
export async function phoneUnlockSupported(){return !!(globalThis.isSecureContext&&globalThis.PublicKeyCredential&&typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable==='function'&&navigator.credentials&&await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable().catch(()=>false));}
export async function enrollPhoneUnlock(profile){
 if(!await phoneUnlockSupported())throw new Error('Phone unlock is not available in this browser. Use your PIN.');
 if(profile.id==='device')throw new Error('Sign in with your email first.');
 const config=await lockConfig(profile.id)||{attempts:0,blockedUntil:0,credential:null};
 const challenge=crypto.getRandomValues(new Uint8Array(32));
 const credential=await navigator.credentials.create({publicKey:{challenge,rp:{name:'takeNotes',id:location.hostname},user:{id:new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(profile.id))),name:profile.email,displayName:profile.name},pubKeyCredParams:[{type:'public-key',alg:-7}],authenticatorSelection:{authenticatorAttachment:'platform',residentKey:'discouraged',userVerification:'required'},attestation:'none',timeout:60000}});
 const publicKey=credential?.response.getPublicKey?.();
 if(!publicKey)throw new Error('This browser cannot save phone unlock. Use your PIN.');
 await crypto.subtle.importKey('spki',publicKey,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 config.credential={id:encode(credential.rawId),publicKey:encode(publicKey)};await device.put('kv',config,keyFor(profile.id));await device.put('kv',profile,'quick-unlock-profile');unlockTicket(profile.id);
}
// WebAuthn ES256 signatures use ASN.1 DER; WebCrypto expects fixed-width r || s.
export function rawSignature(signature){
 const data=bytes(signature);if(data[0]!==0x30||data[1]!==data.length-2||data[2]!==2)throw new Error('Invalid phone unlock signature.');
 let offset=3;const r=data.slice(offset+1,offset+1+data[offset]);offset+=1+data[offset];if(data[offset++]!==2)throw new Error('Invalid phone unlock signature.');const length=data[offset++],s=data.slice(offset,offset+length);
 const trim=n=>n.length===33&&n[0]===0?n.slice(1):n;
 const rr=trim(r),ss=trim(s);if(rr.length>32||ss.length>32||offset+length!==data.length)throw new Error('Invalid phone unlock signature.');
 const raw=new Uint8Array(64);raw.set(rr,32-rr.length);raw.set(ss,64-ss.length);return raw;
}
export async function verifyAssertion(assertion,credential,challenge,{origin=location.origin,hostname=location.hostname}={}){
 if(!assertion||!equal(bytes(assertion.rawId),decode(credential.id)))throw new Error('This phone credential does not match.');
 const clientBytes=bytes(assertion.response.clientDataJSON),client=JSON.parse(new TextDecoder().decode(clientBytes)),auth=bytes(assertion.response.authenticatorData);
 if(client.type!=='webauthn.get'||client.challenge!==encode(challenge)||client.origin!==origin||client.crossOrigin===true)throw new Error('Phone unlock verification failed.');
 if(auth.length<37||!equal(auth.slice(0,32),new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(hostname))))||(auth[32]&5)!==5)throw new Error('Phone unlock requires verification on this device.');
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',clientBytes)),signed=new Uint8Array(auth.length+hash.length);signed.set(auth);signed.set(hash,auth.length);
 const key=await crypto.subtle.importKey('spki',decode(credential.publicKey),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
 if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,rawSignature(assertion.response.signature),signed))throw new Error('Phone unlock signature could not be verified.');
 return true;
}
export async function unlockWithPhone(id){
 const config=await lockConfig(id);if(!config?.credential)throw new Error('Enable phone unlock in Settings first.');
 const challenge=crypto.getRandomValues(new Uint8Array(32));
 const assertion=await navigator.credentials.get({publicKey:{challenge,rpId:location.hostname,allowCredentials:[{id:decode(config.credential.id),type:'public-key'}],userVerification:'required',timeout:60000}});
 await verifyAssertion(assertion,config.credential,challenge);unlockTicket(id);
}
export async function unlockView(container,profile){
 const config=await lockConfig(profile.id);if(!config)return;
 container.innerHTML='<div class="device-unlock-card"><h1 class="take-notes-wordmark">take<span>Notes</span></h1><form id="device-unlock-form"><label for="unlock-pin">Device PIN</label><input id="unlock-pin" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off" required aria-label="Six-digit PIN"><button class="button primary full" type="submit">Unlock</button></form><button class="button full" id="phone-unlock" type="button" hidden>Use phone unlock</button><p id="unlock-status" role="status" aria-live="polite"></p><a href="/?email_unlock=1#login">Use email instead</a></div>';
 const form=container.querySelector('#device-unlock-form');form.hidden=!config.digest;
 const phone=container.querySelector('#phone-unlock');phone.hidden=!config.credential||!await phoneUnlockSupported();
 return new Promise(resolve=>{
  let busy=false;
  const attempt=async run=>{if(busy)return;busy=true;const button=container.querySelector('[type="submit"]');button.disabled=true;phone.disabled=true;try{await run();resolve();}catch(error){container.querySelector('#unlock-status').textContent=error.name==='NotAllowedError'?'Phone unlock cancelled. Try again or use your PIN.':error.message;}finally{busy=false;button.disabled=false;phone.disabled=false;container.querySelector('#unlock-pin').value='';}};
  container.querySelector('form').addEventListener('submit',event=>{event.preventDefault();event.stopPropagation();attempt(()=>verifyPin(profile.id,container.querySelector('#unlock-pin').value));});
  phone.addEventListener('click',()=>attempt(()=>unlockWithPhone(profile.id)));
 });
}
