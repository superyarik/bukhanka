shader_type spatial;
uniform float angle=0.;
mat3 rotation(float a) {
    vec3 n=vec3(0.,.68160367,-.73172158);
    mat3 m=mat3(vec3(0.,n.z,-n.y),vec3(-n.z,0.,n.x),vec3(n.y,-n.x,0.));
    return mat3(1.)+sin(a)*m+(1.-cos(a))*m*m;
}
void vertex() {
    vec3 pivot=vec3(.49,1.321,.279);
    float influence=smoothstep(.04,.299,VERTEX.z);
    mat3 rot=rotation(angle*influence);
    VERTEX=pivot+rot*(VERTEX-pivot);
    NORMAL=rot*NORMAL;
}
void fragment() {
    ALBEDO=COLOR.rgb;
    ROUGHNESS=.72;
}
