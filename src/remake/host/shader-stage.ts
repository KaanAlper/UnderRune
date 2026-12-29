/** Shaders that depend on where a pixel is or on other parts of its picture: they run in WebGL on a screen-sized
 * target, whose finished picture the 2D renderer then takes with its own blend mode. */
type Uniforms=Readonly<Record<string,readonly number[]>>;
export interface StageQuad{/** Corners in target pixels: top left, top right, bottom left, bottom right. */corners:readonly number[];/** The picture's region, in pixels. */left:number;top:number;width:number;height:number}
const VERTEX=`attribute vec4 a;uniform vec2 size;varying vec2 uv;varying vec2 at;void main(){uv=a.zw;at=a.xy;gl_Position=vec4(a.x/size.x*2.-1.,1.-a.y/size.y*2.,0.,1.);}`;
const HEAD=`precision highp float;varying vec2 uv;varying vec2 at;uniform sampler2D picture;uniform vec4 tint;`;
const FRAGMENTS:Readonly<Record<string,string>>={
 /** A rainbow sheen, moving over the screen, in the picture's shape. */
 shd_chromatic_reflection:HEAD+`uniform float iPatternAngle,iPatternCount,iHoloAngle,iAlpha;uniform vec3 iTime;const float PI=3.141592;
vec3 hsv(vec3 c){vec3 p=abs(fract(c.xxx+vec3(1.,2./3.,1./3.))*6.-3.);return c.z*mix(vec3(1.),clamp(p-1.,0.,1.),c.y);}
void main(){
 vec2 p=at*.002*iPatternCount;float t=radians(iPatternAngle);p=mat2(cos(t),-sin(t),sin(t),cos(t))*p;p=fract(p+.5)-.5;
 float v=abs(fract((atan(p.y,p.x)+radians(iHoloAngle))/PI)*2.-1.);
 vec3 c=hsv(vec3(.5+fract((iTime.x+(at.x+at.y)*.01)*.5),1.,3.7));
 gl_FragColor=vec4(c,tint.a)*v*iAlpha*texture2D(picture,uv).a;
}`,
 /** Speed lines: three scrolled copies multiplied into each other. */
 shd_plat_dashblend:HEAD+`uniform float iTime;
void main(){
 vec2 p=uv;vec4 c=vec4(0.);
 p.x-=iTime*.8;c+=texture2D(picture,fract(p))*.75;c*=c.r;
 p.x-=iTime*-.6;c+=texture2D(picture,fract(p))*.7;c*=c.r;
 p.x-=iTime*.2;c+=texture2D(picture,fract(p))*.65;c*=c.r;
 c*=c*1.3;c*=4.-uv.y*3.;c.rgb*=tint.rgb*tint.a;gl_FragColor=c;
}`,
 /** The picture's shape in one of its own colours. */
 shd_colormask:HEAD+`uniform vec2 color_uv;void main(){gl_FragColor=vec4(tint.rgb*texture2D(picture,color_uv).rgb,texture2D(picture,uv).a*tint.a);}`,
};
export const stageShader=(name:string|null)=>name!==null&&name in FRAGMENTS;

export class ShaderStage{
 readonly canvas=document.createElement('canvas');
 private gl:WebGLRenderingContext;private programs=new Map<string,{program:WebGLProgram;places:Map<string,WebGLUniformLocation|null>}>();
 private textures=new Map<string,WebGLTexture>();private verts=new Float32Array(16);
 constructor(width:number,height:number){
  this.canvas.width=width;this.canvas.height=height;
  const gl=this.canvas.getContext('webgl',{premultipliedAlpha:false,preserveDrawingBuffer:true,antialias:false});if(!gl)throw Error('This battle needs WebGL, which the browser does not provide.');
  this.gl=gl;gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.viewport(0,0,width,height);gl.clearColor(0,0,0,0);gl.disable(gl.BLEND);
 }
 resize(width:number,height:number){
  if(this.canvas.width===width&&this.canvas.height===height)return;
  this.canvas.width=width;this.canvas.height=height;this.gl.viewport(0,0,width,height);
 }
 private use(name:string){
  const gl=this.gl;let entry=this.programs.get(name);
  if(!entry){
   const program=gl.createProgram()!;
   for(const [kind,source] of [[gl.VERTEX_SHADER,VERTEX],[gl.FRAGMENT_SHADER,FRAGMENTS[name]]] as const){
    const shader=gl.createShader(kind)!;gl.shaderSource(shader,source);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(`${name}: ${gl.getShaderInfoLog(shader)}`);gl.attachShader(program,shader);
   }
   gl.bindAttribLocation(program,0,'a');gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(`${name}: ${gl.getProgramInfoLog(program)}`);
   entry={program,places:new Map()};this.programs.set(name,entry);
  }
  gl.useProgram(entry.program);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,0,0);
  const {program,places}=entry;return (uniform:string)=>{if(!places.has(uniform))places.set(uniform,gl.getUniformLocation(program,uniform));return places.get(uniform)!;};
 }
 /** Draws one quad on a cleared target. `key` names pictures that never change; others are sent each time. */
 draw(shader:string,picture:TexImageSource&{width:number;height:number},key:string|null,quad:StageQuad,blend:number,alpha:number,uniforms:Uniforms){
  const gl=this.gl,place=this.use(shader),name=key??'';let texture=this.textures.get(name);
  if(!texture||key===null){
   if(!texture){texture=gl.createTexture()!;this.textures.set(name,texture);}
   gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,picture);
   for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]] as const)gl.texParameteri(gl.TEXTURE_2D,k,v);
  }else gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.uniform2f(place('size'),this.canvas.width,this.canvas.height);gl.uniform4f(place('tint'),(blend&255)/255,((blend>>8)&255)/255,((blend>>16)&255)/255,alpha);
  for(const [u,v] of Object.entries(uniforms)){const at=place(u);if(!at)continue;if(v.length===1)gl.uniform1f(at,v[0]);else if(v.length===2)gl.uniform2f(at,v[0],v[1]);else if(v.length===3)gl.uniform3f(at,v[0],v[1],v[2]);else gl.uniform4f(at,v[0],v[1],v[2],v[3]);}
  const c=quad.corners,l=quad.left/picture.width,t=quad.top/picture.height,r=(quad.left+quad.width)/picture.width,b=(quad.top+quad.height)/picture.height,v=this.verts;
  v[0]=c[0];v[1]=c[1];v[2]=l;v[3]=t;v[4]=c[2];v[5]=c[3];v[6]=r;v[7]=t;v[8]=c[4];v[9]=c[5];v[10]=l;v[11]=b;v[12]=c[6];v[13]=c[7];v[14]=r;v[15]=b;
  gl.clear(gl.COLOR_BUFFER_BIT);gl.bufferData(gl.ARRAY_BUFFER,v,gl.STREAM_DRAW);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  return this.canvas;
 }
}
