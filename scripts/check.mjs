import {readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
for(const dir of ['dist','dist/vrx','scripts'])for(const name of readdirSync(root+dir).filter(n=>n.endsWith('.mjs'))){
  const result=spawnSync(process.execPath,['--check',`${root}${dir}/${name}`],{stdio:'inherit'});
  if(result.status!==0)process.exit(result.status??1);
}
