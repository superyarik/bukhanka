shader_type spatial;
// Shared normal, metal and occlusion maps of the four original LOD atlases.
// Only the enamel submeshes have this shader. Tyres, glass, handles and cabin trim stay independent.
uniform sampler2D base_color : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D orm : filter_linear_mipmap_anisotropic;
uniform sampler2D relief : hint_normal, filter_linear_mipmap_anisotropic;
uniform vec4 paint : source_color = vec4(.982,.370,.086,1.);
uniform vec4 source : source_color = vec4(.444,.556,.482,1.);

void fragment(){
    vec3 surface = texture(orm, UV).rgb;
    vec3 sample_rgb = texture(base_color,UV).rgb;
    float intensity = clamp(dot(sample_rgb / source.rgb, vec3(.28,.48,.24)), .28, 1.24);
    ALBEDO = paint.rgb * intensity;
    AO = surface.r;
    ROUGHNESS = surface.g;
    METALLIC = surface.b;
    NORMAL_MAP = texture(relief, UV).rgb;
}
