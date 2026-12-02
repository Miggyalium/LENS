

// This adapter passes events across the boundary. All business decisions live in C++.
export async function loadCore() {
  const {default:createModule}=await import('/build/lens.mjs');
  const module = await createModule();
  const engine = new module.Core();
  const counts = {};
  const call = (name, ...args) => {
    counts[name] = (counts[name] || 0) + 1;
    const result = engine[name](...args);
    if (!result.ok) throw Object.assign(new Error(result.error), { code: result.error });
    return result.request;
  };
  const trace=(target,names)=>Object.fromEntries(names.map(name=>[name,(...args)=>{
    counts[name]=(counts[name]||0)+1;return target[name](...args);
  }]));
  return { call, counts, engine:trace(engine,['validEmergency','canCancel','closeAction','validUsername','loginEmail','canShare','shareDue','liveFresh','rerouteNeeded','remainingKm','travelMinutes','current','avatarState','homeLabel','circleChange','eligible','tick','registration','waitingLabel','sameIntent','validCircle']), module:trace(module,['rankDirectory']) };
}
