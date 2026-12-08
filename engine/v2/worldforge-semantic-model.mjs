// Semantic identity and camera-independent spatial references for editable WorldForge projects.
export const WORLDFORGE_SEMANTIC_SCHEMA = "solo.worldforge.semantic/v1";
const plain = value => !!value && typeof value === "object" && !Array.isArray(value);
const axes = ["x", "y", "z"];
const finite = Number.isFinite;
const vector = (value, label) => {
  if (!plain(value) || !axes.every(axis => finite(value[axis]))) throw new TypeError(label + " must be a finite XYZ vector.");
  return value;
};
export function normalizeSemanticToken(value) {
  return String(value ?? "").normalize("NFKC").trim().toLocaleLowerCase("ru-RU").replace(/[ё]/g, "е").replace(/[\s_-]+/g, " ");
}
export function validateSemanticComponent(component) {
  if (!plain(component) || typeof component.id !== "string" || !component.id.trim()) throw new TypeError("Semantic component id is required.");
  if (typeof component.meshName !== "string" || !component.meshName.trim()) throw new TypeError("Semantic component meshName is required.");
  if (typeof component.label !== "string" || !component.label.trim()) throw new TypeError("Semantic component label is required.");
  if (!Array.isArray(component.aliases) || component.aliases.some(alias => typeof alias !== "string" || !alias.trim())) throw new TypeError("Semantic component aliases must be non-empty strings.");
  if (component.localCenter != null) vector(component.localCenter, "localCenter");
  if (component.dimensions != null && (!plain(component.dimensions) || !axes.every(axis => finite(component.dimensions[axis]) && component.dimensions[axis] > 0))) throw new TypeError("Component dimensions must be positive finite XYZ values.");
  if (component.frame != null) {
    if (!plain(component.frame)) throw new TypeError("Component frame must be an object.");
    vector(component.frame.forward, "frame.forward");
    vector(component.frame.up, "frame.up");
  }
  if (component.surfaces !== undefined && (!Array.isArray(component.surfaces) || component.surfaces.some(side => !["left","right","top","bottom","front","back"].includes(side)))) throw new TypeError("Unsupported semantic surface.");
  if (component.axisRoles != null) { if (!plain(component.axisRoles) || Object.entries(component.axisRoles).some(([role,axis]) => !["length","width","depth"].includes(role) || !["x","y","z"].includes(axis)) || new Set(Object.values(component.axisRoles)).size !== Object.values(component.axisRoles).length) throw new TypeError("Component axisRoles must map length/width/depth to distinct local XYZ axes."); }
  return component;
}
export function resolveSemanticComponent(components, reference) {
  if (!Array.isArray(components) || typeof reference !== "string" || !reference.trim()) throw new TypeError("Component lookup requires a list and a non-empty reference.");
  const token = normalizeSemanticToken(reference);
  const matches = components.filter(component => [component.id, component.meshName, component.label, ...(component.aliases || [])].some(value => normalizeSemanticToken(value) === token));
  if (matches.length === 1) return { status: "resolved", component: matches[0] };
  if (matches.length > 1) return { status: "ambiguous", candidates: matches.map(({id,label,meshName}) => ({id,label,meshName})) };
  return { status: "not-found", reference };
}
const AXIS_VECTORS={"+X":{x:1,y:0,z:0},"-X":{x:-1,y:0,z:0},"+Y":{x:0,y:1,z:0},"-Y":{x:0,y:-1,z:0},"+Z":{x:0,y:0,z:1},"-Z":{x:0,y:0,z:-1}};
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
export function validateSemanticFrame(frame={right:"+X",up:"+Y",forward:"+Z"}){
 if(!plain(frame))throw new TypeError("Object coordinate frame must be an object.");
 const normalized={};
 for(const key of ["right","up","forward"]){const value=String(frame[key]||"");const axis=value.startsWith("+")||value.startsWith("-")?value:"+"+value;if(!AXIS_VECTORS[axis])throw new TypeError("Invalid object "+key+" axis: "+value);normalized[key]=axis;}
 const right=AXIS_VECTORS[normalized.right],up=AXIS_VECTORS[normalized.up],forward=AXIS_VECTORS[normalized.forward];
 if(Math.abs(dot(right,up))>1e-6||Math.abs(dot(right,forward))>1e-6||Math.abs(dot(up,forward))>1e-6)throw new TypeError("Object coordinate axes must be perpendicular.");
 const handedness=dot(cross(right,up),forward);
 if(handedness<.999)throw new TypeError("Object coordinate frame must be right-handed.");
 return normalized;
}
export function semanticSurfaceFrame(side,coordinateFrame={right:"+X",up:"+Y",forward:"+Z"}){
 const frame=validateSemanticFrame(coordinateFrame),right=AXIS_VECTORS[frame.right],up=AXIS_VECTORS[frame.up],forward=AXIS_VECTORS[frame.forward];
 const neg=v=>({x:v.x===0?0:-v.x,y:v.y===0?0:-v.y,z:v.z===0?0:-v.z});
 const frames={
  left:{normal:neg(right),tangent:forward,up},
  right:{normal:right,tangent:neg(forward),up},
  top:{normal:up,tangent:right,up:neg(forward)},
  bottom:{normal:neg(up),tangent:right,up:forward},
  front:{normal:forward,tangent:right,up},
  back:{normal:neg(forward),tangent:neg(right),up}
 };
 if(!frames[side])throw new TypeError("Unknown object-relative surface side: "+side);
 return {side,...frames[side],coordinateFrame:frame};
}
export function scaleForSemanticDimensions(currentDimensions, targetDimensions) {
  for (const [value,label] of [[currentDimensions,"currentDimensions"],[targetDimensions,"targetDimensions"]]) {
    if (!plain(value) || !axes.every(axis => finite(value[axis]) && value[axis] > 0)) throw new TypeError(label + " must contain positive finite XYZ dimensions.");
  }
  return Object.fromEntries(axes.map(axis => [axis, targetDimensions[axis] / currentDimensions[axis]]));
}
export function createSemanticModelIndex({modelId, name, frame = {right:"+X",up:"+Y",forward:"+Z",handedness:"right",units:"metres"}, components = [], revision = 1, updatedAt = Date.now()} = {}) {
  if (typeof modelId !== "string" || !modelId.trim()) throw new TypeError("Semantic modelId is required.");
  if (typeof name !== "string" || !name.trim()) throw new TypeError("Semantic model name is required.");
  if (!plain(frame)) throw new TypeError("Semantic model coordinate frame is invalid.");
  const normalizedFrame={...frame,...validateSemanticFrame(frame)};
  if (!Array.isArray(components)) throw new TypeError("Semantic components must be an array.");
  const validated = components.map(validateSemanticComponent);
  const ids = new Set();
  for (const component of validated) {
    if (ids.has(component.id)) throw new TypeError("Duplicate semantic component id: " + component.id);
    ids.add(component.id);
  }
  if (!Number.isInteger(revision) || revision < 1 || !finite(updatedAt)) throw new TypeError("Invalid semantic revision metadata.");
  return {schema:WORLDFORGE_SEMANTIC_SCHEMA,modelId,name,frame:normalizedFrame,components:validated,revision,updatedAt};
}
export function createSemanticChangeRecord({id, revision, targetComponentId, operation, before, after, userNote = "", createdAt = Date.now()} = {}) {
  if (typeof id !== "string" || !id.trim() || !Number.isInteger(revision) || revision < 1 || typeof targetComponentId !== "string" || !targetComponentId.trim() || typeof operation !== "string" || !operation.trim()) throw new TypeError("Semantic change record identity is incomplete.");
  if (!plain(before) || !plain(after) || typeof userNote !== "string" || !finite(createdAt)) throw new TypeError("Semantic change record payload is invalid.");
  return {id,revision,targetComponentId,operation,before,after,userNote,createdAt};
}
