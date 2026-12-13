import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedDB} from 'fake-indexeddb';
import * as device from '../assets/device.mjs';
import {setupPin,verifyPin,lockConfig,rememberedProfile,isUnlocked,clearTicket,verifyAssertion,encode,rawSignature} from '../assets/device-lock.mjs';
globalThis.indexedDB=indexedDB;
const tickets=new Map();globalThis.sessionStorage={getItem:k=>tickets.get(k),setItem:(k,v)=>tickets.set(k,v),removeItem:k=>tickets.delete(k)};

test('device PIN enrollment, wrong-attempt lockout and unlock preserve local account isolation',async()=>{
 const profile={id:'pin-alice',name:'Alice',email:'alice@example.com'};
 await assert.rejects(setupPin(profile,'12345','12345'),/six-digit/);
 await assert.rejects(setupPin(profile,'123456','654321'),/do not match/);
 await assert.rejects(setupPin({...profile,id:'device'},'123456','123456'),/Sign in/);
 await setupPin(profile,'483921','483921');
 const config=await lockConfig(profile.id);assert(!JSON.stringify(config).includes('483921'));assert.equal((await rememberedProfile()).id,profile.id);
 clearTicket(profile.id);assert.equal(isUnlocked(profile.id),false);
 for(let i=0;i<5;i++)await assert.rejects(verifyPin(profile.id,'000000'),/Incorrect PIN|Too many/);
 await assert.rejects(verifyPin(profile.id,'483921'),/Try again/);
 const locked=await lockConfig(profile.id);locked.blockedUntil=Date.now()-1;await device.put('kv',locked,`device-lock:${profile.id}`);
 assert(await verifyPin(profile.id,'483921'));assert(isUnlocked(profile.id));assert(!isUnlocked('pin-bob'));
 assert.equal((await lockConfig(profile.id)).attempts,0);
});
function derSignature(raw){const integer=data=>{let offset=0;while(offset<data.length-1&&data[offset]===0)offset++;let part=data.slice(offset);if(part[0]&128)part=Uint8Array.from([0,...part]);return Uint8Array.from([2,part.length,...part]);};const r=integer(raw.slice(0,32)),s=integer(raw.slice(32));return Uint8Array.from([48,r.length+s.length,...r,...s]);}
test('phone unlock verifies the signature, challenge, origin, RP and user verification',async()=>{
 const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const challenge=crypto.getRandomValues(new Uint8Array(32)),rawId=new Uint8Array([1,2,3]);
 const credential={id:encode(rawId),publicKey:encode(await crypto.subtle.exportKey('spki',keys.publicKey))};
 const client=new TextEncoder().encode(JSON.stringify({type:'webauthn.get',challenge:encode(challenge),origin:'https://notes.example'}));
 const auth=new Uint8Array(37);auth.set(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('notes.example'))));auth[32]=5;
 const signed=new Uint8Array(69);signed.set(auth);signed.set(new Uint8Array(await crypto.subtle.digest('SHA-256',client)),37);
 const signature=new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},keys.privateKey,signed));
 assert.deepEqual(rawSignature(derSignature(signature)),signature);
 const assertion={rawId,response:{clientDataJSON:client,authenticatorData:auth,signature:derSignature(signature)}};
 const site={origin:'https://notes.example',hostname:'notes.example'};
 assert(await verifyAssertion(assertion,credential,challenge,site));
 await assert.rejects(verifyAssertion(assertion,credential,new Uint8Array(32),site),/verification failed/);
 await assert.rejects(verifyAssertion(assertion,credential,challenge,{...site,origin:'https://wrong.example'}),/verification failed/);
 auth[32]=1;await assert.rejects(verifyAssertion(assertion,credential,challenge,site),/requires verification/);auth[32]=5;
 const corrupted=derSignature(signature);corrupted[corrupted.length-1]^=1;
 await assert.rejects(verifyAssertion({...assertion,response:{...assertion.response,signature:corrupted}},credential,challenge,site),/signature could not/);
});

test('phone unlock can be enrolled after account sign-in without creating a PIN',async()=>{
 const {enrollPhoneUnlock}=await import('../assets/device-lock.mjs');
 const keys=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const publicKey=await crypto.subtle.exportKey('spki',keys.publicKey);
 globalThis.isSecureContext=true;globalThis.location={hostname:'notes.example',origin:'https://notes.example'};
 globalThis.PublicKeyCredential=class{static async isUserVerifyingPlatformAuthenticatorAvailable(){return true}};
 Object.defineProperty(globalThis,'navigator',{configurable:true,value:{credentials:{create:async options=>{assert.equal(options.publicKey.authenticatorSelection.userVerification,'required');return {rawId:new Uint8Array([4,5,6]),response:{getPublicKey:()=>publicKey}};}}}});
 const profile={id:'phone-only',name:'Alice',email:'alice@example.com'};
 await enrollPhoneUnlock(profile);
 const config=await lockConfig(profile.id);assert(config.credential);assert.equal(config.digest,undefined);assert.equal((await rememberedProfile()).id,profile.id);
 await assert.rejects(verifyPin(profile.id,'123456'),/Use phone unlock/);
});
