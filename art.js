const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d');
function draw(){
 canvas.width=1000;canvas.height=760;ctx.clearRect(0,0,1000,760);
 function point(a,t){const r=165+130*t;return [500+r*Math.cos(a)+26*(t-.5),535-290*t+r*.31*Math.sin(a)+40*Math.cos(a)]}
 function line(points,color,width){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke()}
 for(const [start,end] of [[Math.PI,2*Math.PI],[0,Math.PI]]){
 for(let i=0;i<=80;i++){const a=start+(end-start)*i/80;line(Array.from({length:55},(_,k)=>point(a+.15*Math.sin(k/54*Math.PI),k/54)),start?'#78955a':'#c6cc75',2.4)}
 for(let i=0;i<=27;i++){line(Array.from({length:121},(_,k)=>point(start+(end-start)*k/120,i/27)),start?'#829660':'#d2da8c',i===27?7:2.6)}
 }}
draw();
