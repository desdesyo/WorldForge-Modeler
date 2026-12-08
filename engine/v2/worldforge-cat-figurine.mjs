// Fully local parametric cat sculpture. All parts are authored triangle meshes;
// no remote 3D service, downloaded mesh, primitive placeholder or API key is used.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function loftY(rings, segments = 32) {
  if (!Array.isArray(rings) || rings.length < 3) throw new TypeError("Loft requires at least three profile rings.");
  const sides = Math.max(8, Math.min(64, Math.floor(segments)));
  const positions = [], indices = [];
  for (const ring of rings) {
    for (let j = 0; j < sides; j++) {
      const a = j / sides * TAU;
      positions.push(
        (ring.cx || 0) + ring.rx * Math.cos(a),
        ring.y,
        (ring.cz || 0) + ring.rz * Math.sin(a)
      );
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides;
      const c = (i + 1) * sides + j, d = (i + 1) * sides + (j + 1) % sides;
      indices.push(a, c, b, b, c, d);
    }
  }
  const bottom = positions.length / 3;
  positions.push(rings[0].cx || 0, rings[0].y, rings[0].cz || 0);
  const top = positions.length / 3;
  positions.push(rings.at(-1).cx || 0, rings.at(-1).y, rings.at(-1).cz || 0);
  for (let j = 0; j < sides; j++) {
    const next = (j + 1) % sides;
    indices.push(bottom, j, next);
    const a = (rings.length - 1) * sides + j, b = (rings.length - 1) * sides + next;
    indices.push(top, b, a);
  }
  return { positions, indices, vertexCount: positions.length / 3, triangleCount: indices.length / 3 };
}

function ellipsoid(center, radii, segments = 24, rings = 16) {
  const profile = [];
  for (let i = 0; i <= rings; i++) {
    const p = Math.PI * (0.025 + 0.95 * i / rings);
    const r = Math.sin(p);
    profile.push({
      y: center[1] + radii[1] * Math.cos(p),
      rx: Math.max(.0008, radii[0] * r),
      rz: Math.max(.0008, radii[2] * r),
      cx: center[0], cz: center[2]
    });
  }
  return loftY(profile.reverse(), segments);
}

function smoothPath(points, steps = 6) {
  const result = [];
  const get = i => points[clamp(i, 0, points.length - 1)];
  for (let i = 0; i < points.length - 1; i++) {
    const p0=get(i-1),p1=get(i),p2=get(i+1),p3=get(i+2);
    for (let j=0;j<steps;j++) {
      const t=j/steps,t2=t*t,t3=t2*t;
      result.push(p1.map((v,k)=>.5*((2*v)+(-p0[k]+p2[k])*t+(2*p0[k]-5*v+4*p2[k]-p3[k])*t2+(-p0[k]+3*v-3*p2[k]+p3[k])*t3)));
    }
  }
  result.push([...points.at(-1)]);
  return result;
}

function taperedTube(points, startRadius, endRadius, radial = 12, steps = 6) {
  const path = smoothPath(points, steps), positions = [], indices = [];
  const sides = Math.max(6, Math.min(24, radial));
  for (let i = 0; i < path.length; i++) {
    const p = path[i], prev = path[Math.max(0, i - 1)], next = path[Math.min(path.length - 1, i + 1)];
    let tx=next[0]-prev[0],ty=next[1]-prev[1],tz=next[2]-prev[2],len=Math.hypot(tx,ty,tz)||1;
    tx/=len;ty/=len;tz/=len;
    let ax=0,ay=1,az=0;if(Math.abs(ty)>.9){ax=1;ay=0;az=0}
    let nx=ty*az-tz*ay,ny=tz*ax-tx*az,nz=tx*ay-ty*ax,nl=Math.hypot(nx,ny,nz)||1;
    nx/=nl;ny/=nl;nz/=nl;
    const bx=ty*nz-tz*ny,by=tz*nx-tx*nz,bz=tx*ny-ty*nx;
    const t=i/Math.max(1,path.length-1),radius=startRadius+(endRadius-startRadius)*t;
    for(let j=0;j<sides;j++){
      const a=j/sides*TAU,c=Math.cos(a),s=Math.sin(a);
      positions.push(p[0]+radius*(nx*c+bx*s),p[1]+radius*(ny*c+by*s),p[2]+radius*(nz*c+bz*s));
      if(i<path.length-1){const q=i*sides+j,r=i*sides+(j+1)%sides;indices.push(q,r,q+sides,r,r+sides,q+sides)}
    }
  }
  const first=positions.length/3;positions.push(...path[0]);
  const last=positions.length/3;positions.push(...path.at(-1));
  for(let j=0;j<sides;j++){const n=(j+1)%sides;indices.push(first,n,j);const a=(path.length-1)*sides+j,b=(path.length-1)*sides+n;indices.push(last,a,b)}
  return {positions,indices,vertexCount:positions.length/3,triangleCount:indices.length/3};
}

function makeMesh(B, scene, root, name, geometry, material, role) {
  const mesh = new B.Mesh(name, scene), data = new B.VertexData();
  data.positions = geometry.positions; data.indices = geometry.indices; data.normals = [];
  B.VertexData.ComputeNormals(data.positions, data.indices, data.normals);
  data.applyToMesh(mesh, true);
  mesh.material = material; mesh.parent = root; mesh.isPickable = true;
  mesh.metadata = { worldForge: { role, vertexCount: geometry.vertexCount, triangleCount: geometry.triangleCount, offlineGenerated: true } };
  return mesh;
}

export function buildCatFigurineGeometry() {
  const parts = [];
  const add = (name, geometry, material, role) => parts.push({ name, geometry, material, role });
  const body = loftY([
    {y:.25,rx:.34,rz:.38,cz:-.05},{y:.34,rx:.48,rz:.48,cz:-.06},{y:.52,rx:.55,rz:.48,cz:-.08},
    {y:.78,rx:.54,rz:.43,cz:-.07},{y:1.02,rx:.48,rz:.39,cz:-.02},{y:1.25,rx:.43,rz:.36,cz:.02},
    {y:1.48,rx:.39,rz:.34,cz:.05},{y:1.68,rx:.34,rz:.31,cz:.09},{y:1.84,rx:.29,rz:.28,cz:.12}
  ], 40);
  add("Sculpted torso and chest", body, "bronze", "organic-torso");
  const neck = loftY([
    {y:1.38,rx:.30,rz:.29,cz:.18},{y:1.52,rx:.31,rz:.30,cz:.20},{y:1.68,rx:.29,rz:.28,cz:.22},
    {y:1.84,rx:.27,rz:.26,cz:.24},{y:2.00,rx:.25,rz:.24,cz:.25}
  ], 36);
  add("Neck transition", neck, "bronze", "organic-neck");
  const head = loftY([
    {y:1.88,rx:.16,rz:.18,cz:.31},{y:1.98,rx:.27,rz:.24,cz:.32},{y:2.12,rx:.37,rz:.29,cz:.31},
    {y:2.30,rx:.40,rz:.31,cz:.29},{y:2.48,rx:.34,rz:.28,cz:.27},{y:2.62,rx:.22,rz:.21,cz:.25},
    {y:2.67,rx:.10,rz:.12,cz:.24}
  ], 40);
  add("Sculpted head and jaw", head, "bronze", "organic-head");
  add("Left cheek", ellipsoid([-.19,2.04,.48],[.16,.115,.125],28,18), "bronze", "cheek");
  add("Right cheek", ellipsoid([.19,2.04,.48],[.16,.115,.125],28,18), "bronze", "cheek");
  add("Muzzle bridge", ellipsoid([0,2.15,.55],[.105,.14,.105],28,18), "bronze", "muzzle");
  add("Chin", ellipsoid([0,1.94,.53],[.11,.065,.08],24,14), "dark", "chin");

  for (const side of [-1,1]) {
    const x=side*.245;
    add((side<0?"Left":"Right")+" outer ear", loftY([
      {y:2.43,rx:.17,rz:.12,cx:x,cz:.22},{y:2.53,rx:.15,rz:.105,cx:x+side*.025,cz:.22},
      {y:2.68,rx:.105,rz:.075,cx:x+side*.055,cz:.20},{y:2.82,rx:.055,rz:.045,cx:x+side*.075,cz:.18},
      {y:2.90,rx:.0015,rz:.0015,cx:x+side*.085,cz:.17}
    ],24), "bronze", "ear-outer");
    add((side<0?"Left":"Right")+" inner ear", ellipsoid([x+side*.045,2.63,.275],[.085,.16,.018],20,12), "rose", "ear-inner");
    add((side<0?"Left":"Right")+" eye socket", ellipsoid([side*.18,2.27,.555],[.105,.073,.032],28,18), "dark", "eye-socket");
    add((side<0?"Left":"Right")+" eye", ellipsoid([side*.18,2.27,.582],[.073,.052,.026],28,18), "gold", "eye");
    add((side<0?"Left":"Right")+" pupil", ellipsoid([side*.18,2.27,.607],[.015,.045,.011],20,14), "black", "pupil");
    for(let whisker=0;whisker<3;whisker++){
      const y=2.02-whisker*.045;
      add((side<0?"Left":"Right")+" whisker "+(whisker+1), taperedTube([[side*.12,y,.56],[side*.30,y+.015,.62],[side*.48,y+(whisker-1)*.06,.61]],.006,.002,6,4), "dark", "whisker");
    }
  }
  add("Nose", ellipsoid([0,2.035,.65],[.052,.036,.03],24,14), "rose", "nose");
  add("Mouth", taperedTube([[0,2.00,.63],[0,1.965,.65],[-.055,1.95,.63]],.008,.004,6,4), "dark", "mouth-left");
  add("Mouth right", taperedTube([[0,1.965,.65],[.055,1.95,.63]],.008,.004,6,4), "dark", "mouth-right");

  for (const side of [-1,1]) {
    const x=side*.24;
    add((side<0?"Left":"Right")+" front leg", loftY([
      {y:.28,rx:.105,rz:.12,cx:x,cz:.30},{y:.45,rx:.10,rz:.11,cx:x,cz:.29},
      {y:.70,rx:.095,rz:.105,cx:x,cz:.27},{y:.94,rx:.105,rz:.12,cx:x*.92,cz:.24},
      {y:1.15,rx:.12,rz:.13,cx:x*.88,cz:.20}
    ],24), "bronze", "front-leg");
    add((side<0?"Left":"Right")+" front paw", loftY([
      {y:.16,rx:.14,rz:.18,cx:x,cz:.38},{y:.21,rx:.15,rz:.19,cx:x,cz:.37},
      {y:.29,rx:.13,rz:.16,cx:x,cz:.34},{y:.34,rx:.105,rz:.12,cx:x,cz:.31}
    ],24), "bronze", "front-paw");
    for(let toe=0;toe<3;toe++){
      const tx=x+(toe-1)*.075;
      add((side<0?"Left":"Right")+" toe "+(toe+1), ellipsoid([tx,.19,.51],[.045,.07,.075],16,10), "bronze", "toe");
    }
    add((side<0?"Left":"Right")+" haunch", ellipsoid([side*.35,.62,-.12],[.22,.40,.30],28,18), "bronze", "haunch");
    add((side<0?"Left":"Right")+" hind paw", loftY([
      {y:.14,rx:.17,rz:.22,cx:side*.35,cz:-.02},{y:.20,rx:.18,rz:.23,cx:side*.35,cz:-.04},
      {y:.30,rx:.15,rz:.19,cx:side*.34,cz:-.08},{y:.36,rx:.11,rz:.14,cx:side*.33,cz:-.10}
    ],24), "bronze", "hind-paw");
    for(let toe=0;toe<3;toe++){
      const tx=side*.35+(toe-1)*.085;
      add((side<0?"Left":"Right")+" hind toe "+(toe+1), ellipsoid([tx,.17,.13],[.05,.065,.085],16,10), "bronze", "hind-toe");
    }
  }
  add("Curved tapered tail", taperedTube([[.32,.54,-.37],[.57,.34,-.48],[.82,.29,-.43],[1.00,.42,-.30],[1.02,.68,-.16],[.90,.88,-.10]],.105,.045,16,8), "bronze", "tail");

  add("Pedestal lower foot", loftY([
    {y:.02,rx:.56,rz:.56},{y:.055,rx:.63,rz:.63},{y:.12,rx:.64,rz:.64},
    {y:.17,rx:.60,rz:.60},{y:.21,rx:.54,rz:.54}
  ],48), "base", "pedestal-foot");
  add("Pedestal upper bevel", loftY([
    {y:.20,rx:.54,rz:.54},{y:.24,rx:.57,rz:.57},{y:.28,rx:.55,rz:.55},
    {y:.31,rx:.49,rz:.49},{y:.33,rx:.46,rz:.46}
  ],48), "gold", "pedestal-bevel");
  add("Pedestal top deck", loftY([
    {y:.31,rx:.46,rz:.46},{y:.35,rx:.46,rz:.46},{y:.38,rx:.43,rz:.43}
  ],48), "base", "pedestal-deck");
  return parts;
}

export function createCatFigurine(BABYLON, scene, { parts: suppliedParts } = {}) {
  if (!BABYLON?.Mesh || !BABYLON?.VertexData || !scene) throw new TypeError("Babylon.js Mesh, VertexData and a scene are required.");
  const root = new BABYLON.TransformNode("SOLO Offline Cat Figurine", scene);
  const materials = {
    bronze: new BABYLON.PBRMaterial("Cat bronze", scene),
    dark: new BABYLON.PBRMaterial("Cat dark details", scene),
    black: new BABYLON.PBRMaterial("Cat pupils", scene),
    gold: new BABYLON.PBRMaterial("Cat gold accents", scene),
    rose: new BABYLON.PBRMaterial("Cat inner ear and nose", scene),
    base: new BABYLON.PBRMaterial("Cat pedestal", scene)
  };
  materials.bronze.albedoColor = new BABYLON.Color3(.34,.19,.095); materials.bronze.metallic=.72; materials.bronze.roughness=.31;
  materials.dark.albedoColor = new BABYLON.Color3(.055,.035,.025); materials.dark.metallic=.25; materials.dark.roughness=.48;
  materials.black.albedoColor = new BABYLON.Color3(.008,.009,.012); materials.black.metallic=.1; materials.black.roughness=.18;
  materials.gold.albedoColor = new BABYLON.Color3(.82,.53,.16); materials.gold.metallic=.8; materials.gold.roughness=.23;
  materials.rose.albedoColor = new BABYLON.Color3(.42,.12,.13); materials.rose.metallic=.18; materials.rose.roughness=.42;
  materials.base.albedoColor = new BABYLON.Color3(.12,.14,.17); materials.base.metallic=.68; materials.base.roughness=.29;
  const materialFor = key => materials[key] || materials.bronze;
  const parts = suppliedParts == null ? buildCatFigurineGeometry() : suppliedParts.map(part => {
    const positions = part.geometry?.positions;
    const indices = part.geometry?.indices;
    if ((!Array.isArray(positions) && !ArrayBuffer.isView(positions)) ||
        (!Array.isArray(indices) && !ArrayBuffer.isView(indices))) {
      throw new TypeError("Supplied cat part is missing its generated geometry buffers: " + String(part.name || "unnamed"));
    }
    return {
      name: String(part.name || "Cat part"),
      role: String(part.role || "sculpted-part"),
      material: String(part.material || "bronze"),
      geometry: {
        positions: Array.from(positions),
        indices: Array.from(indices),
        vertexCount: positions.length / 3,
        triangleCount: indices.length / 3
      }
    };
  });
  const meshes = parts.map(part => makeMesh(BABYLON,scene,root,part.name,part.geometry,materialFor(part.material),part.role));
  root.position.y = 0;
  root.metadata = { worldForge: { generator: "offline-parametric-sculpture", providerIndependent: true, partCount: meshes.length, triangleCount: meshes.reduce((sum,mesh)=>sum+(mesh.metadata?.worldForge?.triangleCount||0),0), pivot: "pedestal-bottom" } };
  return { root, meshes, components: parts.map(part=>({name:part.name,role:part.role,material:part.material})), metadata: root.metadata.worldForge };
}
