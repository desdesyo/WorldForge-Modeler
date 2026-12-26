// Native, provider-independent natural-language modeling planner for WorldForge.
// Converts a short Russian/English brief into a semantic component plan and typed command payloads.
// Geometry is authored as data here; all scene mutations still go through the Modeler's command center.
export const WORLDFORGE_NL_AGENT_VERSION="1.0.0";
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const round=v=>Math.round(v*10000)/10000;
const colorRules=[
 [/красн[а-яё]*|red/i,"#b83232"],[/син[а-яё]*|blue/i,"#285a9b"],[/зел[её]н[а-яё]*|green/i,"#39764b"],
 [/бел[а-яё]*|white/i,"#e8e8e4"],[/ч[её]рн[а-яё]*|black/i,"#20242a"],[/ж[её]лт[а-яё]*|yellow/i,"#d4ad32"],
 [/сер[а-яё]*|grey|gray/i,"#777d84"],[/коричнев[а-яё]*|деревян[а-яё]*|wooden|wood/i,"#80502e"],
 [/металлическ[а-яё]*|металл[а-яё]*|metal/i,"#737d88"],[/стеклян[а-яё]*|стекл[а-яё]*|glass/i,"#8dbcc8"]
];
function box(w,h,d){
 const x=w/2,y=h/2,z=d/2;
 const p=[-x,-y,-z, x,-y,-z, x,y,-z, -x,y,-z, -x,-y,z, x,-y,z, x,y,z, -x,y,z];
 const i=[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,3,7,6,3,6,2,0,4,7,0,7,3,1,2,6,1,6,5];
 return {positions:p,indices:i};
}
function cylinder(radius,height,segments=24){
 const p=[],i=[],half=height/2;
 for(let y of [-half,half])for(let n=0;n<segments;n++){const a=n/segments*Math.PI*2;p.push(Math.cos(a)*radius,y,Math.sin(a)*radius);}
 const bottom=2*segments;
 for(let n=0;n<segments;n++){const next=(n+1)%segments;i.push(n,next,segments+next,n,segments+next,segments+n);i.push(bottom,n,next);i.push(bottom+1,segments+next,segments+n);}
 p.push(0,-half,0,0,half,0);
 return {positions:p,indices:i};
}
function lathe(profile,segments=32){
 const p=[],i=[];
 for(const [radius,y] of profile)for(let n=0;n<segments;n++){const a=n/segments*Math.PI*2;p.push(Math.cos(a)*radius,y,Math.sin(a)*radius);}
 for(let r=0;r<profile.length-1;r++)for(let n=0;n<segments;n++){const a=r*segments+n,b=r*segments+(n+1)%segments,c=(r+1)*segments+(n+1)%segments,d=(r+1)*segments+n;i.push(a,b,c,a,c,d);}
 return {positions:p,indices:i};
}
function torus(major,minor,radial=32,tubular=12){
 const p=[],i=[];
 for(let a=0;a<radial;a++){const u=a/radial*Math.PI*2;for(let b=0;b<tubular;b++){const v=b/tubular*Math.PI*2,r=major+minor*Math.cos(v);p.push(r*Math.cos(u),r*Math.sin(u),minor*Math.sin(v));}}
 for(let a=0;a<radial;a++)for(let b=0;b<tubular;b++){const a1=(a+1)%radial,b1=(b+1)%tubular,q=a*tubular+b,q1=a1*tubular+b,q2=a1*tubular+b1,q3=a*tubular+b1;i.push(q,q1,q2,q,q2,q3);}
 return {positions:p,indices:i};
}
function material(color,kind="wood"){
 return {color,roughness:kind==="metal"?.34:kind==="glass"?.18:.72,metallic:kind==="metal"?.78:0};
}
function component(name,geometry,position,mat){return {name,geometry,position,material:mat};}
function buildObject(type,color){
 const wood=material(color,"wood"),metal=material("#737d88","metal"),body=material(color,type==="mug"||type==="bottle"?"ceramic":"wood"),parts=[];
 const add=(name,g,p,m=body)=>parts.push(component(name,g,p,m));
 if(type==="table"||type==="desk"){
  add("Столешница",box(1.35,.09,.78),{x:0,y:.76,z:0},wood);
  for(const [x,z,n] of [[-.57,-.3,"Левая передняя ножка"],[.57,-.3,"Правая передняя ножка"],[-.57,.3,"Левая задняя ножка"],[.57,.3,"Правая задняя ножка"]])add(n,box(.075,.72,.075),{x,y:.36,z},wood);
  add("Поперечина",box(1.05,.055,.055),{x:0,y:.42,z:0},wood);
 }else if(type==="chair"){
  add("Сиденье",box(.52,.075,.52),{x:0,y:.49,z:0},wood);
  for(const [x,z,n] of [[-.21,-.21,"Ножка передняя левая"],[.21,-.21,"Ножка передняя правая"],[-.21,.21,"Ножка задняя левая"],[.21,.21,"Ножка задняя правая"]])add(n,box(.055,.47,.055),{x,y:.235,z},wood);
  add("Спинка",box(.52,.62,.065),{x:0,y:.82,z:.225},wood);
  add("Верхняя перекладина",box(.52,.055,.075),{x:0,y:1.13,z:.225},wood);
 }else if(type==="stool"){
  add("Сиденье",cylinder(.32,.08,32),{x:0,y:.53,z:0},wood);
  for(let n=0;n<3;n++){const a=n/3*Math.PI*2;add("Опора "+(n+1),box(.06,.5,.06),{x:Math.cos(a)*.2,y:.25,z:Math.sin(a)*.2},wood);}
 }else if(type==="mug"){
  add("Корпус кружки",lathe([[.13,0],[.16,.025],[.16,.28],[.135,.28],[.135,.055],[.01,.045]],32),{x:0,y:0,z:0},body);
  add("Ручка",torus(.105,.025,32,12),{x:.22,y:.15,z:0},body);
 }else if(type==="bottle"||type==="vase"){
  const profile=type==="bottle"?[[.1,0],[.12,.025],[.12,.25],[.075,.34],[.045,.39],[.045,.48],[.055,.49],[.055,.52],[.035,.52],[.035,.39],[.065,.33],[.095,.24],[.095,.05],[.01,.04]]:[[.08,0],[.16,.03],[.22,.16],[.19,.34],[.09,.48],[.07,.6],[.07,.63],[.045,.63],[.045,.59],[.065,.58],[.08,.46],[.17,.32],[.19,.16],[.07,.04]];
  add(type==="bottle"?"Корпус бутылки":"Корпус вазы",lathe(profile,40),{x:0,y:0,z:0},body);
 }else if(type==="monitor"){
  add("Корпус дисплея",box(.72,.46,.065),{x:0,y:.67,z:0},material("#202832","metal"));
  add("Экран",box(.66,.4,.008),{x:0,y:.67,z:-.037},material(color,"glass"));
  add("Стойка",box(.075,.2,.075),{x:0,y:.34,z:0},metal);
  add("Основание",box(.34,.035,.22),{x:0,y:.235,z:0},metal);
 }else if(type==="lamp"){
  add("Основание",cylinder(.15,.045,32),{x:0,y:.0225,z:0},metal);
  add("Стойка",cylinder(.025,.52,16),{x:0,y:.3,z:0},metal);
  add("Абажур",lathe([[.08,.56],[.19,.78],[.2,.8],[.18,.8],[.065,.59]],32),{x:0,y:0,z:0},material("#d7c49a","ceramic"));
 }else if(type==="shelf"){
  for(let n=0;n<4;n++)add("Полка "+(n+1),box(.9,.045,.28),{x:0,y:.12+n*.28,z:0},wood);
  for(const x of [-.42,.42])add("Боковая стойка "+(x<0?"левая":"правая"),box(.055,.92,.3),{x,y:.46,z:0},wood);
 }else if(type==="box"){
  add("Корпус",box(.7,.5,.5),{x:0,y:.25,z:0},wood);
  add("Крышка",box(.72,.055,.52),{x:0,y:.525,z:0},wood);
 }else return null;
 return parts;
}
const ARCHETYPES=[
 {id:"table",names:["стол","desk","table"]},{id:"chair",names:["стул","кресл","chair"]},{id:"stool",names:["табурет","stool"]},
 {id:"mug",names:["кружк","чашк","mug","cup"]},{id:"bottle",names:["бутыл","bottle"]},{id:"vase",names:["ваз","vase"]},
 {id:"monitor",names:["монитор","диспле","monitor"]},{id:"lamp",names:["ламп","светильник","lamp"]},
 {id:"shelf",names:["полк","стеллаж","shelf"]},{id:"box",names:["коробк","box","crate"]}
];
const matchesObjectName=(text,name)=>/^[a-z]/i.test(name)
 ? new RegExp("(^|[^a-z0-9])"+name.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"($|[^a-z0-9])","i").test(text)
 : text.includes(name);
const cleanText=s=>String(s||"").replace(/\s+/g," ").trim();
export function analyzeWorldForgeRequest({prompt,activeModelId=null}={}){
 const request=cleanText(prompt);if(!request)return {status:"needs_input",question:"Опиши, что нужно создать или изменить."};
 const lower=request.toLowerCase();
 const found=ARCHETYPES.filter(item=>item.names.some(name=>matchesObjectName(lower,name)));
 if(found.length!==1)return {status:"needs_input",question:found.length?"Уточни, какой именно объект моделировать.":"Пока не распознал тип объекта. Уточни название предмета или добавь референс.",recognized:found.map(x=>x.id)};
 const type=found[0].id;
 const color=colorRules.find(([pattern])=>pattern.test(lower))?.[1]||"#80502e";
 const parts=buildObject(type,color);
 const unitScale=(match)=>match?Number(match[1].replace(",","."))*(/мм|mm/i.test(match[2]||"")?.001:/см|cm/i.test(match[2]||"")?.01:1):null;
 const dimensionPatterns={x:/(?:ширин[а-яё]*|width)\s*(\d+(?:[.,]\d+)?)\s*(мм|см|м|mm|cm|m)?/i,y:/(?:высот[а-яё]*|height)\s*(\d+(?:[.,]\d+)?)\s*(мм|см|м|mm|cm|m)?/i,z:/(?:глубин[а-яё]*|длин[а-яё]*|depth|length)\s*(\d+(?:[.,]\d+)?)\s*(мм|см|м|mm|cm|m)?/i};
 const dimension=(axis)=>unitScale(request.match(dimensionPatterns[axis]));
 const wood=material(color,"wood"),metal=material("#737d88","metal");
 const baseline={table:{x:1.35,y:.805,z:.78},desk:{x:1.35,y:.805,z:.78},chair:{x:.52,y:1.16,z:.52},stool:{x:.64,y:.57,z:.64},mug:{x:.32,y:.28,z:.32},bottle:{x:.24,y:.52,z:.24},vase:{x:.44,y:.63,z:.44},monitor:{x:.72,y:.9,z:.22},lamp:{x:.4,y:.8,z:.4},shelf:{x:.9,y:.92,z:.3},box:{x:.72,y:.58,z:.52}}[type];
 const requested={x:dimension("x"),y:dimension("y"),z:dimension("z")};
 const factors={x:requested.x&&requested.x>0&&requested.x<10?requested.x/baseline.x:1,y:requested.y&&requested.y>0&&requested.y<10?requested.y/baseline.y:1,z:requested.z&&requested.z>0&&requested.z<10?requested.z/baseline.z:1};
 for(const part of parts){for(const axis of ["x","y","z"])part.position[axis]=round(part.position[axis]*factors[axis]);const p=part.geometry.positions;for(let i=0;i<p.length;i+=3){p[i]=round(p[i]*factors.x);p[i+1]=round(p[i+1]*factors.y);p[i+2]=round(p[i+2]*factors.z);}}
 const addAttachment=(name,g,position,mat=wood)=>parts.push(component(name,g,position,mat));
 if(type==="chair"&&/подлокотник|arm ?rest/i.test(lower)){for(const x of [-.31,.31])addAttachment(x<0?"Левый подлокотник":"Правый подлокотник",box(.075,.065,.48),{x,y:.72,z:0},wood);}
 if((type==="table"||type==="desk")&&/ящик|выдвижн|drawer/i.test(lower)){const countMatch=lower.match(/(?:с\s+)?(\d+|один|одна|одно|одну|два|две|двумя|три|тремя|четыре|четырьмя)\s+(?:выдвижн[а-яё]*\s+)?(?:ящик[а-яё]*|drawer[а-яё]*)/i);const countToken=(countMatch?.[1]||"1").toLowerCase();const countWords={один:1,одна:1,одно:1,одну:1,два:2,две:2,двумя:2,три:3,тремя:3,четыре:4,четырьмя:4};const count=clamp(Number(countToken)||countWords[countToken]||1,1,4);for(let n=0;n<count;n++)addAttachment("Выдвижной ящик "+(n+1),box(.34,.13,.32),{x:(n-(count-1)/2)*.38,y:.64,z:-.18},wood);}
 if(type==="box"&&/ручк|handle/i.test(lower))addAttachment("Ручка крышки",box(.16,.035,.045),{x:0,y:.58,z:-.02},metal);
 const width=requested.x,height=requested.y,depth=requested.z;
 return {status:"ready",engine:"native-semantic-decomposition",version:WORLDFORGE_NL_AGENT_VERSION,intent:activeModelId?"author-or-extend-active-project":"create-authored-object",request,object:{id:type,label:found[0].names[0],color,dimensions:{width:width||null,height:height||null,depth:depth||null}},plan:{goal:"Create "+type+" as a named multi-component model",components:parts.map(p=>({name:p.name,vertices:p.geometry.positions.length/3,triangles:p.geometry.indices.length/3,position:p.position,material:p.material})),steps:["understand","decompose","build-blockout","build-components","inspect","audit","critique","accept"]},commands:parts.map(part=>({op:"GEOMETRY.CREATE_MESH",name:part.name,positions:part.geometry.positions,indices:part.geometry.indices,material:part.material,position:part.position})),expected:{componentCount:parts.length,componentNames:parts.map(p=>p.name),minimumTriangles:parts.reduce((n,p)=>n+p.geometry.indices.length/3,0)}};
}
export function critiqueWorldForgeResult(plan,{createdNames=[],audit=null}={}){
 const missing=plan.expected.componentNames.filter(name=>!createdNames.includes(name));
 const auditPassed=audit?.passed===true;
 return {passed:missing.length===0&&auditPassed,missingComponents:missing,auditPassed,corrections:missing.map(name=>plan.commands.find(command=>command.name===name)).filter(Boolean),summary:missing.length?"Не хватает компонентов: "+missing.join(", "):!auditPassed?"Геометрический аудит не пройден.":"Все запланированные компоненты созданы, аудит пройден."};
}
