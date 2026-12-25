// SFX mengikuti waktu narasi:  node render.js sfx sfx.wav
const path = require('path'), cp = require('child_process');
module.exports = (total, out) => {
  const ev = [], at = (t, name, db, extra = {}) => ev.push({t, name, db, ...extra});
  at(0, 'amb_siang', -18, {dur: total, loop: true});
  at(0.05, 'shimmer', -18); at(3.6, 'cloth', -18); at(4.25, 'pop', -12); at(5.7, 'woodslide', -16);
  at(6.8, 'pop', -8); at(7.85, 'wood', -12); at(8.85, 'cloth', -16); at(10.35, 'thud', -15);
  at(12.1, 'gavel', -20); at(12.2, 'shimmer', -15); at(13.55, 'hit', -12); at(15.0, 'pop', -12); at(16.2, 'woodslide', -16);
  at(17.55, 'popper', -12); at(17.75, 'ding', -12); at(18.3, 'pop', -14); at(20.15, 'wood', -11);
  at(22.4, 'thud', -13); at(23.2, 'thud', -12); at(23.25, 'pop', -14); at(27.5, 'cloth', -14);
  at(29.0, 'shimmer', -9); at(29.4, 'coins', -11); at(31.0, 'pop', -9);
  for (let i = 0; i < 6; i++) at(32.55 + i * .2, 'thud', -16);
  for (let t = 34.05; t < 37.15; t += 1 / 2.3) { at(t + .12, 'thud', -12); at(t + .2, 'dirt', -15); }
  at(37.2, 'cloth', -14); at(38.6, 'woodslide', -17); at(39.85, 'pop', -12); at(40.75, 'hit', -15);
  at(42.8, 'cloth', -18); at(45.0, 'cloth', -10); at(45.42, 'cloth', -10); at(45.84, 'cloth', -10); at(46.3, 'shimmer', -13); at(47.45, 'ding', -14);
  at(49.15, 'amb_malam', -10, {dur: 1.35, loop: true}); at(49.95, 'pop', -12);
  at(52.9, 'hit', -9); at(53.75, 'boom', -8); at(53.8, 'dirt', -10); at(54.0, 'clap', -19, {dur: 1.6}); at(54.6, 'ding', -15);
  const args = ['-v', 'error', '-y', '-f', 'lavfi', '-t', String(total), '-i', 'anullsrc=r=48000:cl=stereo'], chains = [], labels = ['[0:a]'];
  ev.forEach((e, i) => {
    if (e.loop) args.push('-stream_loop', '-1');
    args.push('-i', path.join(__dirname, 'sfx', e.name + '.ogg'));
    const f = ['aformat=sample_rates=48000:channel_layouts=stereo'];
    if (e.dur) f.push(`atrim=0:${e.dur}`, 'afade=t=in:d=0.12', `afade=t=out:st=${Math.max(0, e.dur - .35).toFixed(2)}:d=0.35`);
    f.push(`volume=${e.db}dB`, `adelay=${Math.round(e.t * 1000)}:all=1`);
    chains.push(`[${i + 1}:a]${f.join(',')}[s${i}]`); labels.push(`[s${i}]`);
  });
  chains.push(`${labels.join('')}amix=inputs=${labels.length}:duration=first:normalize=0,alimiter=limit=0.89:level=false[o]`);
  cp.execFileSync('ffmpeg', [...args, '-filter_complex', chains.join(';'), '-map', '[o]', '-c:a', 'pcm_s16le', out], {stdio: 'inherit'});
  console.log('sfx:', ev.length, 'suara');
};
