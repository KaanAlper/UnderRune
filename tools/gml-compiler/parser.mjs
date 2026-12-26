// GML parser for UndertaleModTool's decompiled output (GameMaker 2.3+ syntax). Produces a plain-object AST.
const TOKEN=/(\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(\$?"(?:\\.|[^"\\])*")|(#[\da-fA-F]{6}(?![\da-fA-F\w])|0x[\da-fA-F]+|\$[\da-fA-F]+|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)|([A-Za-z_]\w*)|(\?\?=|\?\?|\+\+|--|\+=|-=|\*=|\/=|%=|\|=|&=|\^=|==|!=|<>|<=|>=|&&|\|\||\^\^|<<|>>|[{}()[\];,.?:+\-*\/%=!<>~&|^@#$])/y;
function tokenize(source){
 const tokens=[];TOKEN.lastIndex=0;let pos=0;
 while(pos<source.length){
  TOKEN.lastIndex=pos;const m=TOKEN.exec(source);if(!m)throw Error(`Unsupported token at ${pos}: ${source.slice(pos,pos+20)}`);
  pos=TOKEN.lastIndex;if(m[1])continue;
  tokens.push({v:m[0],k:m[2]?'string':m[3]?'number':m[4]?'word':'op',at:m.index});
 }
 tokens.push({v:'<eof>',k:'eof',at:pos});return tokens;
}
const ASSIGN=new Set(['=','+=','-=','*=','/=','%=','|=','&=','^=','??=']);
const PREC={'??':1,'||':2,or:2,'^^':3,xor:3,'&&':4,and:4,'|':6,'^':7,'&':8,'==':5,'!=':5,'<>':5,'<':5,'>':5,'<=':5,'>=':5,'<<':9,'>>':9,'+':10,'-':10,'*':11,'/':11,'%':11,mod:11,div:11};
const ESC={n:'\n',r:'\r',t:'\t',b:'\b',f:'\f',v:'\v',a:'\x07',0:'\0'};
export function parse(source){
 const t=tokenize(source);let i=0;
 const peek=(n=0)=>t[i+n].v,fail=msg=>{throw Error(`${msg}, got ${t[i].v} at ${t[i].at}`);};
 const take=v=>{if(v!==undefined&&t[i].v!==v)fail(`Expected ${v}`);return t[i++];};
 const match=v=>t[i].v===v&&t[i].k!=='string'?(i++,true):false;
 const word=()=>{if(t[i].k!=='word')fail('Expected name');return t[i++].v;};
 const semi=()=>{while(match(';'));};
 function block(){take('{');const body=[];while(peek()!=='}'){if(t[i].k==='eof')fail('Unclosed block');body.push(statement());}take('}');return {k:'block',body};}
 function variable(){const list=[];do{const name=word();list.push({name,value:match('=')?expr():undefined});}while(match(','));return {k:'var',list};}
 function params(){const list=[];take('(');if(peek()!==')')do{const name=word();list.push({name,value:match('=')?expr():undefined});}while(match(','));take(')');return list;}
 function func(){
  take('function');const name=t[i].k==='word'?word():null,args=params();let parent=null,ctor=false;
  if(match(':')){const p=word();take('(');const pa=[];if(peek()!==')')do pa.push(expr());while(match(','));take(')');parent={name:p,args:pa};}
  if(match('constructor'))ctor=true;
  return {k:'function',name,args,parent,ctor,body:block()};
 }
 const paren=()=>{take('(');const e=expr();take(')');return e;};
 function statement(){
  const w=peek();if(t[i].k==='string')return simple();
  switch(w){
   case ';':take();return {k:'block',body:[]};
   case '{':return block();
   case 'if':{take();const test=expr();match('then');const yes=statement();semi();const no=match('else')?statement():undefined;return {k:'if',test,yes,no};}
   case 'while':{take();const test=expr();return {k:'while',test,body:statement()};}
   case 'repeat':{take();const count=expr();return {k:'repeat',count,body:statement()};}
   case 'with':{take();const target=expr();return {k:'with',target,body:statement()};}
   case 'do':{take();const body=statement();take('until');const test=expr();semi();return {k:'do',body,test};}
   case 'for':{
    take();take('(');let init,test,step;
    if(peek()!==';')init=peek()==='var'?(take(),variable()):assignment();take(';');
    if(peek()!==';')test=expr();take(';');
    if(peek()!==')')step=peek()==='{'?block():assignment();take(')');
    return {k:'for',init,test,step,body:statement()};
   }
   case 'switch':{
    take();const value=expr();take('{');const cases=[];
    while(!match('}')){
     let test;if(match('case'))test=expr();else take('default');take(':');const body=[];
     while(!['case','default','}'].includes(peek()))body.push(statement());
     cases.push({test,body});
    }
    return {k:'switch',value,cases};
   }
   case 'var':{take();const v=variable();semi();return v;}
   case 'static':{take();const v=variable();semi();return {...v,k:'static'};}
   case 'try':{take();const body=block();let name,handler,fin;if(match('catch')){take('(');name=word();take(')');handler=block();}if(match('finally'))fin=block();return {k:'try',body,name,handler,fin};}
   case 'throw':{take();const value=expr();semi();return {k:'throw',value};}
   case 'enum':{take();const name=word();take('{');const members=[];while(!match('}')){members.push({name:word(),value:match('=')?expr():undefined});match(',');}semi();return {k:'enum',name,members};}
   case 'delete':{take();const target=expr();semi();return {k:'expr',e:{k:'assign',op:'=',left:target,right:{k:'lit',v:undefined}}};}
   case 'exit':case 'break':case 'continue':take();semi();return {k:w};
   case 'return':{take();const value=peek()===';'||peek()==='}'?undefined:expr();semi();return {k:'return',value};}
   case 'function':if(t[i+1].k==='word'){const f=func();semi();return f;}
  }
  return simple();
 }
 function simple(){const e=assignment();semi();return {k:'expr',e};}
 function assignment(){
  const left=expr(5.5);// stops before "=": an assignment is a statement in GML
  if(ASSIGN.has(peek())){const op=take().v;return {k:'assign',op,left,right:expr()};}
  return left;
 }
 function expr(min=0){
  let left=unary();
  for(;;){
   let op=t[i].k==='string'?'':peek();
   if(op==='='&&min<=5&&min!==5.5)op='==';// "=" inside an expression compares
   const p=PREC[op];if(p===undefined||p<=min&&!(min===0&&p>0)||p<=min)break;
   take();left={k:'bin',op,a:left,b:expr(p)};
  }
  if(min<1&&peek()==='?'){take();const yes=expr();take(':');left={k:'cond',test:left,yes,no:expr()};}
  return left;
 }
 function unary(){
  const op=peek();
  if(t[i].k!=='string'&&['!','not','-','+','~'].includes(op)){take();return {k:'un',op,e:unary()};}
  if(op==='++'||op==='--'){take();return {k:'upd',op,e:unary(),post:false};}
  return postfix(primary());
 }
 function postfix(e){
  for(;;){
   if(t[i].k==='string')return e;
   if(match('.')){e={k:'dot',o:e,name:word()};continue;}
   if(match('(')){const args=[];while(peek()!==')'){if(peek()===','){take();args.push({k:'lit',v:undefined});continue;}args.push(expr());if(!match(','))break;}take(')');e={k:'call',f:e,args};continue;}
   if(match('[')){
    let acc='';if(['|','?','#','$','@'].includes(peek())&&t[i].k==='op')acc=take().v;
    else if(t[i].k==='number'&&/^\$/.test(peek())&&false)acc='$';
    const keys=[expr()];while(match(','))keys.push(expr());take(']');
    if(acc===''||acc==='@')for(const key of keys)e={k:'idx',o:e,key};else e={k:'acc',acc,o:e,keys};
    continue;
   }
   if(peek()==='++'||peek()==='--'){e={k:'upd',op:take().v,e,post:true};continue;}
   return e;
  }
 }
 function primary(){
  const x=t[i];
  if(x.k==='string'){take();const body=x.v.slice(x.v[0]==='$'?2:1,-1),str=body.replace(/\\(u[\da-fA-F]{4}|x[\da-fA-F]{2}|[\s\S])/g,(_,c)=>c[0]==='u'||c[0]==='x'?String.fromCharCode(parseInt(c.slice(1),16)):ESC[c]??c);
   if(x.v[0]==='$')throw Error('Template strings are not supported');return {k:'lit',v:str};}
  if(x.k==='number'){take();let v;if(x.v[0]==='#'){const n=parseInt(x.v.slice(1),16);v=((n&255)<<16)|(n&0xff00)|(n>>>16);}else v=x.v[0]==='$'?parseInt(x.v.slice(1),16):Number(x.v);return {k:'lit',v};}
  if(x.v==='('){take();const e=expr();take(')');return e;}
  if(x.v==='['){take();const items=[];while(peek()!==']'){items.push(expr());if(!match(','))break;}take(']');return {k:'array',items};}
  if(x.v==='{'){take();const fields=[];while(peek()!=='}'){const n=take(),name=n.k==='string'?n.v.slice(1,-1):n.v;fields.push({name,value:match(':')?expr():{k:'id',name}});if(!match(','))break;}take('}');return {k:'struct',fields};}
  if(x.v==='function')return func();
  if(x.v==='new'){take();const name=word();let f={k:'id',name};while(match('.'))f={k:'dot',o:f,name:word()};take('(');const args=[];if(peek()!==')')do args.push(expr());while(match(','));take(')');return {k:'new',f,args};}
  if(x.k==='word'){take();if(x.v==='true')return {k:'lit',v:true};if(x.v==='false')return {k:'lit',v:false};if(x.v==='undefined')return {k:'lit',v:undefined};return {k:'id',name:x.v};}
  return fail('Unsupported expression');
 }
 const body=[];while(t[i].k!=='eof')body.push(statement());return body;
}
