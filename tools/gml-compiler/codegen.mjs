// Turns a GML AST into plain JavaScript for the remake's GameMaker runtime (src/remake/source/library.ts).
// Every event becomes (s,o)=>{...}: s is self, o is other. Locals keep their names behind a "$", R is the source
// library, G the globals, S the scripts, O the object table and B the engine functions.
export const FIELDS={sprite_index:'sprite',mask_index:'mask',object_index:'object',image_index:'imageIndex',image_speed:'imageSpeed',image_xscale:'imageXscale',image_yscale:'imageYscale',image_angle:'imageAngle',image_alpha:'imageAlpha',image_blend:'imageBlend',gravity_direction:'gravityDirection'};
/** Instance variables whose names belong to the runtime's own instance class are kept behind a prefix. */
export const RESERVED=new Set(['sprite','mask','object','imageIndex','imageSpeed','imageXscale','imageYscale','imageAngle','imageAlpha','imageBlend','gravityDirection','frameCount','outsideRoom','layerEntry','live','move','setMotion','componentsFromSpeed','speedFromComponents','constructor','toString','valueOf','hasOwnProperty','isPrototypeOf','__proto__','propertyIsEnumerable','toLocaleString']);
export const field=name=>FIELDS[name]??(RESERVED.has(name)?'gml_'+name:name);
/** Read through the library: derived from other state, or needing conversion. */
const DERIVED=new Set(['image_number','sprite_width','sprite_height','sprite_xoffset','sprite_yoffset','bbox_left','bbox_right','bbox_top','bbox_bottom','layer','sprite_index','mask_index','path_index','in_sequence']);
const CONVERTED=new Set(['sprite_index','mask_index','object_index','image_blend']);
const ENGINE=new Set(['room','room_width','room_height','room_speed','room_first','room_last','room_persistent','view_current','view_xview','view_yview','view_wview','view_hview','view_camera','view_wport','view_hport','view_xport','view_yport','view_enabled','view_visible','current_time','current_year','current_month','current_day','current_weekday','current_hour','current_minute','current_second','fps','fps_real','delta_time','instance_count','instance_id','mouse_x','mouse_y','keyboard_key','keyboard_lastkey','keyboard_lastchar','keyboard_string','application_surface','working_directory','program_directory','temp_directory','os_type','os_browser','os_device','async_load','event_type','event_number','event_object','display_aa','score','lives','health','background_colour','background_color','game_id','debug_mode','browser_width','browser_height','gamemaker_version','GM_version','GM_build_type','GM_runtime_version','game_save_id','game_display_name','game_project_name','iap_data','undefined']);
const ident=/^[A-Za-z_]\w*$/,str=JSON.stringify;
const BOOL=new Set(['==','!=','<>','<','>','<=','>=','&&','||','and','or','^^','xor']);
const COMPARE={'==':'eq','!=':'ne','<>':'ne','<':'lt','>':'gt','<=':'le','>=':'ge'};
/** Whether evaluating an expression can change state: such call arguments keep GameMaker's right-to-left order. */
function impure(e){
 if(!e||typeof e!=='object')return false;if(Array.isArray(e))return e.some(impure);
 if(e.k==='call'||e.k==='upd'||e.k==='assign'||e.k==='new')return true;if(e.k==='function')return false;
 return Object.values(e).some(v=>v&&typeof v==='object'&&impure(v));
}
export class Codegen{
 /** env: {assets:Map name->kind, scripts:Set, constants:Map, enums:Map, engine:Set (known functions), report} */
 constructor(env){this.env=env;this.temp=0;}
 prop(name){const f=field(name);return ident.test(f)?'.'+f:`[${str(f)}]`;}
 /** Compiles a function or event body. ctx.args lists parameter names. */
 body(statements,{args=[],self='s',other='o',owner='',hoist=true}={}){
  const locals=new Set(args),statics=new Set(),vars=new Set();let usesArgs=false;
  const walk=n=>{
   if(!n||typeof n!=='object')return;if(Array.isArray(n)){n.forEach(walk);return;}
   if(n.k==='function')return;
   if(n.k==='var')for(const v of n.list){if(!locals.has(v.name)){locals.add(v.name);vars.add(v.name);}}
   if(n.k==='static')for(const v of n.list)statics.add(v.name);
   if(n.k==='try'&&n.name&&!locals.has(n.name)){locals.add(n.name);vars.add(n.name);}
   if(n.k==='id'&&/^argument(\d+|_count|)$/.test(n.name))usesArgs=true;
   for(const v of Object.values(n))if(v&&typeof v==='object')walk(v);
  };
  walk(statements);
  const ctx={locals,statics,self,other,owner,usesArgs};
  const head=(vars.size?`let ${[...vars].map(v=>'$'+v).join(',')};`:'')+(statics.size?`const T=R.statics(${str(owner)});`:'');
  return {code:head+statements.map(n=>this.stmt(n,ctx)).join(''),ctx};
 }
 /** A function value: (s,o,...parameters). Constructors receive the new struct as s. */
 func(node,owner){
  const args=node.args.map(a=>a.name),{code,ctx}=this.body(node.body.body,{args,owner});
  const defaults=node.args.filter(a=>a.value).map(a=>`if($${a.name}===undefined)$${a.name}=${this.expr(a.value,ctx)};`).join('');
  const params=ctx.usesArgs?'...A':args.map(a=>'$'+a).join(','),unpack=ctx.usesArgs&&args.length?`let [${args.map(a=>'$'+a).join(',')}]=A;`:'';
  const parent=node.parent?`R.superNew(s,o,${this.scriptRef(node.parent.name,ctx)},[${node.parent.args.map(a=>this.expr(a,ctx)).join(',')}]);`:'';
  return `(s,o${params?','+params:''})=>{${unpack}${defaults}${parent}${code}}`;
 }
 scriptRef(name,ctx){return ctx.locals.has(name)?'$'+name:this.env.scripts.has(name)?`S.${name}`:`${ctx.self}${this.prop(name)}`;}
 truth(e,ctx){
  if(e.k==='bin'&&BOOL.has(e.op)||e.k==='un'&&(e.op==='!'||e.op==='not'))return this.expr(e,ctx);
  if(e.k==='lit')return typeof e.v==='number'?String(e.v>.5):String(!!e.v);
  return `R.t(${this.expr(e,ctx)})`;
 }
 block(n,ctx){return n.k==='block'?`{${n.body.map(x=>this.stmt(x,ctx)).join('')}}`:`{${this.stmt(n,ctx)}}`;}
 stmt(n,ctx){
  switch(n.k){
   case 'block':return this.block(n,ctx);
   case 'expr':return this.expr(n.e,ctx,true)+';';
   case 'var':return n.list.filter(v=>v.value).map(v=>`$${v.name}=${this.expr(v.value,ctx)};`).join('');
   case 'static':return n.list.map(v=>`if(!(${str(v.name)} in T))T${this.prop(v.name)}=${v.value?.k==='function'?this.method(v.value,ctx,'undefined'):v.value?this.expr(v.value,ctx):'undefined'};`).join('');
   case 'if':return `if(${this.truth(n.test,ctx)})${this.block(n.yes,ctx)}${n.no?`else${this.block(n.no,ctx)}`:''}`;
   case 'while':return `while(${this.truth(n.test,ctx)})${this.block(n.body,ctx)}`;
   case 'do':return `do${this.block(n.body,ctx)}while(!(${this.truth(n.test,ctx)}));`;
   case 'repeat':{const i='r'+this.temp++;return `for(let ${i}=R.times(${this.expr(n.count,ctx)});${i}>0;${i}--)${this.block(n.body,ctx)}`;}
   case 'for':{
    const part=x=>!x?'':x.k==='var'?(x.list.filter(v=>v.value).map(v=>`$${v.name}=${this.expr(v.value,ctx)}`).join(',')):x.k==='block'?x.body.map(y=>y.k==='expr'?this.expr(y.e,ctx,true):(()=>{throw Error('for step');})()).join(','):this.expr(x,ctx,true);
    return `for(${part(n.init)};${n.test?this.truth(n.test,ctx):''};${part(n.step)})${this.block(n.body,ctx)}`;
   }
   case 'with':{
    const t='w'+this.temp++,inner={...ctx,self:t,other:ctx.self};
    return `for(const ${t} of R.w(${this.expr(n.target,ctx)},${ctx.self},${ctx.other}))if(R.on(${t}))${this.block(n.body,inner)}`;
   }
   case 'switch':{
    // Case labels are compared with GameMaker's equality, in order; the matching index then runs a plain switch.
    const plain=n.cases.every(c=>!c.test||c.test.k==='lit'&&(typeof c.test.v==='string'));
    if(plain)return `switch(${this.expr(n.value,ctx)}){${n.cases.map(c=>(c.test?`case ${str(c.test.v)}:`:'default:')+c.body.map(x=>this.stmt(x,ctx)).join('')).join('')}}`;
    const tests=n.cases.map((c,i)=>c.test?`R.eq(v,${this.expr(c.test,ctx)})?${i}:`:'').join(''),fallback=n.cases.findIndex(c=>!c.test);
    return `switch((v=>${tests}${fallback})(${this.expr(n.value,ctx)})){${n.cases.map((c,i)=>`case ${i}:`+c.body.map(x=>this.stmt(x,ctx)).join('')).join('')}}`;
   }
   case 'exit':return 'return;';
   case 'break':return 'break;';
   case 'continue':return 'continue;';
   case 'return':return n.value?`return ${this.expr(n.value,ctx)};`:'return;';
   case 'function':return this.set({k:'id',name:n.name},this.method(n,ctx),ctx,true)+';';
   case 'throw':return `throw R.thrown(${this.expr(n.value,ctx)});`;
   case 'try':return `try${this.block(n.body,ctx)}${n.handler?`catch(e){R.rethrow(e);$${n.name}=R.caught(e);${this.block(n.handler,ctx)}}`:''}${n.fin?`finally${this.block(n.fin,ctx)}`:!n.handler?'finally{}':''}`;
   case 'enum':return '';
  }
  throw Error('Unsupported statement '+n.k);
 }
 method(n,ctx,self=ctx.self){return `R.method(${self},${this.func(n,n.name||ctx.owner+'#'+this.temp++)}${n.ctor?',true':''})`;}
 /** The object an assignment or member read goes through: `self`, `other`, `global`, or any instance/struct value. */
 base(e,ctx){
  if(e.k==='id'&&!ctx.locals.has(e.name)){
   if(e.name==='self')return ctx.self;if(e.name==='other')return ctx.other;if(e.name==='global')return 'G';
  }
  return `R.i(${this.expr(e,ctx)},${ctx.self},${ctx.other})`;
 }
 id(name,ctx){
  if(ctx.locals.has(name))return '$'+name;
  if(ctx.statics.has(name))return 'T'+this.prop(name);
  if(name==='self')return `R.ref(${ctx.self})`;if(name==='other')return `R.ref(${ctx.other})`;if(name==='global')return 'G';
  if(name==='argument_count')return 'A.length';if(name==='argument')return 'A';
  const arg=/^argument(\d+)$/.exec(name);if(arg)return `A[${arg[1]}]`;
  if(this.env.constants.has(name))return this.env.constants.get(name);
  const asset=this.env.assets.get(name);if(asset){this.env.used.add(name);return asset==='object'?`O.${name}`:asset==='path'?String(this.env.pathIndex.get(name)):str(name);}
  if(this.env.scripts.has(name)){this.env.usedScripts.add(name);return `S.${name}`;}
  if(this.env.enums.has(name))return `E.${name}`;
  if(ENGINE.has(name))return `B.get_${name}()`;
  if(DERIVED.has(name))return `R.get(${ctx.self},${str(name)})`;
  // An engine function passed as a value: scr_script_delayed(instance_destroy, 5).
  if(this.env.engine.has(name)&&(!this.env.writes.has(name)||this.env.functions.has(name))){this.env.calls.set(name,(this.env.calls.get(name)??0)+1);return `B.fn(${str(name)})`;}
  this.env.reads.set(name,(this.env.reads.get(name)??0)+1);
  return ctx.self+this.prop(name);
 }
 keys(list,ctx){return list.map(k=>this.expr(k,ctx)).join(',');}
 /** Splits a[i][j] into its root and keys. */
 chain(e){const keys=[];while(e.k==='idx'){keys.unshift(e.key);e=e.o;}return {root:e,keys};}
 set(target,value,ctx){
  if(target.k==='id'){
   const name=target.name;
   if(ctx.locals.has(name))return `$${name}=${value}`;if(ctx.statics.has(name))return `T${this.prop(name)}=${value}`;
   const arg=/^argument(\d+)$/.exec(name);if(arg)return `A[${arg[1]}]=${value}`;
   if(ENGINE.has(name))return `B.set_${name}(${value})`;
   this.env.writes.add(name);
   return CONVERTED.has(name)?`R.set(${ctx.self},${str(name)},${value})`:`${ctx.self}${this.prop(name)}=${value}`;
  }
  if(target.k==='dot'){
   const b=target.o;this.env.writes.add(target.name);
   if(b.k==='id'&&!ctx.locals.has(b.name)&&(b.name==='self'||b.name==='other'||b.name==='global'))return CONVERTED.has(target.name)&&b.name!=='global'?`R.set(${this.base(b,ctx)},${str(target.name)},${value})`:b.name==='global'?`G.${target.name}=${value}`:`${this.base(b,ctx)}${this.prop(target.name)}=${value}`;
   return `R.assign(${this.expr(b,ctx)},${str(target.name)},${value},${ctx.self},${ctx.other})`;
  }
  if(target.k==='idx'){
   const {root,keys}=this.chain(target),k=this.keys(keys,ctx);
   if(root.k==='id'&&ctx.locals.has(root.name))return `$${root.name}=R.put($${root.name},${value},${k})`;
   if(root.k==='id'&&ctx.statics.has(root.name))return `R.putIn(T,${str(field(root.name))},${value},${k})`;
   if(root.k==='id'&&root.name==='argument')return `A[${k}]=${value}`;
   if(root.k==='id'&&ENGINE.has(root.name))return `B.setAt_${root.name}(${value},${k})`;
   if(root.k==='id'){this.env.writes.add(root.name);return `R.putIn(${ctx.self},${str(field(root.name))},${value},${k})`;}
   if(root.k==='dot'){this.env.writes.add(root.name);const g=root.o.k==='id'&&root.o.name==='global';return `R.putIn(${this.base(root.o,ctx)},${str(g?root.name:field(root.name))},${value},${k})`;}
   return `R.put(${this.expr(root,ctx)},${value},${k})`;
  }
  if(target.k==='acc'){const o=this.expr(target.o,ctx),k=this.keys(target.keys,ctx);return `R.setAcc(${str(target.acc)},${o},${value},${k})`;}
  throw Error('Invalid assignment target '+target.k);
 }
 operate(op,a,b){
  switch(op){
   case '+':return `R.add(${a},${b})`;case '-':return `(${a}-${b})`;case '*':return `(${a}*${b})`;case '/':return `(${a}/${b})`;
   case '%':case 'mod':return `(${a}%${b})`;case 'div':return `Math.trunc(${a}/${b})`;case '|':case '&':case '^':case '<<':case '>>':return `(${a}${op}${b})`;
  }
  throw Error('Unsupported operator '+op);
 }
 numeric(e){return e.k==='lit'&&typeof e.v==='number'||e.k==='un'&&e.op==='-'||e.k==='bin'&&['-','*','/','%','mod','div'].includes(e.op)||e.k==='call'&&e.f.k==='id'&&/^(random|irandom|random_range|sin|cos|abs|floor|ceil|round|lengthdir_[xy]|min|max|lerp|point_d\w+)$/.test(e.f.name);}
 /** Target pieces are evaluated once: complex bases go into temporaries before a compound assignment. */
 stable(e,ctx,setup){
  if(e.k==='idx'||e.k==='dot'||e.k==='acc'){
   const o=this.stable(e.o,ctx,setup);
   if(e.k==='dot')return {...e,o};
   const keep=k=>{if(!impure(k))return k;const name='tmp'+this.temp++;ctx.locals.add(name);setup.push([name,this.expr(k,ctx)]);return {k:'id',name};};
   return e.k==='idx'?{...e,o,key:keep(e.key)}:{...e,o,keys:e.keys.map(keep)};
  }
  if(e.k==='call'){const name='tmp'+this.temp++;ctx.locals.add(name);setup.push([name,this.expr(e,ctx)]);return {k:'id',name};}
  return e;
 }
 update(target,make,ctx,after){
  const setup=[],t=this.stable(target,ctx,setup),old=this.expr(t,ctx);
  if(!setup.length&&!after)return `(${this.set(t,make(old),ctx)})`;
  // Parameters carry the temporaries, and the old value for a postfix update used as an expression.
  const names=setup.map(([n])=>'$'+n).join(',');
  const inner=after?`(old=>{${this.set(t,make('old'),ctx)};return old;})(${old})`:this.set(t,make(old),ctx);
  return setup.length?`((${names})=>${inner.startsWith('{')?`(${inner})`:inner})(${setup.map(([,v])=>v).join(',')})`:inner;
 }
 expr(e,ctx,statement=false){
  switch(e.k){
   case 'lit':return e.v===undefined?'undefined':typeof e.v==='string'?str(e.v):String(e.v);
   case 'id':return this.id(e.name,ctx);
   case 'array':return `[${e.items.map(x=>this.expr(x,ctx)).join(',')}]`;
   case 'struct':return `R.struct(t=>{${e.fields.map(f=>`t${this.prop(f.name)}=${f.value.k==='function'?this.method(f.value,ctx,'t'):this.expr(f.value,ctx)};`).join('')}})`;
   case 'function':if(e.name&&!statement){return `(${this.set({k:'id',name:e.name},this.method(e,ctx),ctx)})`;}return this.method(e,ctx);
   case 'dot':{
    const b=e.o;
    if(b.k==='id'&&b.name==='global'&&!ctx.locals.has('global')){this.env.globals.add(e.name);return `G.${e.name}`;}
    if(b.k==='id'&&this.env.enums.has(b.name)&&!ctx.locals.has(b.name))return `E.${b.name}.${e.name}`;
    if(DERIVED.has(e.name))return `R.get(${this.base(b,ctx)},${str(e.name)})`;
    return this.base(b,ctx)+this.prop(e.name);
   }
   case 'idx':{
    if(e.o.k==='id'&&e.o.name==='argument'&&!ctx.locals.has('argument'))return `A[${this.expr(e.key,ctx)}]`;
    if(e.o.k==='id'&&ENGINE.has(e.o.name)&&!ctx.locals.has(e.o.name))return `B.at_${e.o.name}(${this.expr(e.key,ctx)})`;
    return `R.at(${this.expr(e.o,ctx)},${this.expr(e.key,ctx)})`;
   }
   case 'acc':return `R.acc(${str(e.acc)},${this.expr(e.o,ctx)},${this.keys(e.keys,ctx)})`;
   case 'assign':{
    if(e.op==='=')return statement?this.set(e.left,this.expr(e.right,ctx),ctx):`(${this.set(e.left,this.expr(e.right,ctx),ctx)})`;
    if(e.op==='??=')return `if(R.nil(${this.expr(e.left,ctx)}))${this.set(e.left,this.expr(e.right,ctx),ctx)}`;
    const right=this.expr(e.right,ctx),op=e.op.slice(0,-1);
    return this.update(e.left,old=>op==='+'&&this.numeric(e.right)?`(${old}+${right})`:this.operate(op,old,right),ctx);
   }
   case 'upd':return this.update(e.e,old=>`(${old}${e.op==='++'?'+':'-'}1)`,ctx,e.post&&!statement);
   case 'un':{
    if(e.op==='!'||e.op==='not')return `!${this.wrap(this.truth(e.e,ctx))}`;
    const v=this.expr(e.e,ctx);return e.op==='-'?`(-${v})`:e.op==='~'?`(~${v})`:v;
   }
   case 'bin':{
    if(e.op==='&&'||e.op==='and')return `(${this.truth(e.a,ctx)}&&${this.truth(e.b,ctx)})`;
    if(e.op==='||'||e.op==='or')return `(${this.truth(e.a,ctx)}||${this.truth(e.b,ctx)})`;
    if(e.op==='^^'||e.op==='xor')return `(${this.truth(e.a,ctx)}!==${this.truth(e.b,ctx)})`;
    if(e.op==='??')return `(${this.expr(e.a,ctx)}??${this.expr(e.b,ctx)})`;
    const a=this.expr(e.a,ctx),b=this.expr(e.b,ctx);
    if(COMPARE[e.op])return `R.${COMPARE[e.op]}(${a},${b})`;
    if(e.op==='+'&&(this.numeric(e.a)||this.numeric(e.b)))return `(${a}+${b})`;
    return this.operate(e.op,a,b);
   }
   case 'cond':return `(${this.truth(e.test,ctx)}?${this.expr(e.yes,ctx)}:${this.expr(e.no,ctx)})`;
   case 'new':{const f=e.f.k==='id'?this.scriptRef(e.f.name,ctx):this.expr(e.f,ctx);if(e.f.k==='id'&&this.env.scripts.has(e.f.name))this.env.usedScripts.add(e.f.name);return `R.create(${f},${ctx.self},[${e.args.map(a=>this.expr(a,ctx)).join(',')}])`;}
   case 'call':return this.call(e,ctx);
   case 'assignment':return '';
  }
  throw Error('Unsupported expression '+e.k);
 }
 wrap(c){return /^[\w.$]+\(/.test(c)||c.startsWith('(')||/^(true|false)$/.test(c)?c:`(${c})`;}
 call(e,ctx){
  const {self,other}=ctx,f=e.f;let head,lead=[self,other];
  if(f.k==='id'&&!ctx.locals.has(f.name)&&!ctx.statics.has(f.name)){
   const name=f.name;
   if(name==='event_inherited')return `R.inherited(${self},${other},H)`;
   if(name==='method')return `B.method(${self},${other},${e.args.map(a=>this.expr(a,ctx)).join(',')})`;
   if(this.env.scripts.has(name)){this.env.usedScripts.add(name);head=`S.${name}`;}
   else if(this.env.engine.has(name)){this.env.calls.set(name,(this.env.calls.get(name)??0)+1);head=`B.${name}`;}
   else {this.env.unknownCalls.set(name,(this.env.unknownCalls.get(name)??0)+1);head='R.call';lead=[self+this.prop(name),self];}
  }else if(f.k==='dot'){
   // A method reached through an instance or struct runs on its bound self, or on the value it was read from.
   const args=e.args.map(a=>this.expr(a,ctx));return `R.callOn(${this.base(f.o,ctx)},${str(f.o.k==='id'&&f.o.name==='global'?f.name:field(f.name))},${self}${args.length?','+args.join(','):''})`;
  }else{head='R.call';lead=[this.expr(f,ctx),self];}
  const args=e.args.map(a=>this.expr(a,ctx));
  // GameMaker pushes arguments right to left; the order shows when several of them have effects (random rolls).
  if(e.args.filter(impure).length>1){
   const names=args.map((_,i)=>'a'+i);return `((${[...names].reverse().join(',')})=>${head}(${[...lead,...names].join(',')}))(${[...args].reverse().join(',')})`;
  }
  return `${head}(${[...lead,...args].join(',')})`;
 }
}
