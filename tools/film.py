"""python3 tools/film.py scene WxH start seconds '{"opts":1}' out.mp4  (needs the dev server). 24 frames a second."""
import os,sys,json,base64,subprocess,fcntl
from playwright.sync_api import sync_playwright
name,wh,t0,secs,opts,out=sys.argv[1:7];w,h=map(int,wh.split('x'));F=24
lock=open('/tmp/deskloom-render.lock','w');fcntl.flock(lock,fcntl.LOCK_EX)
ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate',str(F),'-c:v','mjpeg','-i','-','-vf','scale=1280:-2:flags=lanczos','-c:v','libx264','-crf','17','-preset','veryfast','-pix_fmt','yuv420p',out],stdin=subprocess.PIPE)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page(viewport={'width':w,'height':h});g.set_default_timeout(280000)
    if name.startswith('pack:'):g.route('**/@pack/*', lambda q: q.fulfill(path=f) if os.path.exists(f := name[5:] + '/' + q.request.url.split('/')[-1]) else q.fulfill(status=404))
    g.goto(f'http://localhost:1420/tools/shot.html?s={name}&w={w}&h={h}');g.wait_for_function('window.ready');n=int(float(secs)*F)
    for i in range(n):
        # two draws a frame keep it on the running path, as in the app
        u=g.evaluate('(o)=>window.shoot(o)[0]',dict(t=float(t0)+i/F,dt=1/F/2,steps=2,opts=json.loads(opts),x=.5+.12*__import__('math').sin(i/40)));ff.stdin.write(base64.b64decode(u.split(',')[1]))
ff.stdin.close();ff.wait();print(name,n,flush=True)
