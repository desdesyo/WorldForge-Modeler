// Deterministic stage controller for WorldForge's mandatory authoring autopilot.
export const WORLDFORGE_AUTOPILOT_VERSION = "1.0.0";
export const WORLDFORGE_AUTOPILOT_STAGES = Object.freeze([
  {id:"method", label:"Выбор метода", action:"select_mfg_method"},
  {id:"references", label:"Референсы и масштаб", action:"verify_mfg_references"},
  {id:"blockout", label:"Blockout", action:"verify_mfg_blockout"},
  {id:"high-poly", label:"High Poly Master", action:"verify_mfg_high_poly"},
  {id:"low-poly", label:"Low Poly", action:"create_mfg_low_poly"},
  {id:"topology", label:"Топология", action:"inspect_mfg_topology"},
  {id:"uv", label:"UV", action:"validate_mfg_uv"},
  {id:"bake", label:"Запекание карт", action:"bake_mfg_textures"},
  {id:"pbr", label:"PBR", action:"inspect_mfg_pbr"},
  {id:"pipeline-audit", label:"Сводный аудит", action:"audit_mfg_pipeline"},
  {id:"export-roundtrip", label:"Экспорт и повторный импорт", action:"publish_current_model"},
  {id:"final-audit", label:"Финальный аудит", action:"audit_mfg_final"},
  {id:"visual-review", label:"Визуальная сверка", action:"confirm_visual_similarity"},
  {id:"acceptance", label:"Приёмка", action:"accept_artifact"}
]);
export function resolveWorldForgeAutopilot({passed={}, enforcement="blocking"}={}) {
  const stages=WORLDFORGE_AUTOPILOT_STAGES.map((stage,index)=>({...stage,order:index+1,complete:passed[stage.id]===true}));
  const firstIncomplete=stages.find(stage=>!stage.complete);
  const currentStage=firstIncomplete?.id||"complete";
  const allowedActions=firstIncomplete?new Set([firstIncomplete.action]):new Set();
  return {
    version:WORLDFORGE_AUTOPILOT_VERSION,
    enforcement,
    currentStage,
    currentStageLabel:firstIncomplete?.label||"Производство завершено",
    completed:stages.filter(stage=>stage.complete).length,
    total:stages.length,
    complete:!firstIncomplete,
    stages,
    allowedActions:[...allowedActions],
    blockedActions:stages.filter(stage=>!stage.complete&&stage.id!==currentStage).map(stage=>stage.action)
  };
}
export function isWorldForgeActionAllowed(state, action) {
  return state?.complete===true ? action==="accept_artifact" : state?.allowedActions?.includes(action)===true;
}

export function filterWorldForgeAutopilotPlan(plan, state, {activeModelId=null,requestedModelId=null}={}) {
  if(activeModelId&&requestedModelId&&activeModelId!==requestedModelId) {
    return {ok:false,reason:"Запрошенный специалист не совпадает с уже открытой моделью; автопилот не будет заменять активную модель.",plan:[]};
  }
  const currentIndex=state?.complete?WORLDFORGE_AUTOPILOT_STAGES.length:WORLDFORGE_AUTOPILOT_STAGES.findIndex(stage=>stage.id===state?.currentStage);
  if(currentIndex<0)return {ok:false,reason:"Не удалось определить текущий подтверждённый этап.",plan:[]};
  const stageIndex=new Map(WORLDFORGE_AUTOPILOT_STAGES.map((stage,index)=>[stage.action,index]));
  const filtered=(Array.isArray(plan)?plan:[]).filter(step=>{
    if(step.tool==="select_authored_specialist"&&activeModelId)return false;
    const index=stageIndex.get(step.tool);
    return index===undefined||index>=currentIndex;
  });
  return {ok:true,currentStage:state?.currentStage||"complete",plan:filtered};
}
