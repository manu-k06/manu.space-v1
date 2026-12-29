import { build, preview } from 'vite';
import { captureAt, flightEnd } from '../src/core/descent.mjs';
import { workStart, forestStart, runStart, galleryStart, galleryEnd, orbitStart, india, landing } from '../src/core/timeline.mjs';
import { readFile, writeFile } from 'node:fs/promises';

// Run from the project root. The benchmark lives only in a separate build.
const phone = process.argv.includes('--phone');
const outDir = phone ? 'node_modules/.cache/manu-phone' : 'node_modules/.cache/manu-profile';
if (!process.argv.includes('--serve')) {
  await build({mode:'profile',build:{outDir,emptyOutDir:true}});
  const html=await readFile(outDir+'/index.html','utf8');
  const benchmark = phone
    ? '<script type="module">if (new URLSearchParams(location.search).has("phone")) import("/profile.js?v=18")</script>'
    : '<script type="module" src="/profile.js"></script>';
  // Start sampling before the app module executes. The regular route
  // benchmark begins later, once React has mounted the project stage.
  const sampler = phone ? `<script>
    if (new URLSearchParams(location.search).has('phone')) {
      window.openingFrames = [];
      document.addEventListener('animationstart', event => {
        if (event.animationName === 'orbit-turn') performance.mark('opening:orbit');
      });
      requestAnimationFrame(function sample(time) {
        window.openingFrames.push(time);
        if (document.getElementById('opening')) requestAnimationFrame(sample);
      });
    }
  </script>` : '';
  await writeFile(outDir+'/index.html', html.replace('</body>', sampler + benchmark + '</body>'));
  const route = { workStart, captureAt, flightEnd, forestStart, runStart, galleryStart, galleryEnd, orbitStart, india, landing };
  const script = await readFile('scripts/profile.js', 'utf8');
  await writeFile(outDir + '/profile.js', 'const route = ' + JSON.stringify(route) + ';\n' + script);
}
if (!process.argv.includes('--build')) {
  const port = Number(process.env.PROFILE_PORT || (phone ? 4190 : 4174));
  const origin='http://127.0.0.1:'+port;
  const remote = phone ? new URL(process.env.PHONE_ORIGIN) : null;
  const host = phone && process.argv.includes('--lan') ? remote.hostname : '127.0.0.1';
  const key = phone ? crypto.randomUUID() : '';
  if (phone) console.log('Phone test ' + remote.origin + '/?phone=' + key);
  const open = phone ? false : process.argv.includes('--opening') ? '/?opening'
    : process.argv.includes('--cinema') ? '/?cinema'
    : process.argv.includes('--forest') ? '/?forest'
    : process.argv.includes('--gallery') ? '/?gallery'
    : process.argv.includes('--orbit') ? '/?orbit' : true;
  const server=await preview({build:{outDir},preview:{host,port,strictPort:true,open,allowedHosts: remote ? [remote.hostname] : [],headers:{'Cache-Control': phone ? 'private, max-age=60' : 'no-store'}},
    plugins:[{name:'local-performance-report',configurePreviewServer(server){
      server.middlewares.use('/__timing',(req,res)=>{
        const local = req.headers.origin === origin;
        const authorized = phone && req.headers.origin === remote.origin && req.headers['x-test'] === key;
        if (req.method !== 'POST' || !(local || authorized) ||
            !(Number(req.headers['content-length']) <= 4096)) return res.writeHead(403).end();
        let body='';
        req.on('data',chunk=>body+=chunk);
        req.on('end',()=>{
          try {
            const data=JSON.parse(body);
            console.log(JSON.stringify(phone ? { source: local ? 'control' : 'phone', ...data } : data));
            res.writeHead(204).end();
            if(data.done && !phone) server.httpServer.close();
          } catch {res.writeHead(400).end()}
        });
      });
    }}]});
  server.printUrls();
  setTimeout(()=>server.httpServer.close(),phone ? 3600000 : 180000).unref();
}
