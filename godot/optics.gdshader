shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;

uniform sampler2D circuits : filter_linear_mipmap,repeat_disable;
uniform vec4 power = vec4(0.0);      // headlight, brake, left, right
uniform vec3 auxiliary = vec3(0.0);  // position, reverse, rear fog
varying vec3 local_point;

void vertex() {
    local_point = VERTEX;
}
void fragment() {
    vec3 circuit = texture(circuits, UV).rgb;
    float flash = local_point.x > 0.0 ? power.z : power.w;
    // The reversing lamp travels on the rear door pivot. Body coordinates remain local.
    float rear = local_point.x < -0.388 ? 0.51 * auxiliary.x : auxiliary.y;
    float white = local_point.z < 0.51 ? rear : (local_point.y < 0.88 ? 0.28 * auxiliary.x : power.x);
    float red = local_point.y < 0.611 ? auxiliary.z : (local_point.y < 0.946 ? 0.213 * auxiliary.x : power.y);
    vec3 c = circuit.r * white * vec3(1.6, 1.23, .772)
           + circuit.g * red * vec3(1.4, 0.013, 0.005)
           + circuit.b * flash * vec3(1.36, 0.267, 0.003);
    if (dot(c, vec3(1.0)) < 0.009) discard;
    ALBEDO = c;
    ALPHA = 1.0;
}
