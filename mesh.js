'use strict';
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),video=document.querySelector('video');
const el=id=>document.getElementById(id),go=el('go'),clearButton=el('clear'),msg=el('status');
const cdn='https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/';
let run=0,model=null,stream=null,mesh=null,drag=null,yaw=0,pitch=0,frame=0;
function release(){
  cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());stream=null;
  video.srcObject=null;if(model)model.close().catch(()=>{});model=null;
}
function idle(){
  run++;release();mesh=drag=null;yaw=pitch=0;go.hidden=false;clearButton.hidden=true;
  msg.textContent='Face forward and keep your whole face in view.';
  ctx.clearRect(0,0,700,700);ctx.strokeStyle='#6fead7';ctx.lineWidth=4;
  ctx.beginPath();ctx.ellipse(350,350,192,255,0,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle='#9effeb';ctx.textAlign='center';ctx.font='500 29px system-ui';ctx.fillText('Ready to scan',350,360);
}
function draw(){
  ctx.clearRect(0,0,700,700);
  const points=mesh.map(([x,y,z])=>{
    const a=x*Math.cos(yaw)+z*Math.sin(yaw),b=z*Math.cos(yaw)-x*Math.sin(yaw);
    const v=y*Math.cos(pitch)-b*Math.sin(pitch),d=y*Math.sin(pitch)+b*Math.cos(pitch);
    const s=530/(1-d*.35);return [350+a*s,350+v*s,d];
  });
  const edges=FACEMESH_TESSELATION.map(([a,b])=>[points[a],points[b]]).sort(([a,b],[c,d])=>a[2]+b[2]-c[2]-d[2]);
  ctx.lineWidth=1.5;
  for(const [a,b] of edges){
    const depth=Math.min(1,Math.max(0,.54+a[2]+b[2]));
    ctx.strokeStyle='hsla('+(243-75*depth)+',96%,'+(48+32*depth)+'%,'+(.25+depth*.7)+')';
    ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
  }
}
canvas.onpointerdown=e=>{if(mesh){canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch];}};
canvas.onpointermove=e=>{
  if(!drag)return;
  yaw=drag[2]+(e.clientX-drag[0])*.012;
  pitch=Math.max(-1,Math.min(1,drag[3]-(e.clientY-drag[1])*.01));draw();
};
canvas.onlostpointercapture=()=>drag=null;
canvas.ondblclick=()=>{if(mesh){yaw=pitch=0;draw();}};
function library(){
  if(window.FaceMesh)return Promise.resolve();
  return new Promise((resolve,reject)=>{
    const s=document.createElement('script');s.src=cdn+'face_mesh.js';s.onload=resolve;s.onerror=reject;document.head.append(s);
  });
}
go.onclick=async()=>{
  const id=++run;go.hidden=true;clearButton.hidden=false;msg.textContent='Loading the scanner…';
  function fail(){if(run===id){idle();msg.textContent='Couldn’t start the scan. Check camera access and your connection, then retry.';}}
  try{
    await library();if(run!==id)return;
    const live=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});
    if(run!==id){live.getTracks().forEach(t=>t.stop());return;}
    stream=live;video.srcObject=live;await video.play();if(run!==id)return;
    const m=model=new FaceMesh({locateFile:f=>cdn+f});
    m.setOptions({maxNumFaces:2,refineLandmarks:false,minDetectionConfidence:.65,minTrackingConfidence:.65});
    let start=null,last=null,done=false;
    m.onResults(result=>{
      if(run!==id)return;
      const faces=result.multiFaceLandmarks||[],w=video.videoWidth,h=video.videoHeight,k=Math.min(w,h);
      ctx.save();ctx.translate(700,0);ctx.scale(-1,1);ctx.drawImage(video,(w-k)/2,(h-k)/2,k,k,0,0,700,700);ctx.restore();
      const pts=faces.length===1?faces[0].map(p=>[(.5-p.x)*w/k,(p.y-.5)*h/k,-p.z*w/k]):null;
      if(!pts||pts.some(p=>Math.abs(p[0])>.49||Math.abs(p[1])>.49)||pts[152][1]-pts[10][1]<.34){
        start=last=null;msg.textContent=faces.length>1?'One face at a time, please.':'Move closer and center your face.';return;
      }
      if(last&&Math.hypot(last[0]-pts[1][0],last[1]-pts[1][1])>.04)start=null;
      last=pts[1];start??=performance.now();
      const t=Math.min(1,(performance.now()-start)/1750);
      ctx.fillStyle='#75ffe4';for(const [x,y] of pts)ctx.fillRect(350+x*700,350+y*700,3,3);
      ctx.fillRect(0,t*695,700,4);msg.textContent='Hold still · '+Math.round(t*100)+'%';
      if(t===1){
        const size=pts[152][1]-pts[10][1],center=pts[10].map((x,i)=>(x+pts[152][i])/2);
        mesh=pts.map(p=>p.map((x,i)=>(x-center[i])/size));done=true;
      }
    });
    async function step(){
      if(run!==id)return;
      try{
        await m.send({image:video});if(run!==id)return;
        if(done){release();draw();msg.textContent='Drag to rotate. Double-tap to center.';}
        else frame=requestAnimationFrame(step);
      }catch{fail();}
    }
    step();
  }catch{fail();}
};
clearButton.onclick=idle;window.addEventListener('pagehide',idle);
document.addEventListener('visibilitychange',()=>{if(document.hidden)idle();});idle();
