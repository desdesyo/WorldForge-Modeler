const LEVELS=['blueprint','geometry','assembly','visual','runtime'];
const RULES=[
 {id:'blueprint',level:'blueprint',patterns:[/worldforge-blueprint/,/worldforge-reference-store/,/worldforge\.html/]},
 {id:'cartography',level:'geometry',patterns:[/worldforge-cartography/,/worldforge-autonomous-cartographer/]},
 {id:'modeler',level:'geometry',patterns:[/worldforge-reference-modeler/,/worldforge-.*model/]},
 {id:'assembly',level:'assembly',patterns:[/worldforge-scene-assembler/,/worldforge-author-adapters/,/worldforge-artifact-contracts/,/worldforge-pipeline\.mjs/]},
 {id:'runtime',level:'runtime',patterns:[/worldforge-runtime/,/worldforge-runtime-handoff/,/worldforge-bridge/]},
 {id:'workflow',level:'blueprint',patterns:[/\.github\/workflows\/worldforge-/]}
];

export function createWorldForgeValidationReport({stage,level,subject,passed,expected=null,actual=null,sourceIds=[],entityIds=[],issues=[]}={}){
 if(!LEVELS.includes(level))throw new TypeError('Unknown WorldForge QA level.');
 if(typeof stage!=='string'||!stage||typeof subject!=='string'||!subject||typeof passed!=='boolean')throw new TypeError('QA report requires stage, subject and boolean result.');
 return {format:'solo-worldforge-validation-report',version:1,stage,level,subject,passed,expected,actual,sourceIds:[...sourceIds],entityIds:[...entityIds],issues:issues.map(issue=>typeof issue==='string'?{code:'validation-failed',message:issue}:({...issue})),createdAt:null};
}

export function classifyWorldForgeChanges(paths=[]){
 if(!Array.isArray(paths))throw new TypeError('Changed paths must be an array.');
 const normalized=paths.filter(path=>typeof path==='string').map(path=>path.replaceAll('\\','/'));
 const matched=new Set();
 for(const path of normalized)for(const rule of RULES)if(rule.patterns.some(pattern=>pattern.test(path)))matched.add(rule.id);
 return {paths:normalized,checks:RULES.filter(rule=>matched.has(rule.id)).map(rule=>({id:rule.id,level:rule.level})),unmatched:normalized.filter(path=>!RULES.some(rule=>rule.patterns.some(pattern=>pattern.test(path))))};
}

export function selectWorldForgeChecks(paths=[]){
 const classified=classifyWorldForgeChanges(paths);
 const checks=new Set(classified.checks.map(item=>item.id));
 const levels=new Set(classified.checks.map(item=>item.level));
 if(checks.has('blueprint')){checks.add('assembly');checks.add('runtime');levels.add('assembly');levels.add('runtime');}
 if(checks.has('cartography')){checks.add('assembly');checks.add('runtime');levels.add('assembly');levels.add('runtime');}
 if(checks.has('modeler'))checks.add('assembly');
 return {checks:[...checks],levels:LEVELS.filter(level=>levels.has(level)),unmatched:classified.unmatched};
}
