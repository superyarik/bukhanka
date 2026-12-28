shader_type spatial;
render_mode cull_disabled, diffuse_lambert, specular_disabled;
uniform sampler2D tree : source_color, filter_linear_mipmap,repeat_disable;
varying vec3 tint;
uniform float snow=0.;
void vertex() {
    tint=COLOR.rgb;
    NORMAL=normalize(vec3(.114,1.,.143));
}
void fragment() {
    vec4 twig=texture(tree,UV);
    ALBEDO=twig.rgb*tint*(1.13-UV.y*.39);
    ALBEDO=mix(ALBEDO,vec3(.524,.598,.64),snow*smoothstep(.213,.619,twig.g)*(1.-.647*UV.y));
    NORMAL=normalize((VIEW_MATRIX*vec4(.2,1.,.13,0.)).xyz);
    ROUGHNESS=.959;
    ALPHA=twig.a;
    ALPHA_SCISSOR_THRESHOLD=.344;
}
