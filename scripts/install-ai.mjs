// Explicit installation only. npm ci and application startup never install system software.
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, renameSync, rmSync} from 'node:fs';
import {homedir} from 'node:os';
import {join, delimiter} from 'node:path';

function run(command, args) {
  const result = spawnSync(command,args,{stdio:'inherit'});
  if(result.error || result.status!==0) throw new Error(command+' failed. Install Ollama from https://ollama.com/download and retry.');
}
const root=join(homedir(),'.nutrialert');
const location=join(root,'ollama');
const win=process.platform==='win32';
const bin=win?join(process.env.LOCALAPPDATA||homedir(),'Programs','Ollama'):join(location,'bin');
process.env.PATH=bin+delimiter+process.env.PATH;
if(spawnSync('ollama',['--version']).error){
  if(win){
    run('winget',['install','--id','Ollama.Ollama','--exact','--source','winget']);
  }else if(process.platform==='linux'&&['x64','arm64'].includes(process.arch)){
    for(const tool of ['tar','curl','zstd']) if(spawnSync(tool,['--version']).error) throw new Error('Install '+tool+' and rerun npm run ai:install.');
    mkdirSync(root,{recursive:true,mode:0o700});
    if(existsSync(location)) throw new Error('Check your existing installation in '+location);
    const tmp=mkdtempSync(join(root,'setup-'));
    try{
      const bundle=join(tmp,'ollama.tar.zst');
      const arch=process.arch==='x64'?'amd64':'arm64';
      const target=join(tmp,'app');
      mkdirSync(target);
      run('curl',['--fail','--location','--proto','=https','--retry','2','https://ollama.com/download/ollama-linux-'+arch+'.tar.zst','-o',bundle]);
      run('tar',['--zstd','--no-same-owner','-xf',bundle,'-C',target]);
      run(join(target,'bin','ollama'),['--version']);
      renameSync(target,location);
    }finally{rmSync(tmp,{recursive:true,force:true});}
  }else throw new Error('Install Ollama from https://ollama.com/download and rerun npm run ai:install.');
}
await import('./local-ai.mjs');
