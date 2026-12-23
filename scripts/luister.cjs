// Schrijft op wat de spraakherkenning (Parakeet, lokaal) in een opname hoort: node scripts/luister.cjs lijst.txt of losse bestanden.
// PRE=zin.mp3 zet er eerst een Spaanse zin voor, zodat een los woord als Spaans wordt verstaan (uitkomst in p; t is zonder die zin).
const fs=require('fs'),cp=require('child_process'),os=require('os'),H=os.homedir()+'/.cache/hyperframes';
const so=require(H+'/optional/sherpa-onnx-node@1.13.8-win32-x64/node_modules/sherpa-onnx-node');
const M=H+'/parakeet/parakeet-tdt-0.6b-v3-int8/';
const r=new so.OfflineRecognizer({featConfig:{sampleRate:16000,featureDim:80},modelConfig:{transducer:{encoder:M+'encoder.int8.onnx',decoder:M+'decoder.int8.onnx',joiner:M+'joiner.int8.onnx'},tokens:M+'tokens.txt',numThreads:+(process.env.T||6),provider:'cpu',modelType:'nemo_transducer'}});
const dec=f=>{const b=cp.execFileSync('ffmpeg',['-loglevel','error','-i',f,'-f','f32le','-ar','16000','-ac','1','-'],{maxBuffer:1e8});return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))};
const pre=process.env.PRE?dec(process.env.PRE):null;
let fl=process.argv.slice(2);if(fl.length==1&&fl[0].endsWith('.txt'))fl=fs.readFileSync(fl[0],'utf8').split(/\r?\n/).filter(Boolean);
const hoor=a=>{const s=r.createStream();s.acceptWaveform({sampleRate:16000,samples:a});r.decode(s);return r.getResult(s).text};
for(const f of fl){
  const a=dec(f),uit={f:f.split(/[\\/]/).pop(),t:hoor(a)};
  if(pre){const c=new Float32Array(pre.length+4000+a.length);c.set(pre);c.set(a,pre.length+4000);uit.p=hoor(c)}
  console.log(JSON.stringify(uit));
}
