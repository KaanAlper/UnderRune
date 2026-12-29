/** The game's tower cylinder: a flat strip of vines and flowers wrapped around a column, some forty layers a frame.
 * One WebGL target collects the layers; the 2D renderer then takes the finished picture once. */
const VERTEX=`attribute vec4 a;uniform vec2 size;varying vec2 uv;void main(){uv=a.zw;gl_Position=vec4(a.x/size.x*2.-1.,1.-a.y/size.y*2.,0.,1.);}`;
/** shd_tower: x wraps through the arc cosine, edges look at neighbouring texels, the rim fades to a colour and the
 * inside of the far wall is darker. */
const FRAGMENT=`precision highp float;
varying vec2 uv;uniform sampler2D strip;uniform float rotation,height,wrap,face,texel;uniform vec3 rim;uniform vec4 tint;
const float PI=3.14159265358979;
vec4 look(float x,float y){return texture2D(strip,vec2(mod(x,1.),y));}
vec4 over(vec4 a,vec4 b){return mix(a,b,face>.5?b.a:a.a);}
void main(){
 float u=(uv.x*2.-1.)*wrap;
 if(abs(u)>1.)discard;
 float x=mod(acos(-u)/PI/2.-.5+rotation,1.),y=mod(uv.y-height,1.);
 vec4 c=tint*look(x,y);
 if(c.a==0.&&abs(u)>=.985){
  float at=rotation+(u>0.?0.:-.5),t=u>0.?-1./texel:1./texel;
  c=over(look(at+t*2.,y),look(at,y));c=over(c,look(at+t,y));c=over(c,look(at+t*2.,y));c=over(c,look(at+t*4.,y));c=tint*over(c,look(at+t*6.,y));
 }
 float fade=floor(abs(u)*u*u*5.)*.1;
 c.rgb=mix(c.rgb,rim,fade);
 if(face<.5)c.rgb*=mix(fade*2.,1.,abs(u));
 gl_FragColor=c;
}`;
type Uniforms=Readonly<Record<string,readonly number[]>>;
export interface StripQuad{left:number;top:number;width:number;height:number;x:number;y:number;xscale:number;yscale:number}

export class TowerStage{
 readonly canvas=document.createElement('canvas');
 private gl:WebGLRenderingContext;private program:WebGLProgram;private textures=new Map<number,WebGLTexture>();private places=new Map<string,WebGLUniformLocation|null>();private verts=new Float32Array(16);
 private scaleY=1;private lastUniformKey='';
 constructor(){
  const gl=this.canvas.getContext('webgl',{premultipliedAlpha:false,preserveDrawingBuffer:true,antialias:false});if(!gl)throw Error('This battle needs WebGL, which the browser does not provide.');
  this.gl=gl;const program=gl.createProgram()!;
  for(const [kind,source] of [[gl.VERTEX_SHADER,VERTEX],[gl.FRAGMENT_SHADER,FRAGMENT]] as const){
   const shader=gl.createShader(kind)!;gl.shaderSource(shader,source);gl.compileShader(shader);
   if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error('Tower shader: '+gl.getShaderInfoLog(shader));gl.attachShader(program,shader);
  }
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Tower shader: '+gl.getProgramInfoLog(program));
  this.program=program;gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  const at=gl.getAttribLocation(program,'a');gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,4,gl.FLOAT,false,0,0);
  gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
 }
 private place(name:string){if(!this.places.has(name))this.places.set(name,this.gl.getUniformLocation(this.program,name));return this.places.get(name)!;}
 begin(width:number,height:number,halfY=false){
  const h=halfY?Math.ceil(height/2):height;this.scaleY=halfY?0.5:1;this.lastUniformKey='';
  const gl=this.gl;if(this.canvas.width!==width||this.canvas.height!==h){this.canvas.width=width;this.canvas.height=h;}
  gl.viewport(0,0,width,h);gl.uniform2f(this.place('size'),width,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
 }
 /** Forgets a strip whose surface was redrawn or freed. */
 forget(id:number){const t=this.textures.get(id);if(t){this.gl.deleteTexture(t);this.textures.delete(id);}}
 layer(id:number,strip:HTMLCanvasElement,q:StripQuad,blend:number,alpha:number,u:Uniforms){
  const gl=this.gl;let texture=this.textures.get(id);
  if(texture)gl.bindTexture(gl.TEXTURE_2D,texture);
  else{
   texture=gl.createTexture()!;this.textures.set(id,texture);gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,strip);
   for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]] as const)gl.texParameteri(gl.TEXTURE_2D,k,v);
  }
  const one=(name:string,fallback:number)=>u[name]?.[0]??fallback;
  const rot=one('rotation',0),ht=one('height',0),wrap=one('scale',1),face=one('face',1),texel=one('texel',strip.width),[r=0,g=0,b=0]=u.blendCol??[];
  const uKey=`${rot}|${ht}|${wrap}|${face}|${texel}|${r},${g},${b}|${blend}|${alpha}`;
  if(uKey!==this.lastUniformKey){
   this.lastUniformKey=uKey;
   gl.uniform1f(this.place('rotation'),rot);gl.uniform1f(this.place('height'),ht);gl.uniform1f(this.place('wrap'),wrap);gl.uniform1f(this.place('face'),face);gl.uniform1f(this.place('texel'),texel);
   gl.uniform3f(this.place('rim'),r,g,b);gl.uniform4f(this.place('tint'),(blend&255)/255,((blend>>8)&255)/255,((blend>>16)&255)/255,alpha);
  }
  const sy=this.scaleY,y1=q.y*sy,y2=(q.y+q.height*q.yscale)*sy,x2=q.x+q.width*q.xscale,u1=q.left/strip.width,u2=(q.left+q.width)/strip.width,v1=q.top/strip.height,v2=(q.top+q.height)/strip.height,v=this.verts;
  v[0]=q.x;v[1]=y1;v[2]=u1;v[3]=v1;v[4]=x2;v[5]=y1;v[6]=u2;v[7]=v1;v[8]=q.x;v[9]=y2;v[10]=u1;v[11]=v2;v[12]=x2;v[13]=y2;v[14]=u2;v[15]=v2;
  gl.bufferData(gl.ARRAY_BUFFER,v,gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
 }
}
