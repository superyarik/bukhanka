shader_type spatial;
render_mode cull_disabled;
// In the donor atlas 0 is an untouched texel, 1 is coachwork, 2 the grille, 3 a rim.
// Sample the codes without interpolation. Position is captured before a door rotates.
uniform sampler2D finish_mask : filter_nearest, repeat_disable;
uniform sampler2D base_color : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D orm : filter_linear_mipmap_anisotropic;
uniform sampler2D relief : hint_normal, filter_linear_mipmap_anisotropic;
uniform vec4 mint : source_color;
uniform vec4 white : source_color;
uniform float local_line;
uniform bool ledge = false;
varying float vertical;

void vertex(){
    vertical=VERTEX.y-local_line;
}

void fragment(){
    float width=clamp(.6*fwidth(vertical),.00013,.012);
    vec3 enamel=mix(mint.rgb,white.rgb,smoothstep(-width,width,vertical));
    if(ledge){
        ALBEDO=enamel;
        ROUGHNESS=.335;
        METALLIC=.052;
    }else{
        vec3 surface=texture(orm,UV).rgb;
        vec3 base=texture(base_color,UV).rgb;
        float code=round(texture(finish_mask,UV).r*3.0);
        AO=surface.r;
        ROUGHNESS=surface.g;
        METALLIC=surface.b;
        NORMAL_MAP=texture(relief,UV).rgb;
        ALBEDO=base;
        if(code>.5){
            vec3 donor=code>2.5?vec3(.537,.505,.391):vec3(.166,.270,.198);
            // The Compatibility renderer shades in display space, Forward+ in linear.
            if(OUTPUT_IS_SRGB)donor=1.055*pow(donor,vec3(1./2.4))-.055;
            float intensity=clamp(dot(base/donor,vec3(.28,.48,.24)),.30,1.19);
            // Roll off the white paint in the bright yard while retaining the pressed roof ribs.
            vec3 tint=code>1.5?white.rgb:enamel;
            float peak=max(tint.r,max(tint.g,tint.b));
            ALBEDO=tint*min(intensity,.845/max(.25,peak));
        }
    }
}
