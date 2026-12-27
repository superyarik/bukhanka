/** Sunlight from the west over the street. The camera, vehicle paint and
 * pavement sample the same 384 m atlas. Projection repeats once per block
 * sequence. A copy on either side handles eaves and leaves across the seam. */
import * as T from 'three';
export const sunXZ=[.642,-.398];
export const west=`
const vec2 slope=vec2(${sunXZ.join(',')});
uniform sampler2D streetSun;
float shadeAt(vec3 world){
    vec2 uv=.5+(world.xz+slope*world.y-vec2(1.785,0.))/vec2(48.,384.);
    float bias=max(world.y+.26,.33);
    vec2 d=1./vec2(textureSize(streetSun,0));
    vec4 depth=vec4(
        textureLod(streetSun,uv-d*vec2(.182,.681),0.).r,
        textureLod(streetSun,uv+d*vec2(.681,-.182),0.).r,
        textureLod(streetSun,uv+d*vec2(.182,.681),0.).r,
        textureLod(streetSun,uv+d*vec2(-.681,.182),0.).r);
    return dot(smoothstep(vec4(bias),vec4(bias+1.93),depth*40.),vec4(.25));
}
`;
export function bakeStreetShade(renderer,geo,leaves,small){
    const limit=renderer.capabilities.maxTextureSize;
    const rows=Math.min(limit,small?2048:4096);
    const target=new T.WebGLRenderTarget(rows/4,rows,{format:T.RedFormat,wrapT:T.RepeatWrapping});
    const sun=new T.OrthographicCamera(-1,1,1,-1,.1,1.);
    const depth=new T.ShaderMaterial({
        uniforms:{leaves:{value:leaves}},side:T.DoubleSide,
        vertexShader:`
            varying vec4 v;
            attribute vec3 blockInfo;
            const vec2 slope=vec2(${sunXZ.join(',')});
            void main(){
                v=vec4(position.y,blockInfo.x,uv);
                vec2 mapped=(position.xz+slope*v.x-vec2(1.785,0.))/vec2(24.,192.);
                mapped.y+=float(gl_InstanceID-1)*2.;
                gl_Position=vec4(mapped,.9-position.y*.046,1.);
            }
        `,
        fragmentShader:`
            varying vec4 v;
            uniform sampler2D leaves;
            void main(){
                if(abs(v.y-12.)<.5&&texture2D(leaves,v.zw).a<.32)discard;
                gl_FragColor=vec4(v.x*.025,.0,.0,1.);
            }`
    });
    const blocks=new T.InstancedMesh(geo,depth,3);
    blocks.frustumCulled=false;
    const old=renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.render(blocks,sun);
    renderer.setRenderTarget(old);
    depth.dispose();blocks.dispose();
    return target;
}
