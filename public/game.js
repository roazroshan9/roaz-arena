import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.179.1/build/three.module.js";

const socket = io();
const menu = document.getElementById("menu");
const join = document.getElementById("join");
const nameInput = document.getElementById("name");
const connection = document.getElementById("connection");
const hud = document.getElementById("hud");
const touch = document.getElementById("touch");
const playersText = document.getElementById("players");
const scoreText = document.getElementById("score");
const healthBar = document.querySelector("#health span");
const message = document.getElementById("message");

let me = null;
let remote = new Map();
let joined = false;
let keys = {};
let moveInput = {x:0,z:0};
let lastSend = 0;
let lastShot = 0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x07070d);
scene.fog = new THREE.Fog(0x07070d, 18, 65);

const camera = new THREE.PerspectiveCamera(65, innerWidth/innerHeight, .1, 100);
camera.position.set(0, 7, 10);

const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
renderer.setSize(innerWidth,innerHeight);
document.body.appendChild(renderer.domElement);

scene.add(new THREE.HemisphereLight(0xb9b3ff,0x11111a,2.1));
const light = new THREE.DirectionalLight(0xffffff,2.2);
light.position.set(8,15,6);
scene.add(light);

const floor = new THREE.Mesh(
  new THREE.BoxGeometry(40,.4,28),
  new THREE.MeshStandardMaterial({color:0x151522,roughness:.85})
);
floor.position.y=-.2;
scene.add(floor);

const grid = new THREE.GridHelper(40,40,0x3a2b61,0x252536);
grid.position.y=.02;
scene.add(grid);

function box(x,y,z,sx,sy,sz,color){
  const m=new THREE.Mesh(new THREE.BoxGeometry(sx,sy,sz),new THREE.MeshStandardMaterial({color}));
  m.position.set(x,y,z); scene.add(m); return m;
}
box(-18,1,0,.5,2,28,0x4c1d95);
box(18,1,0,.5,2,28,0x4c1d95);
box(0,1,-12,36,2,.5,0x4c1d95);
box(0,1,12,36,2,.5,0x4c1d95);

for(let i=0;i<16;i++){
  const x=(Math.random()*30)-15, z=(Math.random()*18)-9;
  box(x,1,z,1.5,2,1.5,0x24243a);
}

function makePlayer(p){
  const g=new THREE.Group();
  const body=new THREE.Mesh(new THREE.CapsuleGeometry(.48,.9,4,8),new THREE.MeshStandardMaterial({color:p.color}));
  body.position.y=1;
  g.add(body);
  const gun=box(0,1.05,-.55,.16,.18,.9,0x22222a);
  gun.rotation.x=Math.PI/2; gun.position.set(0,1.05,-.55);
  g.add(gun);
  const name=document.createElement("div");
  name.textContent=p.name;
  name.style.position="absolute";
  name.style.color="white";
  name.style.font="12px Arial";
  name.style.pointerEvents="none";
  // Simple 3D labels are omitted from scene; name is shown by HUD when selected.
  scene.add(g);
  return g;
}

function syncPlayers(list){
  playersText.textContent="Players: "+list.length;
  const ids=new Set(list.map(p=>p.id));
  for(const [id,obj] of remote) if(!ids.has(id)){scene.remove(obj);remote.delete(id)}
  for(const p of list){
    if(p.id===socket.id){me=p;continue}
    let obj=remote.get(p.id);
    if(!obj){obj=makePlayer(p);remote.set(p.id,obj)}
    obj.position.set(p.x,p.y-1,p.z);
    obj.rotation.y=p.rot||0;
  }
  if(me){healthBar.style.width=me.hp+"%";scoreText.textContent="KOs: "+me.score}
}

socket.on("connect",()=>connection.textContent="🟢 Server connected");
socket.on("disconnect",()=>connection.textContent="🔴 Server disconnected");
socket.on("welcome",p=>{me=p});
socket.on("players",syncPlayers);
socket.on("elimination",e=>{
  message.textContent=`${e.killer} eliminated ${e.victim}`;
  setTimeout(()=>message.textContent="",1800);
});
socket.on("shot",s=>createTracer(s));

join.onclick=()=>{
  socket.emit("setName",nameInput.value.trim()||"Player");
  joined=true;
  menu.classList.add("hidden");
  hud.classList.remove("hidden");
  if(innerWidth<800) touch.classList.remove("hidden");
};

addEventListener("keydown",e=>keys[e.key.toLowerCase()]=true);
addEventListener("keyup",e=>keys[e.key.toLowerCase()]=false);

function createTracer(s){
  const a=new THREE.Vector3(s.x,1,s.z), b=new THREE.Vector3(s.tx,1,s.tz);
  const geom=new THREE.BufferGeometry().setFromPoints([a,b]);
  const line=new THREE.Line(geom,new THREE.LineBasicMaterial({color:0xffe08a}));
  scene.add(line);
  setTimeout(()=>scene.remove(line),90);
}

function shoot(){
  if(!me || performance.now()-lastShot<220) return;
  lastShot=performance.now();
  const dir=new THREE.Vector3(0,0,-1).applyAxisAngle(new THREE.Vector3(0,1,0),me.rot||0);
  const tx=me.x+dir.x*16, tz=me.z+dir.z*16;
  socket.emit("shoot",{x:tx,z:tz});
}

function updateTouch(){
  const dx=moveInput.x, dz=moveInput.z;
  if(!me || (!dx&&!dz)) return;
  const len=Math.hypot(dx,dz)||1;
  me.x=Math.max(-17,Math.min(17,me.x+dx/len*.12));
  me.z=Math.max(-11,Math.min(11,me.z+dz/len*.12));
  me.rot=Math.atan2(dx,dz);
}

function desktopMove(){
  if(!me)return;
  let x=(keys.d?1:0)-(keys.a?1:0);
  let z=(keys.s?1:0)-(keys.w?1:0);
  if(!x&&!z)return;
  const len=Math.hypot(x,z)||1;
  me.x=Math.max(-17,Math.min(17,me.x+x/len*.12));
  me.z=Math.max(-11,Math.min(11,me.z+z/len*.12));
  me.rot=Math.atan2(x,z);
}

function sendMove(t){
  if(me && t-lastSend>45){
    socket.emit("move",{x:me.x,z:me.z,rot:me.rot||0});
    lastSend=t;
  }
}

function cameraFollow(){
  if(!me)return;
  const target=new THREE.Vector3(me.x,0,me.z);
  const desired=new THREE.Vector3(me.x,6.5,me.z+8);
  camera.position.lerp(desired,.12);
  camera.lookAt(target);
}

const joy=document.getElementById("joystick"), stick=document.getElementById("stick");
let joyActive=false;
function joyMove(e){
  const r=joy.getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+r.height/2;
  let dx=e.clientX-cx, dy=e.clientY-cy, max=42, len=Math.hypot(dx,dy);
  if(len>max){dx=dx/len*max;dy=dy/len*max}
  stick.style.transform=`translate(${dx}px,${dy}px)`;
  moveInput={x:dx/max,z:dy/max};
}
joy.addEventListener("pointerdown",e=>{joyActive=true;joy.setPointerCapture(e.pointerId);joyMove(e)});
joy.addEventListener("pointermove",e=>{if(joyActive)joyMove(e)});
joy.addEventListener("pointerup",()=>{joyActive=false;moveInput={x:0,z:0};stick.style.transform=""});
document.getElementById("fire").addEventListener("pointerdown",shoot);

addEventListener("resize",()=>{
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
  renderer.setSize(innerWidth,innerHeight);
});

function animate(t){
  requestAnimationFrame(animate);
  if(joined){desktopMove();updateTouch();sendMove(t);cameraFollow()}
  renderer.render(scene,camera);
}
animate(0);