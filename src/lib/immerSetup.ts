import { enableMapSet } from 'immer';

// #region agent log
console.warn('[agent-debug][H8] immerSetup module loaded');
fetch('http://127.0.0.1:7368/ingest/f2be0ad0-61f7-47a7-a071-3d87e1d7501c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'e9c0b6'},body:JSON.stringify({sessionId:'e9c0b6',runId:'pre-fix',hypothesisId:'H8',location:'src/lib/immerSetup.ts:module-load',message:'Immer setup module loaded',data:{stage:'module-import'},timestamp:Date.now()})}).catch(()=>{});
fetch('http://10.0.2.2:7368/ingest/f2be0ad0-61f7-47a7-a071-3d87e1d7501c',{method:'POST',headers:{'Content-Type':'application/json','X-Debug-Session-Id':'e9c0b6'},body:JSON.stringify({sessionId:'e9c0b6',runId:'pre-fix',hypothesisId:'H8',location:'src/lib/immerSetup.ts:module-load',message:'Immer setup module loaded',data:{stage:'module-import'},timestamp:Date.now()})}).catch(()=>{});
// #endregion

enableMapSet();
