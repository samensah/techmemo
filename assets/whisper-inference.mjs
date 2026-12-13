export const WHISPER_PROTOCOL='whisper-local-v2';
export function audioSignal(samples){
 if(!(samples instanceof Float32Array)||!samples.length)throw new Error('No decoded audio reached Whisper. Reload the app and retry.');
 let peak=0,sum=0;for(const sample of samples){if(!Number.isFinite(sample))throw new Error('Decoded audio contains invalid samples.');peak=Math.max(peak,Math.abs(sample));sum+=sample*sample;}
 if(peak===0)throw new Error('The audio decoder produced silent samples even though a recording exists. Try importing an exported copy of this recording.');
 return {seconds:samples.length/16000,peak,rms:Math.sqrt(sum/samples.length)};
}
export function recognizedText(result){
 if(Array.isArray(result))return result.map(recognizedText).filter(Boolean).join(' ').trim();
 const text=typeof result?.text==='string'?result.text.trim():'';
 return text||(result?.chunks||[]).map(chunk=>chunk.text||'').join('').trim();
}
export async function transcribeAudio(transcriber,samples,onProgress=()=>{}){
 audioSignal(samples);
 // Short recordings need no overlap/chunk reconstruction.
 const options=samples.length<=30*16000?{chunk_length_s:0}:{chunk_length_s:30,stride_length_s:5};
 let result=await transcriber(samples,{...options,return_timestamps:true});
 let text=recognizedText(result);
 if(!text){
  onProgress('Retrying speech recognition without timestamps…');
  result=await transcriber(samples,{...options,return_timestamps:false});
  text=recognizedText(result);
 }
 if(!text)throw new Error('Whisper did not recognize any speech. Your previous transcript is unchanged. Play the recording to check that speech is audible; the current model recognizes English.');
 return {text,chunks:Array.isArray(result)?result.flatMap(r=>r.chunks||[]):result.chunks||[]};
}
