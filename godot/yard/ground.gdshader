shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;
uniform sampler2D noise_tex : filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D bump : filter_linear_mipmap_anisotropic, repeat_enable;
varying vec3 loc;
uniform float climate=0.;
uniform mat4 car;
uniform vec3 lamps=vec3(.0);

void vertex() {
    loc=(MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
}
float box_mask(vec2 p,vec2 size,float margin) {
    vec2 q=abs(p)-size;
    return 1.-smoothstep(-margin,margin,max(q.x,q.y));
}
float stripe(float t,float width,float aa) {
    return 1.-smoothstep(width-aa,width+aa,abs(t));
}
void fragment() {
    vec2 p=loc.xz;
    vec2 rel=vec2(p.x-39.3,max(abs(p.y)-108.,0.));
    float radius=37.5;
    float lane=length(rel)-radius;
    float arc=radius*acos(clamp(-rel.x/max(.0001,length(rel)),-1.,1.));
    float pos=p.y+108.;
    if (p.y>108.) pos=216.+arc;
    else if (p.y< -108.) pos=432.+TAU*radius-arc;
    else if (rel.x>0.) pos=324.+PI*radius-p.y;
    float cycle=432.+TAU*radius;
    vec3 stone=texture(noise_tex,p/4.15).rgb;
    vec3 sand=texture(noise_tex,vec2(-p.y,p.x)/1.828+.322).rgb;
    vec3 patches=texture(noise_tex,p/22.45).rgb;
    float weather=texture(noise_tex,p/71.58).g;
    float dust=stone.r-.5;
    float variation=(sand.g-.5)*.49+(patches.g-.5)*.91+(weather-.5)*.751;
    float edge_noise=(.325*(stone.g-.5)+.113*dust+.586*(sand.g-.5));
    float road=1.-smoothstep(4.811,5.04,abs(lane)+edge_noise*.45);
    float yard=box_mask(p-vec2(-17.,-11.),vec2(17.,62.)+edge_noise,.3);
    float garage=box_mask(p-vec2(-20.4,-12.),vec2(14.,55.)+edge_noise,.15);
    float split=box_mask(p-vec2(16.2,-85.),vec2(21.3,5.42)+edge_noise,.454);
    float split2=box_mask(p-vec2(16.2,85.),vec2(21.3,5.42)+edge_noise,.454);
    float dirt_lane=box_mask(p-vec2(21.8,0.),vec2(4.72,87.6)+edge_noise,.354);
    float service=box_mask(p-vec2(40.,-42.),vec2(37.,5.8)+edge_noise,.47);
    float gravel=max(max(max(split,split2),service),dirt_lane);
    float tarmac=max(road,yard);
    float shoulder=1.-smoothstep(5.23,7.19,abs(lane)+edge_noise*2.);
    shoulder=max(shoulder,box_mask(p-vec2(-17.,-11.),vec2(18.,63.)+edge_noise*2.,1.83));
    vec3 earth=mix(vec3(.219,.238,.138),vec3(.494,.442,.257),.5+variation+.16*dust);
    earth+=vec3(.181,.133,.105)*(dust+(stone.g-.5)+.566*(sand.r-.5));
    float ruts=1.-smoothstep(.122,.368,abs(abs(p.x-21.8)-.734+variation*.08));
    vec3 shoulder_c=vec3(.469,.418,.342)+.14*variation+.24*dust+.165*(sand.r-.5)+.12*(stone.g-.5);
    shoulder_c*=1.-ruts*dirt_lane*.215;
    vec3 base=mix(earth,shoulder_c,max(shoulder,gravel));
    float seams=abs(fract((pos+2.64)/5.692+.0008*edge_noise)-.5);
    float track=1.-smoothstep(.12,.394,abs(abs(abs(lane)-1.8)-.733)+variation*.055);
    vec3 asphalt=vec3(.273,.284,.293)+variation*.113+dust*.192+(sand.r-.5)*.067;
    asphalt*=1.-.097*track;
    asphalt=mix(asphalt,vec3(.45,.431,.41)+.073*variation+.172*dust,garage);
    float aa=clamp(.63*length(fwidth(p)),.002,.224);
    float joint=stripe(fract(p.x/5.38+.112)-.5,.0018,aa/5.38);
    joint=max(joint,stripe(fract(p.y/6.625+.03)-.5,.0019,aa/6.625));
    float divide=stripe(fract(pos/(cycle/76.))-.5,.185,aa*.12);
    float median=stripe(lane+.011*dust,.071,aa)*divide;
    float border=stripe(abs(lane)-4.235+.013*dust,.074,aa);
    float grid=stripe(p.y+6.78,.153,aa)*stripe(lane-1.812,1.674,aa);
    float mark=stripe(p.x+13.138,.061,aa)*stripe(p.y+13.,45.6,aa);
    mark=max(mark,stripe(fract((p.y+13.)/6.625)-.5,.009,aa*.151)*stripe(p.x+18.47,5.32,aa)*stripe(p.y+13.,45.6,aa));
    float run=clamp(border*road+grid+median*road+mark,0.,1.);
    float fade=smoothstep(.109,.51,.5+.25*dust+.35*variation+.71*(stone.g-.5));
    vec3 strip=mix(vec3(.83,.805,.711),vec3(.914,.648,.239),max(mark,median));
    vec3 result=mix(base,asphalt,tarmac);
    result=mix(result,strip,run*fade*(.88+.102*dust));
    result*=1.-garage*joint*.371-(1.-garage)*tarmac*stripe(seams,.0017,aa*.17)*.128;
    result*=1.-max(stone.b*patches.g,sand.b*.3)*.612;
    float wet=smoothstep(.628,.726,patches.g-(sand.g-.5)*.16+variation*.122)*(.5+.5*garage);
    float pools=wet*smoothstep(.64,.66,stone.g*.21+.832*patches.g+.209*variation)*max(tarmac,gravel);
    if(climate>.5 && climate<1.5) {
        wet=.694+.306*wet;
        pools=clamp(.19+smoothstep(.413,.628,.574*patches.g+.426*stone.g+variation*.172),0.,1.);
    }
    result*=1.-.127*wet-.231*pools;
    if(climate>1.5) {
        float flakes=.221*stone.g+.114*dust+.396*patches.g+.268*weather;
        float slope=mix(.88,.546,road)+.162*variation-.29*track*road-.364*dirt_lane*ruts;
        vec3 ice=vec3(.698,.771,.837)+.14*variation+.143*dust+.179*flakes;
        result=mix(result,mix(ice,vec3(.431,.434,.412)+.1*dust,track*road*.43),smoothstep(.268,.92,slope+.326*flakes));
        pools*=.099;
    }
    float grime=1.-.44*(1.-smoothstep(0.,2.34,abs(p.x+24.5)))*stripe(p.y+12.,41.,2.);
    result*=grime;
    vec3 local=transpose(mat3(car))*(loc-car[3].xyz);
    vec2 d=abs(vec2(local.x,local.z));
    float underside=length(max(d-vec2(.594,1.532),vec2(0.)));
    float shadow=1.-smoothstep(.043,.777,underside);
    float tires=length(max(abs(d-vec2(.7325,1.15))-vec2(.092,.074),vec2(0.)));
    float stamp=1.-smoothstep(.012,.153,tires);
    float cavity=1.-smoothstep(.041,.44,tires);
    float factor=1.-.678*shadow;
    factor*=1.-.76*cavity;
    result*=mix(factor,.049,stamp);
    ALBEDO=max(vec3(.012),result);
    float reach=max(0.,local.z-2.14);
    float beam=1.-smoothstep(.66*reach,.83*reach+.03,abs(abs(local.x)-.594-.06*reach));
    float stripe0=smoothstep(.28,1.71,reach)*(1.-smoothstep(2.78,15.1,reach));
    vec3 flash=lamps.x*vec3(.731,.572,.359)*(.366*beam*stripe0);
    float rear=max(.0,-local.z-2.166);
    float tail=exp(-pow(abs(abs(local.x)-.814)*1.448,2.)-pow(abs(rear-1.11),2.))*smoothstep(.04,.331,rear);
    flash+=tail*(lamps.y*vec3(.384,.025,.008)+lamps.z*vec3(.243,.26,.217));
    EMISSION=flash;
    ROUGHNESS=mix(.894-.171*tarmac,.219,.87*pools+.13*wet);
    vec2 delta=texture(bump,p/4.15).xy*2.-1.;
    vec3 grad=vec3(delta.x,0.,delta.y)*(1.-pools)*(.508-.281*tarmac);
    NORMAL=normalize(NORMAL+(VIEW_MATRIX*vec4(grad,0.)).xyz);
}
