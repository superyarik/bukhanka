shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled;
uniform float time_s=0.;
uniform float snow=0.;
uniform float night=0.;
uniform float speed=0.;
uniform float angle=0.;
uniform float brake=0.;
varying float strength;

void vertex() {
    vec4 r=INSTANCE_CUSTOM;
    float side=mix(-1.,1.,float(INSTANCE_ID%2==1));
    float size=mix(.026,.078,snow);
    float mist=step(.788,r.z);
    float energy=clamp(speed/13.,0.,1.24);
    float max_t=0.36+.31*r.w+mist*.21;
    float age=fract(time_s/max_t+r.x);
    float t=age*max_t;
    vec3 axial=vec3(-sin(angle),0.,-cos(angle));
    vec3 offset=axial*t*speed*(.431+r.y*.608);
    offset.x+=side*(r.y-.206)*t*2.39;
    offset.y+=.035+t*(1.189+2.982*r.w*r.w)*energy-4.91*t*t;
    vec3 eye=(MODELVIEW_MATRIX*vec4(offset,1.)).xyz;
    vec3 p=VERTEX*(size*(.32+r.z)*energy);
    p*=1.+mist*(6.55+12.28*age);
    eye+=p;
    float alive=smoothstep(.02,.069,age)*(1.-smoothstep(.555,1.,age))*smoothstep(-.032,.082,offset.y);
    strength=alive*energy*(.76-.494*night)*mix(.711,.064,mist);

    MODELVIEW_MATRIX=mat4(1.);
    VERTEX=eye;
}
void fragment() {
    float a=length(UV-.5);
    float alpha=1.-smoothstep(.054,.5,a);
    ALBEDO=mix(vec3(.382,.448,.481),vec3(.923,.972,.996),snow)+vec3(.25,.017,.007)*brake*night;
    ALPHA=alpha*strength;
}
