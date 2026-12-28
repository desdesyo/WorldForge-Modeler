import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const html=readFileSync(new URL("./worldforge-reference.html",import.meta.url),"utf8");
const index=JSON.parse(readFileSync(new URL("./generated/worldforge-projects/index.json",import.meta.url),"utf8"));
const metadata=JSON.parse(readFileSync(new URL("./generated/worldforge-projects/tec9-authored-r2/metadata.json",import.meta.url),"utf8"));

test("fresh authored TEC-9 is visible in the shared project picker",()=>{
 const project=index.projects.find(item=>item.id==="tec9-authored-r2");
 assert.ok(project);
 assert.equal(project.sourceModel,"tec9");
 assert.equal(project.modelId,"solo-tec9-exterior-r2");
 assert.ok(!index.hiddenProjects?.includes(project.id));
 assert.equal(metadata.id,project.id);
 assert.equal(metadata.sourceModel,"tec9");
 assert.equal(metadata.modelId,project.modelId);
 assert.ok(metadata.metadata.componentCount>=24);
});

test("shared project loader opens the native TEC-9 generator for preview and editing",()=>{
 assert.match(html,/if\(id==="tec9-authored-r2"\)/);
 assert.match(html,/openModel\("tec9"\)/);
 assert.match(html,/nativeAuthored:true/);
 assert.match(html,/activeModelRoot\.getChildMeshes\(false\)\.some\(mesh=>mesh\.getTotalVertices\?\.\(\)>0\)/);
});
