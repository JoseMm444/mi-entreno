// Mi Entreno · service worker (sin internet). Cambia VER al publicar una versión nueva.
var VER='mi-entreno-202612142055';
var CORE=["./", "index.html", "app.js", "data.js", "library.js", "core.js", "hevy.js", "bodymap.js", "style.css", "manifest.webmanifest", "icon-192.png", "icon-512.png", "badge-96.png", "apple-touch-icon.png", "body/front.webp", "body/back.webp"];
var IMGS=["img/Alternate_Heel_Touchers_0.jpg", "img/Alternate_Heel_Touchers_1.jpg", "img/Arnold_Dumbbell_Press_0.jpg", "img/Arnold_Dumbbell_Press_1.jpg", "img/Bench_Dips_0.jpg", "img/Bench_Dips_1.jpg", "img/Bent-Arm_Dumbbell_Pullover_0.jpg", "img/Bent-Arm_Dumbbell_Pullover_1.jpg", "img/Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench_0.jpg", "img/Bent_Over_Dumbbell_Rear_Delt_Raise_With_Head_On_Bench_1.jpg", "img/Bent_Over_Two-Dumbbell_Row_0.jpg", "img/Bent_Over_Two-Dumbbell_Row_1.jpg", "img/Bent_Over_Two-Dumbbell_Row_With_Palms_In_0.jpg", "img/Bent_Over_Two-Dumbbell_Row_With_Palms_In_1.jpg", "img/Bicycling_Stationary_0.jpg", "img/Bicycling_Stationary_1.jpg", "img/Butt_Lift_Bridge_0.jpg", "img/Butt_Lift_Bridge_1.jpg", "img/Close-Grip_Dumbbell_Press_0.jpg", "img/Close-Grip_Dumbbell_Press_1.jpg", "img/Concentration_Curls_0.jpg", "img/Concentration_Curls_1.jpg", "img/Cross_Body_Hammer_Curl_0.jpg", "img/Cross_Body_Hammer_Curl_1.jpg", "img/Crunches_0.jpg", "img/Crunches_1.jpg", "img/Cuban_Press_0.jpg", "img/Cuban_Press_1.jpg", "img/Dead_Bug_0.jpg", "img/Dead_Bug_1.jpg", "img/Decline_Crunch_0.jpg", "img/Decline_Crunch_1.jpg", "img/Decline_Dumbbell_Bench_Press_0.jpg", "img/Decline_Dumbbell_Bench_Press_1.jpg", "img/Decline_Dumbbell_Flyes_0.jpg", "img/Decline_Dumbbell_Flyes_1.jpg", "img/Decline_Dumbbell_Triceps_Extension_0.jpg", "img/Decline_Dumbbell_Triceps_Extension_1.jpg", "img/Dumbbell_Alternate_Bicep_Curl_0.jpg", "img/Dumbbell_Alternate_Bicep_Curl_1.jpg", "img/Dumbbell_Bench_Press_0.jpg", "img/Dumbbell_Bench_Press_1.jpg", "img/Dumbbell_Bench_Press_with_Neutral_Grip_0.jpg", "img/Dumbbell_Bench_Press_with_Neutral_Grip_1.jpg", "img/Dumbbell_Floor_Press_0.jpg", "img/Dumbbell_Floor_Press_1.jpg", "img/Dumbbell_Flyes_0.jpg", "img/Dumbbell_Flyes_1.jpg", "img/Dumbbell_Incline_Row_0.jpg", "img/Dumbbell_Incline_Row_1.jpg", "img/Dumbbell_Incline_Shoulder_Raise_0.jpg", "img/Dumbbell_Incline_Shoulder_Raise_1.jpg", "img/Dumbbell_Lunges_0.jpg", "img/Dumbbell_Lunges_1.jpg", "img/Dumbbell_One-Arm_Shoulder_Press_0.jpg", "img/Dumbbell_One-Arm_Shoulder_Press_1.jpg", "img/Dumbbell_One-Arm_Triceps_Extension_0.jpg", "img/Dumbbell_One-Arm_Triceps_Extension_1.jpg", "img/Dumbbell_Prone_Incline_Curl_0.jpg", "img/Dumbbell_Prone_Incline_Curl_1.jpg", "img/Dumbbell_Rear_Lunge_0.jpg", "img/Dumbbell_Rear_Lunge_1.jpg", "img/Dumbbell_Scaption_0.jpg", "img/Dumbbell_Scaption_1.jpg", "img/Dumbbell_Seated_One-Leg_Calf_Raise_0.jpg", "img/Dumbbell_Seated_One-Leg_Calf_Raise_1.jpg", "img/Dumbbell_Shoulder_Press_0.jpg", "img/Dumbbell_Shoulder_Press_1.jpg", "img/Dumbbell_Shrug_0.jpg", "img/Dumbbell_Shrug_1.jpg", "img/Dumbbell_Side_Bend_0.jpg", "img/Dumbbell_Side_Bend_1.jpg", "img/Dumbbell_Squat_0.jpg", "img/Dumbbell_Squat_1.jpg", "img/Dumbbell_Squat_To_A_Bench_0.jpg", "img/Dumbbell_Squat_To_A_Bench_1.jpg", "img/Dumbbell_Step_Ups_0.jpg", "img/Dumbbell_Step_Ups_1.jpg", "img/External_Rotation_0.jpg", "img/External_Rotation_1.jpg", "img/Flat_Bench_Leg_Pull-In_0.jpg", "img/Flat_Bench_Leg_Pull-In_1.jpg", "img/Flat_Bench_Lying_Leg_Raise_0.jpg", "img/Flat_Bench_Lying_Leg_Raise_1.jpg", "img/Front_Two-Dumbbell_Raise_0.jpg", "img/Front_Two-Dumbbell_Raise_1.jpg", "img/Hammer_Curls_0.jpg", "img/Hammer_Curls_1.jpg", "img/Hammer_Grip_Incline_DB_Bench_Press_0.jpg", "img/Hammer_Grip_Incline_DB_Bench_Press_1.jpg", "img/Incline_Dumbbell_Curl_0.jpg", "img/Incline_Dumbbell_Curl_1.jpg", "img/Incline_Dumbbell_Flyes_0.jpg", "img/Incline_Dumbbell_Flyes_1.jpg", "img/Incline_Dumbbell_Press_0.jpg", "img/Incline_Dumbbell_Press_1.jpg", "img/Incline_Hammer_Curls_0.jpg", "img/Incline_Hammer_Curls_1.jpg", "img/Incline_Push-Up_0.jpg", "img/Incline_Push-Up_1.jpg", "img/Lying_Dumbbell_Tricep_Extension_0.jpg", "img/Lying_Dumbbell_Tricep_Extension_1.jpg", "img/Lying_Supine_Dumbbell_Curl_0.jpg", "img/Lying_Supine_Dumbbell_Curl_1.jpg", "img/Middle_Back_Shrug_0.jpg", "img/Middle_Back_Shrug_1.jpg", "img/Oblique_Crunches_0.jpg", "img/Oblique_Crunches_1.jpg", "img/One-Arm_Dumbbell_Row_0.jpg", "img/One-Arm_Dumbbell_Row_1.jpg", "img/One-Arm_Incline_Lateral_Raise_0.jpg", "img/One-Arm_Incline_Lateral_Raise_1.jpg", "img/One_Arm_Dumbbell_Bench_Press_0.jpg", "img/One_Arm_Dumbbell_Bench_Press_1.jpg", "img/One_Arm_Dumbbell_Preacher_Curl_0.jpg", "img/One_Arm_Dumbbell_Preacher_Curl_1.jpg", "img/Palms-Down_Dumbbell_Wrist_Curl_Over_A_Bench_0.jpg", "img/Palms-Down_Dumbbell_Wrist_Curl_Over_A_Bench_1.jpg", "img/Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench_0.jpg", "img/Palms-Up_Dumbbell_Wrist_Curl_Over_A_Bench_1.jpg", "img/Plank_0.jpg", "img/Plank_1.jpg", "img/Plie_Dumbbell_Squat_0.jpg", "img/Plie_Dumbbell_Squat_1.jpg", "img/Push-Up_Wide_0.jpg", "img/Push-Up_Wide_1.jpg", "img/Push-Ups_-_Close_Triceps_Position_0.jpg", "img/Push-Ups_-_Close_Triceps_Position_1.jpg", "img/Push-Ups_With_Feet_Elevated_0.jpg", "img/Push-Ups_With_Feet_Elevated_1.jpg", "img/Pushups_0.jpg", "img/Pushups_1.jpg", "img/Reverse_Crunch_0.jpg", "img/Reverse_Crunch_1.jpg", "img/Reverse_Flyes_0.jpg", "img/Reverse_Flyes_1.jpg", "img/Russian_Twist_0.jpg", "img/Russian_Twist_1.jpg", "img/Seated_Bent-Over_Rear_Delt_Raise_0.jpg", "img/Seated_Bent-Over_Rear_Delt_Raise_1.jpg", "img/Seated_Dumbbell_Palms-Up_Wrist_Curl_0.jpg", "img/Seated_Dumbbell_Palms-Up_Wrist_Curl_1.jpg", "img/Seated_Palms-Down_Barbell_Wrist_Curl_0.jpg", "img/Seated_Palms-Down_Barbell_Wrist_Curl_1.jpg", "img/Seated_Side_Lateral_Raise_0.jpg", "img/Seated_Side_Lateral_Raise_1.jpg", "img/Seated_Triceps_Press_0.jpg", "img/Seated_Triceps_Press_1.jpg", "img/Side_Bridge_0.jpg", "img/Side_Bridge_1.jpg", "img/Side_Lateral_Raise_0.jpg", "img/Side_Lateral_Raise_1.jpg", "img/Single_Leg_Glute_Bridge_0.jpg", "img/Single_Leg_Glute_Bridge_1.jpg", "img/Split_Squat_with_Dumbbells_0.jpg", "img/Split_Squat_with_Dumbbells_1.jpg", "img/Standing_Bent-Over_Two-Arm_Dumbbell_Triceps_Extension_0.jpg", "img/Standing_Bent-Over_Two-Arm_Dumbbell_Triceps_Extension_1.jpg", "img/Standing_Dumbbell_Calf_Raise_0.jpg", "img/Standing_Dumbbell_Calf_Raise_1.jpg", "img/Standing_Dumbbell_Reverse_Curl_0.jpg", "img/Standing_Dumbbell_Reverse_Curl_1.jpg", "img/Standing_Dumbbell_Triceps_Extension_0.jpg", "img/Standing_Dumbbell_Triceps_Extension_1.jpg", "img/Standing_Dumbbell_Upright_Row_0.jpg", "img/Standing_Dumbbell_Upright_Row_1.jpg", "img/Stiff-Legged_Dumbbell_Deadlift_0.jpg", "img/Stiff-Legged_Dumbbell_Deadlift_1.jpg", "img/Straight-Arm_Dumbbell_Pullover_0.jpg", "img/Straight-Arm_Dumbbell_Pullover_1.jpg", "img/Superman_0.jpg", "img/Superman_1.jpg", "img/Tate_Press_0.jpg", "img/Tate_Press_1.jpg", "img/Tricep_Dumbbell_Kickback_0.jpg", "img/Tricep_Dumbbell_Kickback_1.jpg", "img/Zottman_Curl_0.jpg", "img/Zottman_Curl_1.jpg"];
self.addEventListener('install',function(e){e.waitUntil(caches.open(VER).then(function(c){return c.addAll(CORE).then(function(){return Promise.all(IMGS.map(function(u){return c.add(u).catch(function(){});}));});}).then(function(){return self.skipWaiting();}));});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(x){return x!==VER;}).map(function(x){return caches.delete(x);}));}).then(function(){return self.clients.claim();}));});
self.addEventListener('fetch',function(e){
  if(e.request.method!=='GET')return;
  var u=new URL(e.request.url); if(u.origin!==location.origin)return;
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(function(r){var cp=r.clone();caches.open(VER).then(function(c){c.put(e.request,cp);});return r;}).catch(function(){return caches.match(e.request).then(function(m){return m||caches.match('index.html');});}));
});

// Botones de la notificación del entreno: se avisa a la app abierta; si no hay ninguna, se abre y aplica la acción.
self.addEventListener('notificationclick',function(e){
  var a=e.action||'tap'; e.notification.close(); if(a==='skip'||a==='done')REST.tok++;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(cl){
    if(cl.length){
      cl.forEach(function(c){c.postMessage({t:'nt',a:a});});
      if(a==='tap'){return cl[0].focus();}
      return self.registration.showNotification('Mi Entreno',{body:'Un momento…',tag:'wk',silent:true,icon:'icon-192.png',badge:'badge-96.png'});
    }
    return self.clients.openWindow('./'+(a==='tap'?'':'?nt='+a));
  }));
});

// Cuenta atrás del descanso desde el service worker: sigue avanzando aunque Android congele la página en segundo plano.
var REST={tok:0};
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function mmss(s){s=Math.max(0,Math.round(s));return Math.floor(s/60)+':'+('0'+(s%60)).slice(-2);}
function barImg(f,txt){
  try{
    f=Math.max(0,Math.min(1,f));var c=new OffscreenCanvas(800,120),g=c.getContext('2d'),x=20,y=66,w=760,h=32,r=16;
    var rr=function(ww){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+ww,y,x+ww,y+h,r);g.arcTo(x+ww,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+ww,y,r);g.closePath();};
    g.shadowColor='rgba(0,0,0,.55)';g.shadowBlur=6;g.fillStyle='#ffffff';g.font='700 44px Roboto, Arial, sans-serif';g.fillText(txt,x,50);
    g.shadowBlur=0;g.fillStyle='rgba(128,140,134,.45)';rr(w);g.fill();
    if(f>0.01){g.fillStyle='#3ddc97';rr(Math.max(2*r,w*f));g.fill();}
    return c.convertToBlob().then(function(b){return b.arrayBuffer();}).then(function(buf){var a=new Uint8Array(buf),s='';for(var i=0;i<a.length;i+=8192)s+=String.fromCharCode.apply(null,a.subarray(i,i+8192));return 'data:image/png;base64,'+btoa(s);});
  }catch(e){return Promise.resolve(null);}
}
function visibleClient(){return self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(cl){return cl.some(function(c){return c.visibilityState==='visible';});});}
function restLoop(m){
  var tok=++REST.tok,stopAt=Math.min(m.end,Date.now()+285000);
  function step(){
    if(tok!==REST.tok)return;
    var left=(m.end-Date.now())/1000;
    if(Date.now()>=stopAt&&left>0)return;
    return visibleClient().then(function(vis){
      if(tok!==REST.tok)return;
      if(vis&&!m.force){return sleep(1000).then(step);}
      if(left<=0){return self.registration.showNotification(m.name,{body:m.det,tag:'wk',renotify:true,silent:false,vibrate:[250,100,250],requireInteraction:true,icon:'icon-192.png',badge:'badge-96.png',actions:[{action:'done',title:'✓ Completar serie'}]});}
      var rt='Descanso '+mmss(left);
      return barImg(left/(m.total||1),rt).then(function(img){
        if(tok!==REST.tok)return;
        var o={body:rt+' · Siguiente: '+m.det,tag:'wk',renotify:false,silent:true,requireInteraction:true,icon:'icon-192.png',badge:'badge-96.png',actions:[{action:'skip',title:'Saltar descanso'}]};
        if(img)o.image=img;
        return self.registration.showNotification(m.name,o);
      }).then(function(){return sleep(Math.max(200,1000-(Date.now()%1000)));}).then(step);
    });
  }
  return step();
}
self.addEventListener('message',function(e){
  var d=e.data||{};
  if(d.t==='rest'){e.waitUntil(restLoop(d));}
  else if(d.t==='rest-stop'){REST.tok++;}
});
