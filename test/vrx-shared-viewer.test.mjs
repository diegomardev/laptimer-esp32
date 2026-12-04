import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
test('VRX imports the exact standalone UI and complete dependency graph, with isolated styles',()=>{
 const reference=JSON.parse(readFileSync(new URL('./vrx-viewer-reference.json',import.meta.url)));
 const view=readFileSync(new URL('../dist/vrx-view.mjs',import.meta.url),'utf8');
 assert.ok(view.includes(`./vrx/${reference.entry}`));
 for(const [name,sha] of Object.entries(reference.files))assert.equal(createHash('sha256').update(readFileSync(new URL('../dist/vrx/'+name,import.meta.url))).digest('hex'),sha,name);
 assert.ok(view.includes('createViewerRoot(this.host)'));
 assert.ok(view.includes('receiver:this.session.receiver'));
 assert.ok(view.includes('diagnostics:()=>this.session.diagnostics()'));
 assert.ok(!view.includes("capture:'d32',loOffset:0"),'control values must not be silently overridden');
});
