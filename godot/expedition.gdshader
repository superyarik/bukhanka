shader_type spatial;
render_mode cull_disabled;
// Shared normal, metal and occlusion maps of the four original LOD atlases.
// Only the enamel submeshes have this shader. Tyres, glass, handles and cabin trim stay independent.
uniform sampler2D base_color : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D orm : filter_linear_mipmap_anisotropic;
uniform sampler2D relief : hint_normal, filter_linear_mipmap_anisotropic;
uniform vec4 paint : source_color = vec4(.982,.370,.086,1.);
uniform vec4 source : source_color = vec4(.444,.556,.482,1.);
uniform bool raptor = false;

void fragment(){
    vec3 surface = texture(orm, UV).rgb;
    vec3 sample_rgb = texture(base_color,UV).rgb;
    float intensity = clamp(dot(sample_rgb / source.rgb, vec3(.28,.48,.24)), .28, 1.24);
    ALBEDO = paint.rgb * intensity;
    AO = surface.r;
    ROUGHNESS = surface.g;
    METALLIC = surface.b;
    NORMAL_MAP = texture(relief, UV).rgb;
    if(raptor){
        float grit = texture(relief,UV * 11.0).r - .5;
        ROUGHNESS = clamp(ROUGHNESS + .23 + .20 * grit, .49, .9);
        METALLIC *= .19;
        NORMAL_MAP.xy += vec2(grit,texture(relief,UV.yx * 9.0).g - .5) * .22;
    }
}
