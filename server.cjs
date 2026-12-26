const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const types={'.webp':'image/webp','.svg':'image/svg+xml','.ttf':'font/ttf','.mp3':'audio/mpeg','.mp4':'video/mp4','.html':'text/html; charset=utf-8'};
const port=Number(process.env.AFTERGLOW_PORT||3000);
const url='http://127.0.0.1:'+port;
const server=http.createServer((req,res)=>{
 const host=req.headers.host;
 if(!['127.0.0.1:'+port,'localhost:'+port].includes(host)){res.writeHead(403);res.end();return}
 if(!['HEAD','GET'].includes(req.method)){res.writeHead(405);res.end();return}
 const pathname=new URL(req.url,url).pathname;
 if(host!==('127.0.0.1:'+port)||pathname==='/admin'||pathname==='/player'){
  res.writeHead(302,{Location:url+'/'+(pathname==='/admin'?'#admin':pathname==='/player'?'#player':'')});res.end();return
 }
 const name=pathname==='/'?'/index.html':pathname;
 if(name!=='/index.html'&&!/^\/assets\/[a-zA-Z0-9]+\.(webp|svg|ttf|mp3|mp4)$/.test(name)){res.writeHead(404);res.end();return}
 const file=path.join(__dirname,name);
 const stat=fs.statSync(file,{throwIfNoEntry:false});
 if(!stat?.isFile()){res.writeHead(404);res.end();return}
 const size=stat.size;
 const headers={'Content-Type':types[path.extname(file)],'Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff','Cache-Control':'no-cache','X-Frame-Options':'DENY'};
 let start=0,end=size-1;
 const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
 if(range){
  start=Number(range[1]);
  if(range[2])end=Math.min(Number(range[2]),end);
  if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+size});res.end();return}
  headers['Content-Range']='bytes '+start+'-'+end+'/'+size
 }
 headers['Content-Length']=end-start+1;
 res.writeHead(range?206:200,headers);
 if(req.method==='HEAD'){res.end();return}
 const stream=fs.createReadStream(file,{start,end});stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res)
});
server.on('error',err=>{console.error(err.code==='EADDRINUSE'?'Port '+port+' is already in use. Open the HTML file directly or set AFTERGLOW_PORT to a different port.':err.message);process.exitCode=1});
server.listen(port,'127.0.0.1',()=>{
 console.log('Afterglow is ready. Leave this window open.\nArtists  '+url+'/\nPlayer   '+url+'/player\nAdmin    '+url+'/admin\nPress Ctrl+C to stop.');
 if(process.platform==='win32'&&process.argv.includes('--open'))spawn('explorer.exe',[url],{detached:true,stdio:'ignore'}).unref()
});
