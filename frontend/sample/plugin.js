import { exampleMonth } from './fixture.js';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(new URL(file,import.meta.url),'utf8');

export default function demoPlugin(){
  let enabled;
  const html = () => read('page.html')
    .replace('__DATA__',()=>JSON.stringify(exampleMonth()).replaceAll('<','\\u003c'))
    .replace('__ACTIONS__',()=>read('actions.js'));
  return {
    name:'isolated-november-demo',
    configResolved(config){ enabled=config.env.VITE_SHOW_DEMO !== 'false'; },
    configureServer(server){
      server.middlewares.use('/demo.html',(req,res,next)=>{
        if(!enabled) return next();
        res.setHeader('Content-Type','text/html; charset=utf-8');
        res.end(html());
      });
    },
    generateBundle(){
      if(enabled) this.emitFile({type:'asset',fileName:'demo.html',source:html()});
    }
  };
}
