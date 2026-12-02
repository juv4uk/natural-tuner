export interface PcmAudioRecorderOptions {
  maxDurationMs?: number;
  bufferSize?: number;
  workletModuleUrl?: string;
}
export type PcmCaptureBackend = 'audio-worklet' | 'script-processor';
const DEFAULT_MAX_DURATION_MS=15_000, DEFAULT_BUFFER_SIZE=4_096;
const WORKLET_PROCESSOR_NAME='natural-tuner-pcm-capture', WORKLET_CHUNK_SIZE=4_096;
const workletModules=new WeakMap<AudioContext,Map<string,Promise<void>>>();
function loadWorkletModule(context:AudioContext,url:string):Promise<void>{
  if(!context.audioWorklet)return Promise.reject(new Error('AudioWorklet недоступний у цьому контексті.'));
  let modules=workletModules.get(context);
  if(!modules){modules=new Map<string,Promise<void>>();workletModules.set(context,modules);}
  const cached=modules.get(url);if(cached)return cached;
  const loading=context.audioWorklet.addModule(url).catch((error:unknown)=>{modules?.delete(url);throw error;});
  modules.set(url,loading);return loading;
}
/** Кодує моно PCM у стандартний 16-bit little-endian RIFF/WAVE. */
export function encodeMonoPcm16Wav(samples:Float32Array,sampleRate:number):Blob{
  if(!Number.isSafeInteger(sampleRate)||sampleRate<8_000||sampleRate>384_000)throw new RangeError('Sample rate must be an integer from 8000 to 384000 Hz.');
  if(samples.length===0)throw new RangeError('At least one PCM sample is required.');
  const bytesPerSample=2,dataBytes=samples.length*bytesPerSample,buffer=new ArrayBuffer(44+dataBytes),view=new DataView(buffer);
  const writeText=(offset:number,value:string):void=>{for(let i=0;i<value.length;i+=1)view.setUint8(offset+i,value.charCodeAt(i));};
  writeText(0,'RIFF');view.setUint32(4,36+dataBytes,true);writeText(8,'WAVE');writeText(12,'fmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,sampleRate,true);
  view.setUint32(28,sampleRate*bytesPerSample,true);view.setUint16(32,bytesPerSample,true);view.setUint16(34,16,true);
  writeText(36,'data');view.setUint32(40,dataBytes,true);
  for(let i=0;i<samples.length;i+=1){const sample=Number.isFinite(samples[i])?samples[i]!:0;const clipped=Math.max(-1,Math.min(1,sample));const pcm=clipped<0?Math.round(clipped*0x8000):Math.round(clipped*0x7fff);view.setInt16(44+i*2,pcm,true);}
  return new Blob([buffer],{type:'audio/wav'});
}
/** Основний backend — AudioWorklet; ScriptProcessorNode лишається резервом сумісності. */
export class PcmAudioRecorder{
  private readonly maxSamples:number;
  private readonly bufferSize:number;
  private readonly workletModuleUrl?:string;
  private processor:ScriptProcessorNode|null=null;
  private workletNode:AudioWorkletNode|null=null;
  private silentOutput:GainNode|null=null;
  private chunks:Float32Array[]=[];
  private capturedSamples=0;
  private recording=false;
  private workletStopped=false;
  private resolveWorkletStop:(()=>void)|null=null;
  private captureBackend:PcmCaptureBackend|null=null;
  private fallbackMessage:string|null=null;
  constructor(private readonly context:AudioContext,private readonly source:MediaStreamAudioSourceNode,options:PcmAudioRecorderOptions={}){
    const maxDurationMs=options.maxDurationMs??DEFAULT_MAX_DURATION_MS;this.bufferSize=options.bufferSize??DEFAULT_BUFFER_SIZE;this.workletModuleUrl=options.workletModuleUrl;
    if(!Number.isFinite(maxDurationMs)||maxDurationMs<=0||maxDurationMs>60_000)throw new RangeError('Maximum audio duration must be from 1 to 60000 milliseconds.');
    if(!Number.isSafeInteger(this.bufferSize)||this.bufferSize<256||this.bufferSize>16_384||(this.bufferSize&(this.bufferSize-1))!==0)throw new RangeError('Audio buffer size must be a power of two from 256 to 16384.');
    this.maxSamples=Math.floor(context.sampleRate*maxDurationMs/1000);
  }
  get sampleRate():number{return this.context.sampleRate;}
  get durationMs():number{return this.capturedSamples/this.context.sampleRate*1000;}
  get isRecording():boolean{return this.recording;}
  get backend():PcmCaptureBackend|null{return this.captureBackend;}
  get fallbackReason():string|null{return this.fallbackMessage;}
  async start():Promise<void>{
    if(this.recording)throw new Error('Audio capture is already running.');
    if(this.context.state!=='running')throw new Error('AudioContext must be running before audio capture starts.');
    this.chunks=[];this.capturedSamples=0;this.workletStopped=false;this.fallbackMessage=null;this.captureBackend=null;
    try{
      if(!this.workletModuleUrl||typeof AudioWorkletNode==='undefined')throw new Error('AudioWorkletNode або URL модуля не підтримується.');
      await loadWorkletModule(this.context,this.workletModuleUrl);this.startWorklet();this.captureBackend='audio-worklet';return;
    }catch(error){this.cleanupWorklet();this.fallbackMessage=error instanceof Error?error.message:'AudioWorklet недоступний.';}
    this.startScriptProcessor();this.captureBackend='script-processor';
  }
  private startWorklet():void{
    const node=new AudioWorkletNode(this.context,WORKLET_PROCESSOR_NAME,{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit',channelInterpretation:'speakers',processorOptions:{maxSamples:this.maxSamples,chunkSize:WORKLET_CHUNK_SIZE}});
    const silentOutput=this.context.createGain();silentOutput.gain.value=0;
    node.port.onmessage=(event:MessageEvent<unknown>):void=>{
      if(typeof event.data!=='object'||event.data===null)return;
      const message=event.data as {type?:unknown;samples?:unknown};
      if(message.type==='chunk'){
        const samples=message.samples instanceof ArrayBuffer?new Float32Array(message.samples):message.samples instanceof Float32Array?message.samples:null;
        if(samples&&samples.length>0){this.chunks.push(samples);this.capturedSamples+=samples.length;}
      }else if(message.type==='stopped'){this.workletStopped=true;this.resolveWorkletStop?.();this.resolveWorkletStop=null;}
    };
    node.onprocessorerror=():void=>{this.workletStopped=true;this.resolveWorkletStop?.();this.resolveWorkletStop=null;};
    this.workletNode=node;this.silentOutput=silentOutput;this.recording=true;
    try{this.source.connect(node);node.connect(silentOutput);silentOutput.connect(this.context.destination);}
    catch(error){this.recording=false;this.cleanupWorklet();throw error;}
  }
  private startScriptProcessor():void{
    if(typeof this.context.createScriptProcessor!=='function')throw new Error('AudioWorklet не запустився, а ScriptProcessor fallback відсутній.');
    const processor=this.context.createScriptProcessor(this.bufferSize,2,1),silentOutput=this.context.createGain();silentOutput.gain.value=0;
    processor.onaudioprocess=(event:AudioProcessingEvent):void=>{
      if(!this.recording)return;
      const input=event.inputBuffer,channels=input.numberOfChannels,remaining=this.maxSamples-this.capturedSamples;
      if(channels<1||remaining<=0)return;
      const frameCount=Math.min(input.length,remaining),mono=new Float32Array(frameCount);
      const channelData=Array.from({length:channels},(_,channel)=>input.getChannelData(channel));
      for(let frame=0;frame<frameCount;frame+=1){let sum=0;for(const channel of channelData)sum+=channel[frame]??0;mono[frame]=sum/channels;}
      this.chunks.push(mono);this.capturedSamples+=frameCount;
    };
    this.processor=processor;this.silentOutput=silentOutput;this.recording=true;
    try{this.source.connect(processor);processor.connect(silentOutput);silentOutput.connect(this.context.destination);}
    catch(error){this.recording=false;processor.onaudioprocess=null;try{this.source.disconnect(processor);}catch{/* cleanup */}try{processor.disconnect();}catch{/* cleanup */}try{silentOutput.disconnect();}catch{/* cleanup */}this.processor=null;this.silentOutput=null;throw error;}
  }
  private cleanupWorklet():void{
    const node=this.workletNode,silentOutput=this.silentOutput;
    if(node){node.port.onmessage=null;node.onprocessorerror=null;try{this.source.disconnect(node);}catch{/* cleanup */}try{node.disconnect();}catch{/* cleanup */}}
    if(silentOutput){try{silentOutput.disconnect();}catch{/* cleanup */}}
    this.workletNode=null;this.silentOutput=null;this.resolveWorkletStop=null;
  }
  private buildWav():Blob|null{
    if(this.capturedSamples===0){this.chunks=[];return null;}
    const samples=new Float32Array(this.capturedSamples);let offset=0;
    for(const chunk of this.chunks){samples.set(chunk,offset);offset+=chunk.length;}
    this.chunks=[];return encodeMonoPcm16Wav(samples,this.context.sampleRate);
  }
  /** Зупиняє запис, очікує останній worklet-блок і повертає WAV. */
  async stop():Promise<Blob|null>{
    if(!this.recording)return null;this.recording=false;
    if(this.workletNode){
      const node=this.workletNode;
      if(!this.workletStopped)await new Promise<void>(resolve=>{this.resolveWorkletStop=resolve;node.port.postMessage({type:'stop'});});
      this.cleanupWorklet();this.captureBackend='audio-worklet';return this.buildWav();
    }
    if(this.processor){this.processor.onaudioprocess=null;try{this.source.disconnect(this.processor);}catch{/* mic may already be disconnected */}try{this.processor.disconnect();}catch{/* cleanup */}this.processor=null;}
    if(this.silentOutput){try{this.silentOutput.disconnect();}catch{/* cleanup */}this.silentOutput=null;}
    return this.buildWav();
  }
}
