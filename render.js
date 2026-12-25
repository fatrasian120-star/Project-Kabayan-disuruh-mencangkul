// node render.js plan | stills 1,5.5 out/ | frames 0 100 out/ | sfx sfx.wav
const fs = require('fs'), path = require('path'), http = require('http'), cp = require('child_process');
const FPS = 30, WEB = path.join(__dirname, 'web'), DUR = 56.0;
function envelope() {   // kekerasan suara per frame untuk gerak mulut
  const au = ['narasi.mp3', 'narasi.wav'].map(f => path.join(__dirname, f)).find(fs.existsSync);
  if (!au) throw new Error('File narasi.mp3 / narasi.wav tidak ada');
  const raw = cp.execFileSync('ffmpeg', ['-v', 'error', '-i', au, '-ac', '1', '-ar', '24000', '-f', 's16le', '-'], {maxBuffer: 1 << 26});
  const env = []; for (let f = 0; f < DUR * FPS; f++) { let s = 0, n = 0; for (let i = f * (24000 / FPS); i < (f + 1) * (24000 / FPS) && i * 2 + 1 < raw.length; i++, n++) s += (raw.readInt16LE(i * 2) / 32768) ** 2; env.push(n ? Math.sqrt(s / n) : 0); }
  const top = [...env].sort((a, b) => a - b)[Math.floor(env.length * .95)] || 1;
  return env.map(v => +Math.min(1, v / top).toFixed(3));
}
async function main() {
  const [mode, ...rest] = process.argv.slice(2), frames = Math.round(DUR * FPS);
  if (mode === 'plan') { console.log(JSON.stringify({frames, duration: DUR})); return; }
  if (mode === 'sfx') { require('./sfx.js')(DUR, rest[0]); return; }
  const env = envelope(), {chromium} = require('playwright');
  const MIME = {'.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png'};
  const srv = http.createServer((q, r) => {
    const f = path.join(WEB, path.normalize(decodeURIComponent(q.url.split('?')[0])));
    if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, {'content-type': MIME[path.extname(f)] || 'application/octet-stream'}); fs.createReadStream(f).pipe(r);
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  const br = await chromium.launch({executablePath: process.env.CHROME || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']});
  const pg = await br.newPage({viewport: {width: 1080, height: 1920}});
  pg.on('pageerror', e => console.error('PAGE', e.message)); pg.on('console', m => { if (m.type() === 'error') console.error('CONSOLE', m.text()); });
  await pg.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
  await pg.waitForFunction(() => window.ready, null, {timeout: 120000});
  await pg.evaluate(e => window.boot(e), env);
  const shot = async (t, file) => { const u = await pg.evaluate(x => window.renderAt(x), t); fs.writeFileSync(file, Buffer.from(u.split(',')[1], 'base64')); };
  const out = rest[rest.length - 1]; fs.mkdirSync(out, {recursive: true});
  if (mode === 'stills') for (const [i, t] of rest[0].split(',').entries()) await shot(+t, path.join(out, `still_${String(i + 1).padStart(2, '0')}.jpg`));
  else for (let f = +rest[0]; f < Math.min(+rest[1], frames); f++) { await shot(f / FPS, path.join(out, `f_${String(f).padStart(5, '0')}.jpg`)); if (f % 50 === 0) console.log('frame', f, new Date().toISOString().slice(11, 19)); }
  await br.close(); srv.close();
}
main().catch(e => { console.error(e); process.exit(1); });
