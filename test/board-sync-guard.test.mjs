import test from 'node:test';
import assert from 'node:assert/strict';
import {BoardSyncView} from '../dist/board-sync-view.mjs';
test('manual conflict resolution cannot replace either workspace during a heat',async()=>{
 let warned=0;const view=Object.create(BoardSyncView.prototype);
 Object.assign(view,{timingActive:()=>true,notify:()=>warned++,language:()=> 'es',store:{refresh(){throw Error('must not access flash');}},applyState(){throw Error('must not replace race');},busy:false});
 for(const choice of ['pull','push'])assert.equal(await view.resolve(choice),false);
 assert.equal(warned,2);assert.equal(view.busy,false);
});
