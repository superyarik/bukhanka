shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled;
uniform float time_s=0.;
uniform float snow=0.;
uniform float night=0.;
uniform mat4 vehicle;
uniform float lit=0.;
varying float strength;
void vertex() {
    vec4 random4=INSTANCE_CUSTOM;
    vec3 cam=INV_VIEW_MATRIX[3].xyz;
    vec3 offset=vec3(19.,8.,19.);
    vec3 center=vehicle[3].xyz;
    vec3 p=random4.xyz*2.*offset;
    vec3 wind=mix(vec3(-2.27,-15.71,1.66),vec3(-1.04,-1.37,.742),snow);
    p+=time_s*wind*(.82+.38*random4.w);
    p+=snow*vec3(sin(1.41*time_s+21.*random4.z),0.,cos(1.76*time_s+49.*random4.x))*.682;
    p=mod(p-center+offset,2.*offset)-offset;
    vec3 local=transpose(mat3(vehicle))*p;
    p+=center;
    float inside=step(abs(local.x),.966)*step(abs(local.z),2.19)*step(local.y,1.315);
    float dist=length(p-cam);
    float attenuation=smoothstep(.57,2.,dist)*(1.-smoothstep(12.,19.,dist))*(1.-inside);
    vec3 eye=(VIEW_MATRIX*vec4(p,1.)).xyz;
    float rad=mix(.0112,.0318,snow)*(.44+.81*random4.w);
    vec3 size0=rad*VERTEX;
    eye+=mix(vec3(size0.x,0.,0.)+mat3(VIEW_MATRIX)*wind*VERTEX.y*.01423,size0,snow);
    float in_front=step(2.23,local.z)*step(abs(local.x),.92+local.z*.54)*step(local.y,.634+local.z*.196);
    strength=attenuation*(.651+.332*random4.w-night*.34+lit*in_front*.53);
    MODELVIEW_MATRIX=mat4(1.);
    VERTEX=eye;
}
void fragment() {
    float a=length(UV-.5);
    float alpha=1.-smoothstep(.078,.5,a);
    ALBEDO=mix(vec3(.654,.787,.829),vec3(1.,.992,.98),snow);
    ALPHA=alpha*strength*mix(.736,.998,snow);
}
