shader_type spatial;
render_mode unshaded, cull_back, shadows_disabled, fog_disabled;

uniform sampler2D camera_tex : source_color, filter_linear, repeat_disable;
uniform vec3 shape = vec3(.111,.034,.006); // half sizes and corner radius, metres
void fragment() {
    vec2 p=(UV*2.-1.)*shape.xy;
    vec2 d=abs(p)-(shape.xy-vec2(shape.z));
    float edge=length(max(d,vec2(0.)))+min(max(d.x,d.y),0.)-shape.z;
    if (edge>0.) discard;
    vec2 uv=UV-.5;
    float radial=1.0+.08*dot(uv,uv);
    vec3 mirrored=texture(camera_tex,vec2(.5,.5)+uv*vec2(-.956,.956)*radial).rgb;
    ALBEDO=mix(mirrored*vec3(.904,.974,.989)+vec3(.014,.019,.019),vec3(.178,.198,.223),smoothstep(-.00167,0.,edge));
}
