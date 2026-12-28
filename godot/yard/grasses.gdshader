shader_type spatial;
render_mode cull_disabled,specular_disabled,diffuse_lambert;
varying vec3 tint;
void vertex() {
    tint=COLOR.rgb*(.611+.856*VERTEX.y);
}
void fragment() {
    ALBEDO=tint;
    NORMAL=normalize((VIEW_MATRIX*vec4(.05,1.,.11,0.)).xyz);
    ROUGHNESS=.981;
}
