import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resampleCatmullRom,buildSweepGeometry,buildLatheGeometry,buildExtrudedPolygonGeometry,segmentBackground,segmentBackgroundAuto,applyAlphaMask,extractMaskContours,classifyMaskContours,extractMaskComponents,buildExtrudedMaskGeometry,buildReliefMaskGeometry,auditClosedTriangleGeometry,smoothSilhouetteMask,estimateMaskEdgeColor,decontaminateMaskEdges,estimatePhotoReliefField,extractColorRegions,analyzeMaskPart,fitMaskPrimitive,analyzePartRelationships,isPrimitiveSupportEligible,buildPartAssemblies} from './worldforge-reference-modeler.mjs';

test('photo relief smoothing keeps the silhouette and produces a watertight closed shell',()=>{
 const width=7,height=7,alpha=new Uint8Array(width*height);alpha.fill(0);
 for(let y=1;y<6;y++)for(let x=1;x<6;x++)alpha[y*width+x]=255;
 const rgba=new Uint8ClampedArray(width*height*4);for(let i=0;i<width*height;i++){rgba[i*4]=120;rgba[i*4+1]=130;rgba[i*4+2]=140;rgba[i*4+3]=255}
 const geometry=buildReliefMaskGeometry({width,height,data:rgba},alpha,width,height,{depth:.2,maxCells:1000,worldWidth:2,worldHeight:2});
 assert.equal(geometry.topologyAudit.closed,true);
 assert.equal(geometry.topologyAudit.boundaryEdges,0);
 assert.equal(geometry.topologyAudit.nonManifoldEdges,0);
 assert.equal(geometry.smoothing.passes,2);
 assert.ok(geometry.vertexCount>0&&geometry.triangleCount>0);
});

test('Catmull-Rom creates smooth samples and preserves endpoints',()=>{
 const p=[{x:0,y:0},{x:1,y:1},{x:2,y:0}];const s=resampleCatmullRom(p,4);
 assert.equal(s.length,9);assert.deepEqual([s[0].x,s[0].y],[0,0]);assert.deepEqual([s.at(-1).x,s.at(-1).y],[2,0]);
});
test('sweep geometry stays inside a predictable polygon budget',()=>{
 const g=buildSweepGeometry({points:[{x:0,y:0},{x:1,y:1},{x:2,y:0}],radius:.1,radialSegments:8,curveSegments:8,maxTriangles:500});
 assert.ok(g.vertexCount>0);assert.ok(g.triangleCount<=500);assert.equal(g.indices.length,g.triangleCount*3);
});
test('closed reference outline becomes a watertight extruded prism',()=>{
 const g=buildExtrudedPolygonGeometry({points:[{x:0,y:0},{x:2,y:0},{x:2,y:1},{x:0,y:1}],depth:.2});
 assert.equal(g.vertexCount,8);assert.equal(g.triangleCount,12);
});
test('invalid or self-intersecting outlines are rejected',()=>{
 assert.throws(()=>buildExtrudedPolygonGeometry({points:[{x:0,y:0},{x:1,y:1}]}),/three/);
 assert.throws(()=>buildExtrudedPolygonGeometry({points:[{x:0,y:0},{x:1,y:1},{x:0,y:1},{x:1,y:0}]}),/simple|area/i);
});

const rgba=(rows)=>{const height=rows.length,width=rows[0].length,data=new Uint8ClampedArray(width*height*4);rows.forEach((row,y)=>row.forEach((c,x)=>data.set([...c,255],(y*width+x)*4)));return {width,height,data}};
test('local background segmentation removes connected colour region and preserves marked subject',()=>{
 const bg=[20,180,30],fg=[180,40,30],im=rgba([[bg,bg,bg,bg],[bg,fg,fg,bg],[bg,fg,fg,bg],[bg,bg,bg,bg]]);
 const mask=segmentBackground(im,{backgroundSeeds:[{x:0,y:0}],foregroundSeeds:[{x:1,y:1}],tolerance:8,feather:0});
 assert.equal(mask[0],0);assert.equal(mask[5],255);assert.equal(mask[6],255);
});
test('local segmentation supports multiple background colours',()=>{
 const a=[0,0,0],b=[255,255,255],fg=[220,20,20],im=rgba([[a,a,fg,b],[a,fg,fg,b],[a,a,fg,b]]);
 const mask=segmentBackground(im,{backgroundSeeds:[{x:0,y:0},{x:3,y:0}],tolerance:4,feather:0});
 assert.equal(mask[0],0);assert.equal(mask[3],0);assert.equal(mask[5],255);
});
test('alpha mask preserves RGB and modifies transparency',()=>{
 const im=rgba([[[10,20,30],[40,50,60]]]),out=applyAlphaMask(im,new Uint8Array([0,128]));
 assert.deepEqual([...out.data],[10,20,30,0,40,50,60,128]);
});
test('segmentation validates inputs',()=>{
 const im=rgba([[[0,0,0]]]);assert.throws(()=>segmentBackground(im),/точку/);
 assert.throws(()=>segmentBackground({width:1,height:1,data:new Uint8Array(2)},{backgroundSeeds:[{x:0,y:0}]}),/RGBA/);
});

test('alpha mask extracts a simplified closed silhouette contour',()=>{
 const mask=new Uint8Array(8*6);for(let y=1;y<5;y++)for(let x=2;x<6;x++)mask[y*8+x]=255;
 const contours=extractMaskContours(mask,8,6,{minArea:1,simplify:0});
 assert.equal(contours.length,1);assert.equal(contours[0].area,16);assert.equal(contours[0].points.length,4);
});

test('automatic perimeter segmentation removes uniform background without seeds',()=>{const bg=[240,240,240],fg=[30,80,180],im=rgba([[bg,bg,bg,bg,bg,bg],[bg,bg,fg,fg,bg,bg],[bg,fg,fg,fg,fg,bg],[bg,bg,fg,fg,bg,bg],[bg,bg,bg,bg,bg,bg]]);const m=segmentBackgroundAuto(im,{tolerance:12,feather:0});assert.equal(m[0],0);assert.equal(m[14],255);assert.equal(m[13],255)});
test('automatic segmentation rejects malformed image data',()=>assert.throws(()=>segmentBackgroundAuto({width:2,height:2,data:new Uint8Array(3)}),/RGBA/));

test('contour topology distinguishes solid, hole and nested island',()=>{
 const rect=(x,y,w,h,area)=>({area,points:[{x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h}]});
 const c=classifyMaskContours([rect(0,0,20,20,400),rect(5,5,10,10,100),rect(8,8,4,4,16)]);
 assert.deepEqual(c.map(x=>x.kind),['solid','hole','solid']);
 assert.deepEqual(c.map(x=>x.nestingDepth),[0,1,2]);
});

test('alpha mask components split disconnected foreground islands',()=>{
 const a=new Uint8Array(7*5);a[1*7+1]=255;a[1*7+2]=255;a[3*7+5]=255;
 const c=extractMaskComponents(a,7,5,{minArea:1});
 assert.equal(c.length,2);assert.deepEqual(c.map(x=>x.area),[2,1]);
});
test('mask extrusion preserves a real through-hole in its occupancy grid',()=>{
 const w=5,h=5,a=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(!(x===2&&y===2))a[y*w+x]=255;
 const g=buildExtrudedMaskGeometry(a,w,h,{depth:.2,maxCells:100});
 assert.equal(g.gridWidth,5);assert.equal(g.gridHeight,5);assert.equal(g.occupiedCells,24);
 assert.equal(g.indices.length,g.triangleCount*3);assert.ok(g.triangleCount>24*4);
});
test('mask extrusion respects component bounds and rejects empty masks',()=>{
 const a=new Uint8Array(100);a[5*10+5]=255;a[5*10+6]=255;
 const g=buildExtrudedMaskGeometry(a,10,10,{bounds:{minX:5,minY:5,maxX:7,maxY:6},worldWidth:2,worldHeight:1});
 assert.equal(g.gridWidth,2);assert.equal(g.gridHeight,1);assert.equal(g.occupiedCells,2);
 assert.throws(()=>buildExtrudedMaskGeometry(new Uint8Array(4),2,2),/не содержит/);
});

test('photo-derived relief creates a closed variable-depth solid from image luminance',()=>{
 const w=3,h=2,rgba=new Uint8ClampedArray(w*h*4),alpha=new Uint8Array(w*h);alpha.fill(255);
 for(let i=0;i<w*h;i++){rgba[i*4]=i*40;rgba[i*4+1]=i*40;rgba[i*4+2]=i*40;rgba[i*4+3]=255}
 const g=buildReliefMaskGeometry({width:w,height:h,data:rgba},alpha,w,h,{depth:.2,maxCells:20});
 assert.equal(g.occupiedCells,6);assert.equal(g.gridWidth,3);assert.ok(g.vertexCount>0);assert.ok(g.triangleCount>g.occupiedCells*2);
 assert.ok(g.depthRange.max>g.depthRange.min);
});
test('relief surface shares smoothed vertices and removes internal voxel walls',()=>{
 const w=2,h=1,rgba=new Uint8ClampedArray(w*h*4),alpha=new Uint8Array(w*h);alpha.fill(255);
 rgba.set([0,0,0,255],0);rgba.set([255,255,255,255],4);
 const g=buildReliefMaskGeometry({width:w,height:h,data:rgba},alpha,w,h,{depth:.2,maxCells:10,worldWidth:2,worldHeight:1});
 // Two adjacent cells: top + bottom + six outside wall quads; no internal wall.
 assert.equal(g.triangleCount,20);
 let sharedTop=0;for(let i=0;i<g.positions.length;i+=3)if(Math.abs(g.positions[i])<1e-8&&g.positions[i+2]>-.099)sharedTop++;
 assert.equal(sharedTop,2);
});
test('smoothed relief keeps a through-hole and seals its inner walls',()=>{
 const w=3,h=3,rgba=new Uint8ClampedArray(w*h*4),alpha=new Uint8Array(w*h);alpha.fill(255);alpha[4]=0;
 for(let i=0;i<w*h;i++){rgba[i*4]=100;rgba[i*4+1]=100;rgba[i*4+2]=100;rgba[i*4+3]=255}
 const g=buildReliefMaskGeometry({width:w,height:h,data:rgba},alpha,w,h,{depth:.2,maxCells:20});
 assert.equal(g.occupiedCells,8);
 assert.ok(g.triangleCount>=8*4);
});
test('edge-aware relief field smooths mild texture but retains strong boundaries',()=>{
 const w=5,h=3,lum=new Float32Array(w*h),solid=new Uint8Array(w*h);solid.fill(1);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)lum[y*w+x]=x<2?.2+(y===1?.025:0):.8+(y===1?-.025:0);
 const field=estimatePhotoReliefField(lum,solid,w,h);
 assert.ok(field[1*w+1]<field[1*w+3]);
 assert.ok(Math.abs(field[1*w+1]-field[1*w+3])>.4);
 assert.ok(field.every(v=>v>=0&&v<=1));
});
test('edge-aware relief field rejects invalid dimensions and strengths',()=>{
 assert.throws(()=>estimatePhotoReliefField(new Float32Array(3),new Uint8Array(4),2,2),/карты глубины/);
 assert.throws(()=>estimatePhotoReliefField(new Float32Array(4),new Uint8Array(4),2,2,{edgeStrength:2}),/Сила деталей/);
});
test('photo-derived relief rejects mismatched image and mask dimensions',()=>{
 const a=new Uint8Array(4),rgba=new Uint8ClampedArray(16);
 assert.throws(()=>buildReliefMaskGeometry({width:1,height:1,data:rgba},a,2,2),/не совпадает/);
});

test('photo colour regions split adjacent contrasting parts and retain every foreground pixel',()=>{
 const w=4,h=2,rgba=new Uint8ClampedArray(w*h*4),alpha=new Uint8Array(w*h);alpha.fill(255);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,v=x<2?20:220;rgba[i]=v;rgba[i+1]=v;rgba[i+2]=v;rgba[i+3]=255}
 const regions=extractColorRegions({width:w,height:h,data:rgba},alpha,w,h,{threshold:40,minArea:1,maxRegions:8});
 assert.equal(regions.length,2);assert.deepEqual(regions.map(r=>r.area),[4,4]);assert.equal(regions.reduce((n,r)=>n+r.area,0),w*h);
});
test('photo colour region overflow merges clusters without losing mask pixels',()=>{
 const w=6,h=1,rgba=new Uint8ClampedArray(w*4),alpha=new Uint8Array(w);alpha.fill(255);
 for(let x=0;x<w;x++){rgba[x*4]=x*40;rgba[x*4+1]=0;rgba[x*4+2]=0;rgba[x*4+3]=255}
 const regions=extractColorRegions({width:w,height:h,data:rgba},alpha,w,h,{threshold:1,minArea:1,maxRegions:2});
 assert.ok(regions.length<=2);assert.equal(regions.reduce((n,r)=>n+r.area,0),w);
});
test('photo colour regions reject mismatched image and alpha dimensions',()=>{
 assert.throws(()=>extractColorRegions({width:1,height:1,data:new Uint8ClampedArray(4)},new Uint8Array(2),1,1),/альфа-маска/);
});

test('shape analysis recognizes compact round mask regions',()=>{
 const w=7,h=7,a=new Uint8Array(w*h);
 for(let y=1;y<6;y++)for(let x=1;x<6;x++)if((x-3)*(x-3)+(y-3)*(y-3)<=6)a[y*w+x]=255;
 const d=analyzeMaskPart(a,w,h);
 assert.equal(d.kind,'round');assert.ok(d.circularity>.5);assert.ok(d.confidence>=.5);
});
test('shape analysis estimates principal axis for elongated regions',()=>{
 const w=12,h=6,a=new Uint8Array(w*h);
 for(let y=2;y<4;y++)for(let x=1;x<11;x++)a[y*w+x]=255;
 const d=analyzeMaskPart(a,w,h);
 assert.equal(d.kind,'elongated');assert.ok(d.aspectRatio>=2.4);assert.ok(Math.abs(d.orientationDegrees)<5);
});
test('shape analysis handles empty masks and rejects malformed masks',()=>{
 assert.equal(analyzeMaskPart(new Uint8Array(4),2,2).kind,'empty');
 assert.throws(()=>analyzeMaskPart(new Uint8Array(2),2,2),/маска/);
});

test('primitive fitting selects oriented box for rectangular masks',()=>{
 const w=16,h=10,a=new Uint8Array(w*h);for(let y=3;y<7;y++)for(let x=2;x<14;x++)a[y*w+x]=255;
 const fit=fitMaskPrimitive(a,w,h);assert.equal(fit.type,'oriented-box');assert.ok(fit.iou>.9);
});
test('primitive fitting returns a bounded score and dimensions for round masks',()=>{
 const w=13,h=13,a=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)if((x-6)**2+(y-6)**2<=25)a[y*w+x]=255;
 const fit=fitMaskPrimitive(a,w,h);assert.ok(['ellipse','capsule','oriented-box'].includes(fit.type));assert.ok(fit.iou>0&&fit.iou<=1);assert.ok(fit.dimensions.major>=fit.dimensions.minor);
});

test('part relationship graph detects touching and near components',()=>{
 const w=8,h=5,a=new Uint8Array(w*h),b=new Uint8Array(w*h),c=new Uint8Array(w*h);
 for(let y=1;y<4;y++){a[y*w+1]=255;a[y*w+2]=255;b[y*w+3]=255;b[y*w+4]=255;c[y*w+6]=255;}
 const graph=analyzePartRelationships([a,b,c],w,h,{nearDistance:2});
 assert.equal(graph.relationships[0].relation,'touching');assert.equal(graph.relationships[0].sharedBoundary,3);
 assert.ok(graph.relationships.some(e=>e.from===1&&e.to===2&&e.relation==='near'));
});
test('part relationship graph rejects overlapping masks',()=>{
 const a=new Uint8Array([255]),b=new Uint8Array([255]);
 assert.throws(()=>analyzePartRelationships([a,b],1,1),/пересекаются/);
});

test('primitive support promotion requires a high-confidence valid fit',()=>{
 const fit={type:'oriented-box',confidence:.9,dimensions:{major:12,minor:4}};
 assert.equal(isPrimitiveSupportEligible(fit),true);
 assert.equal(isPrimitiveSupportEligible({...fit,confidence:.85}),false);
 assert.equal(isPrimitiveSupportEligible({...fit,type:'none'}),false);
 assert.equal(isPrimitiveSupportEligible({...fit,dimensions:{major:0,minor:4}}),false);
 assert.throws(()=>isPrimitiveSupportEligible(fit,{minConfidence:2}),/Порог/);
});

test('part assembly grouping creates connected groups and preserves isolated parts',()=>{
 const groups=buildPartAssemblies(5,[{from:0,to:1},{from:1,to:2},{from:3,to:4}]);
 assert.deepEqual(groups,[{id:0,parts:[0,1,2],connected:true},{id:1,parts:[3,4],connected:true}]);
 assert.deepEqual(buildPartAssemblies(3,[{from:0,to:1}]),[{id:0,parts:[0,1],connected:true},{id:1,parts:[2],connected:false}]);
});
test('part assembly grouping rejects invalid relationship endpoints',()=>{
 assert.throws(()=>buildPartAssemblies(2,[{from:0,to:2}]),/неизвестную часть/);
});

test('MP5-style relief shell fills front-to-back volume and seals inner and outer walls',()=>{
 const w=5,h=5,rgba=new Uint8ClampedArray(w*h*4),alpha=new Uint8Array(w*h);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x;
  if(!(x===2&&y===2))alpha[i]=255;
  const shade=x<2?45:x>2?210:125;
  rgba.set([shade,shade,shade,255],i*4);
 }
 const depth=.28;
 const g=buildReliefMaskGeometry({width:w,height:h,data:rgba},alpha,w,h,{depth,maxCells:100,worldWidth:2,worldHeight:2});
 const audit=auditClosedTriangleGeometry(g.positions,g.indices);
 assert.equal(audit.closed,true);
 assert.equal(audit.boundaryEdges,0);
 assert.equal(audit.nonManifoldEdges,0);
 assert.equal(g.occupiedCells,24);
 const zs=g.positions.filter((_,i)=>i%3===2);
 assert.ok(Math.max(...zs)-Math.min(...zs)>=depth*.99);
 assert.equal(g.smoothing.passes,2);
 assert.ok(g.smoothing.strength>0);
});

test('diagonally touching photo-mask islands remain separate watertight shells',()=>{
 const w=3,h=3,alpha=new Uint8Array(w*h),rgba=new Uint8ClampedArray(w*h*4);
 alpha[0]=255;alpha[4]=255;
 for(let i=0;i<w*h;i++)rgba.set([110+i*5,120,130,255],i*4);
 const g=buildReliefMaskGeometry({width:w,height:h,data:rgba},alpha,w,h,{depth:.2,maxCells:100,worldWidth:1,worldHeight:1});
 const audit=auditClosedTriangleGeometry(g.positions,g.indices);
 assert.equal(g.occupiedCells,2);
 assert.equal(audit.closed,true);
 assert.equal(audit.boundaryEdges,0);
 assert.equal(audit.nonManifoldEdges,0);
});

test('local diagonal contacts stay split even inside one globally connected silhouette',()=>{
 const w=5,h=5,alpha=new Uint8Array(w*h),rgba=new Uint8ClampedArray(w*h*4);
 const cells=[[1,1],[2,2],[0,1],[0,2],[0,3],[1,3],[2,3],[3,3],[4,3],[4,2],[4,1],[3,1],[3,0],[2,0]];
 for(const [x,y] of cells)alpha[y*w+x]=255;
 for(let i=0;i<w*h;i++)rgba.set([120,130,140,255],i*4);
 const g=buildReliefMaskGeometry({width:w,height:h,data:rgba},alpha,w,h,{depth:.2,maxCells:100,worldWidth:1,worldHeight:1});
 const audit=auditClosedTriangleGeometry(g.positions,g.indices);
 assert.equal(g.occupiedCells,cells.length);
 assert.equal(audit.closed,true);
 assert.equal(audit.boundaryEdges,0);
 assert.equal(audit.nonManifoldEdges,0);
});


test('rear sheet mirrors the photo while the front sheet keeps the original UV orientation',()=>{
 const w=3,h=2,rgba=new Uint8ClampedArray(w*h*4),alpha=new Uint8Array(w*h);alpha.fill(255);
 for(let i=0;i<w*h;i++)rgba.set([90,110,130,255],i*4);
 const g=buildReliefMaskGeometry({width:w,height:h,data:rgba},alpha,w,h,{depth:.2,maxCells:20,worldWidth:3,worldHeight:2});
 const front=g.positions.findIndex((v,i)=>i%3===0&&Math.abs(v+1.5)<1e-8&&g.positions[i+2]>-.1);
 const back=g.positions.findIndex((v,i)=>i%3===0&&Math.abs(v+1.5)<1e-8&&Math.abs(g.positions[i+2]+.1)<1e-8);
 assert.ok(front>=0&&back>=0);
 assert.ok(Math.abs(g.uvs[(front/3)*2]-0)<1e-8);
 assert.ok(Math.abs(g.uvs[(back/3)*2]-1)<1e-8);
 assert.equal(g.topologyAudit.closed,true);
});


test('silhouette smoothing removes isolated cutout spikes while retaining a solid body',()=>{
 const w=5,h=5,a=new Uint8Array(w*h);
 for(let y=0;y<3;y++)for(let x=0;x<3;x++)a[y*w+x]=255;
 a[4*w+4]=255;
 const smoothed=smoothSilhouetteMask(a,w,h,{passes:1});
 assert.equal(smoothed[4*w+4],0);
 assert.equal(smoothed[1*w+1],255);
 assert.equal(smoothed.length,a.length);
});

test('mirrored photo shell separates surface and edge material ranges and samples edge colour',()=>{
 const w=4,h=3,rgba=new Uint8ClampedArray(w*h*4),alpha=new Uint8Array(w*h);alpha.fill(255);
 for(let i=0;i<w*h;i++)rgba.set([40,80,120,255],i*4);
 const g=buildReliefMaskGeometry({width:w,height:h,data:rgba},alpha,w,h,{depth:.2,maxCells:40,worldWidth:2,worldHeight:1});
 assert.ok(g.surfaceIndexCount>0&&g.sideIndexCount>0);
 assert.equal(g.surfaceIndexCount+g.sideIndexCount,g.indices.length);
 assert.ok(g.edgeColor.every(v=>Number.isFinite(v)&&v>=0&&v<=1));
 assert.ok(Math.abs(g.edgeColor[0]-40/255)<1e-8);
 assert.equal(g.topologyAudit.closed,true);
});


test('edge fill samples the interior base colour instead of anti-aliased background pixels',()=>{
 const w=3,h=3,rgba=new Uint8ClampedArray(w*h*4),alpha=new Uint8Array(w*h);alpha.fill(255);
 for(let i=0;i<w*h;i++)rgba.set([220,220,220,255],i*4);
 rgba.set([20,30,40,255],(1*w+1)*4);
 const edge=estimateMaskEdgeColor({width:w,height:h,data:rgba},alpha,w,h);
 assert.ok(Math.abs(edge[0]-20/255)<1e-8);
 assert.ok(Math.abs(edge[1]-30/255)<1e-8);
 assert.ok(Math.abs(edge[2]-40/255)<1e-8);
});


test('silhouette RGB decontamination removes bright background fringe from the cut edge',()=>{
 const w=3,h=3,rgba=new Uint8ClampedArray(w*h*4),alpha=new Uint8Array(w*h);alpha.fill(255);
 for(let i=0;i<w*h;i++)rgba.set([230,230,230,255],i*4);
 rgba.set([25,35,45,255],(1*w+1)*4);
 const clean=decontaminateMaskEdges({width:w,height:h,data:rgba},alpha,w,h);
 assert.deepEqual([...clean.data.slice(0,3)],[25,35,45]);
 assert.deepEqual([...clean.data.slice((1*w+1)*4,(1*w+1)*4+3)],[25,35,45]);
});

test('parametric lathe creates a capped watertight rotational solid',()=>{
 const profile=[{radius:.22,height:0},{radius:.25,height:.08},{radius:.18,height:.5},{radius:.12,height:.8},{radius:.16,height:.92}];
 const g=buildLatheGeometry({profile,segments:32});
 const audit=auditClosedTriangleGeometry(g.positions,g.indices);
 assert.equal(g.segments,32);
 assert.equal(g.triangleCount,2*32*profile.length);
 assert.equal(audit.closed,true);
 assert.equal(audit.boundaryEdges,0);
 assert.equal(audit.nonManifoldEdges,0);
});
test('lathe end caps face outward rather than becoming invisible from outside',()=>{
 const g=buildLatheGeometry({profile:[{radius:.3,height:0},{radius:.2,height:1}],segments:16});
 const ys=g.positions.filter((_,i)=>i%3===1),minY=Math.min(...ys),maxY=Math.max(...ys);
 let bottomNormal=0,topNormal=0;
 for(let i=0;i<g.indices.length;i+=3){
  const ids=g.indices.slice(i,i+3),p=ids.map(id=>[g.positions[id*3],g.positions[id*3+1],g.positions[id*3+2]]);
  if(!p.every(v=>Math.abs(v[1]-minY)<1e-8)&&!p.every(v=>Math.abs(v[1]-maxY)<1e-8))continue;
  const a=p[0],b=p[1],c=p[2],u=b.map((v,k)=>v-a[k]),v=c.map((q,k)=>q-a[k]);
  const ny=u[2]*v[0]-u[0]*v[2];
  if(p.every(q=>Math.abs(q[1]-minY)<1e-8))bottomNormal+=ny;
  if(p.every(q=>Math.abs(q[1]-maxY)<1e-8))topNormal+=ny;
 }
 assert.ok(bottomNormal<0,'bottom cap must face down');
 assert.ok(topNormal>0,'top cap must face up');
});
test('lathe rejects invalid, reversed or over-budget profiles',()=>{
 assert.throws(()=>buildLatheGeometry({profile:[{radius:0,height:0},{radius:1,height:1}]}),/positive/);
 assert.throws(()=>buildLatheGeometry({profile:[{radius:1,height:1},{radius:1,height:0}]}),/ascending/);
 assert.throws(()=>buildLatheGeometry({profile:[{radius:1,height:0}]}),/2–64/);
 assert.throws(()=>buildLatheGeometry({profile:[{radius:1,height:0},{radius:1,height:1}],segments:48,maxTriangles:10}),/budget/);
 assert.throws(()=>buildLatheGeometry({profile:[{radius:1,height:0},{radius:1,height:1}],segments:NaN}),/finite/);
});

test("NURBS de Boor sampling preserves endpoints and responds to rational weights", async () => {
  const { resampleNurbs, buildSweepGeometry } = await import("./worldforge-reference-modeler.mjs");
  const points = [{x:0,y:0,z:0},{x:1,y:2,z:0},{x:2,y:2,z:0},{x:3,y:0,z:0}];
  const curve = resampleNurbs(points, 8, 3);
  assert.equal(curve.length, 9);
  assert.deepEqual(curve[0], points[0]);
  assert.deepEqual(curve.at(-1), points.at(-1));
  assert.ok(curve.every(point => [point.x,point.y,point.z].every(Number.isFinite)));
  const weighted = resampleNurbs(points, 8, 3, [1,4,1,1]);
  assert.notDeepEqual(weighted[4], curve[4]);
  const sweep = buildSweepGeometry({points,radius:.05,curveMethod:"nurbs",degree:3,curveSegments:8});
  assert.ok(sweep.triangleCount > 0);
  assert.ok(sweep.uvs.every(Number.isFinite));
  assert.throws(()=>resampleNurbs(points,8,3,[1,0,1,1]),/weights/i);
});


test('persistent project automation follows the selected shared project and remains modeler-owned',()=>{
 const page=readFileSync(new URL('./worldforge-reference.html',import.meta.url),'utf8');
 const runner=readFileSync(new URL('../../scripts/worldforge-github-runner.mjs',import.meta.url),'utf8');
 const workflow=readFileSync(new URL('../../.github/workflows/worldforge-github-runner.yml',import.meta.url),'utf8');
 assert.match(page,/get automationProfile\(\)\{return Object\.freeze\(\{schema:"solo\.worldforge\.automation\/v1",projectId:activeModelId/);
 assert.doesNotMatch(page,/Persistent WorldForge automation is locked to the original TEC-9 R4 project/);
 assert.match(runner,/WORLDFORGE_PROJECT_ID/);
 assert.match(runner,/selected project/);
 assert.match(page,/async inspectAutomation\(\)[\s\S]*?execute\(\{op:"AUTOPILOT\.INSPECT"\}\)/);
 assert.match(page,/async runAutomationStage\(\)[\s\S]*?execute\(\{op:profile\.executionCommand\}\)/);
 assert.match(page,/after\.completed<=before\.completed/);
 assert.match(page,/manualGates:\["references","blockout","high-poly","visual-review","acceptance"\]/);
 assert.match(runner, /__WORLDFORGE_WORKSPACE__\.runAutomationStage\(\)/);
 assert.doesNotMatch(runner,/worldForgeCommandCenter\.execute\(\{ op: "AUTOPILOT\.RUN_CURRENT_STAGE"/);
 assert.match(runner,/persistMainCheckpoint/);
 assert.match(runner,/PROJECT\.CHECKPOINT\.RESTORE/);
 assert.match(runner,/PROJECT\.SAVE/);
 assert.doesNotMatch(runner,/restoreMfgCheckpoint\(data\)/);
 assert.match(runner,/WORLDFORGE_TEST_FIXTURE === "true"/);
 const database=readFileSync(new URL('./worldforge-command-database.mjs',import.meta.url),'utf8');
 const policy=readFileSync(new URL('./worldforge-command-only-policy.mjs',import.meta.url),'utf8');
 assert.match(database,/"PROJECT\.SAVE":\{status:"implemented",mutates:false\}/);
 assert.match(database,/"PROJECT\.CHECKPOINT\.RESTORE":\{status:"implemented",mutates:true/);
 assert.match(database,/"PROJECT\.OPEN_SHARED":\{status:"implemented",mutates:true\}/);
 assert.match(page,/op==='PROJECT\.OPEN_SHARED'/);
 assert.match(page,/worldForgeWorkspaceInternal\.importGLBBase64/);
 assert.match(policy,/export const DIRECT_MUTATORS = new Set\([\s\S]*"save_project"/);
 assert.match(workflow,/workflow_dispatch:/);
 assert.doesNotMatch(workflow,/^  push:/m,'runner must not execute on every repository push');
 assert.doesNotMatch(page,/id=["']worldForgeAutomation(?:Run|Start|Continue)/i,'automation must not add user-facing controls');
});
