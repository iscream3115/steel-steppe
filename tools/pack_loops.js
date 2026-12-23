// make_loops.py 가 만든 wav 들을 Chrome/Edge 로 opus 압축해 js/loops.js 로 묶는다.
// 사용:  node tools/pack_loops.js <wav 폴더>      (실시간 녹음이라 가장 긴 소리만큼 걸린다)
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const dir = process.argv[2], files = fs.readdirSync(dir).filter(f => f.endsWith('.wav')), out = {};
const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync), prof = fs.mkdtempSync(path.join(os.tmpdir(), 'loops-'));
const page = `<script>(async()=>{await Promise.all(${JSON.stringify(files)}.map(async f=>{const c=new AudioContext({sampleRate:48000});await c.resume();const b=await c.decodeAudioData(await(await fetch('/w/'+f)).arrayBuffer()),d=new MediaStreamAudioDestinationNode(c,{channelCount:b.numberOfChannels}),s=c.createBufferSource();s.buffer=b;s.connect(d);const r=new MediaRecorder(d.stream,{mimeType:'audio/webm;codecs=opus',audioBitsPerSecond:b.numberOfChannels>1?112000:80000}),q=[];r.ondataavailable=e=>q.push(e.data);const end=new Promise(k=>r.onstop=k);r.start();s.start(c.currentTime+.4);s.onended=()=>setTimeout(()=>r.stop(),400);await end;await fetch('/r/'+f,{method:'POST',body:new Blob(q)})}));await fetch('/done')})().catch(e=>fetch('/err?'+encodeURIComponent(e)))</script>`;
let p; const stop = c => { p.kill(); srv.close(); setTimeout(() => process.exit(c), 300); };
const srv = http.createServer((q, r) => {
  const f = path.basename(q.url);
  if (q.url.startsWith('/w/') && files.includes(f)) r.end(fs.readFileSync(path.join(dir, f)));
  else if (q.url.startsWith('/r/')) { const L = []; q.on('data', d => L.push(d)); q.on('end', () => { const b = Buffer.concat(L); out[f.replace('.wav', '')] = b.toString('base64'); console.log(f, (b.length / 1024).toFixed(0) + ' KB'); r.end(); }); }
  else if (q.url === '/done') { r.end(); const o = path.join(__dirname, '../js/loops.js'); fs.writeFileSync(o, '// tools/pack_loops.js 가 만드는 파일. 엔진음과 배경음 (opus)\nwindow.LOOPS = ' + JSON.stringify(Object.fromEntries(Object.entries(out).sort())) + ';\n'); console.log(Object.keys(out).length + '종 →', (fs.statSync(o).size / 1e6).toFixed(1) + ' MB'); stop(0); }
  else if (q.url.startsWith('/err')) { console.error(decodeURIComponent(q.url)); r.end(); stop(1); }
  else { r.setHeader('content-type', 'text/html'); r.end(q.url === '/' ? page : ''); }
}).listen(0, '127.0.0.1', () => { p = spawn(exe, ['--headless=new', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--user-data-dir=' + prof, 'http://127.0.0.1:' + srv.address().port + '/'], { stdio: 'ignore' }); });
setTimeout(() => { console.error('시간 초과'); stop(1); }, 90000);
