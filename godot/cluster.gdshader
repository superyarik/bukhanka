shader_type spatial;
render_mode unshaded, cull_back, shadows_disabled, fog_disabled;

uniform sampler2D scale_marks : filter_linear_mipmap,repeat_disable;
uniform vec4 status = vec4(0.0); // speed (km/h), trip (km), instruments, brake
uniform vec2 arrows = vec2(0.0);
uniform float night = 0.0;

float line_dist(vec2 v, vec2 a, vec2 b) {
    vec2 d=b-a;
    return length(v-a-clamp(dot(v-a,d)/dot(d,d),0.,1.)*d);
}
float digit(vec2 pt,int n,float aa) {
    // Seven-segment LCD masks. a=bit 0, middle=bit 6.
    int code=63;
    if(n==1) code=6;
    if(n==2) code=91;
    if(n==3) code=79;
    if(n==4) code=102;
    if(n==5) code=109;
    if(n==6) code=125;
    if(n==7) code=7;
    if(n==8) code=127;
    if(n==9) code=111;
    pt.x-=pt.y*.091;
    float d=100.;
    if ((code & 1)!=0) d=min(d,line_dist(pt,vec2(-2.2,-5.),vec2(2.2,-5.)));
    if ((code & 2)!=0) d=min(d,line_dist(pt,vec2(2.5,-4.5),vec2(2.5,-.51)));
    if ((code & 4)!=0) d=min(d,line_dist(pt,vec2(2.5,.51),vec2(2.5,4.5)));
    if ((code & 8)!=0) d=min(d,line_dist(pt,vec2(-2.2,5.),vec2(2.2,5.)));
    if ((code & 16)!=0) d=min(d,line_dist(pt,vec2(-2.5,.51),vec2(-2.5,4.5)));
    if ((code & 32)!=0) d=min(d,line_dist(pt,vec2(-2.5,-4.5),vec2(-2.5,-.51)));
    if ((code & 64)!=0) d=min(d,line_dist(pt,vec2(-2.2,0.),vec2(2.2,0.)));
    return 1.-smoothstep(.66-aa,.66+aa,d);
}
void fragment() {
    vec2 p=(UV-.5)*206.;
    float r=length(p);
    float aa=max(.12,.45*fwidth(p.x));
    if(r>98.6) discard;
    vec3 surface=vec3(.039,.047,.049)*(1.-.53*night);
    surface += vec3(.022,.031,.034)*smoothstep(27.,95.,-p.y);
    float label=texture(scale_marks,p/188.+.5).r;
    vec3 light=mix(vec3(.728,.739,.671)*(1.-.81*night),vec3(.879,.99,.745),status.z);
    if(p.y< -14. && p.y> -38. && abs(p.x)<43.) {
        if(abs(p.x)<15.) light=vec3(.118,.017,.01)+status.w*vec3(1.02,.08,.019);
        else light=vec3(.03,.095,.041)+vec3(.106,1.11,.224)*(p.x<0.?arrows.x:arrows.y);
    }
    vec3 col=mix(surface,light,label);
    vec2 lcd=vec2(p.x,p.y-52.);
    if (abs(lcd.x)<37. && abs(lcd.y)<27.) {
        float contrast=0.;
        if(lcd.y<12.5) {
            bool top=lcd.y<0.;
            float count=top?6.:4.;
            float spacing=top?8.7:8.36;
            float acc=top?floor(2306.+status.y):floor(mod(184.+10.*status.y,10000.));
            float i=floor(lcd.x/spacing+.5*count);
            float pos=(i-.5*count+.5)*spacing+((!top && i>2.5)?2.23:0.);
            if(i>=0. && i<count) {
                int num=int(floor(mod(acc / pow(10.,count-1.-i),10.)));
                contrast=digit(vec2(lcd.x-pos,lcd.y+(top?13.5:-6.4)),num,aa);
            }
            if(!top && distance(vec2(p.x,p.y),vec2(9.42,63.1))<1.17) contrast=1.;
        }
        else {
            float n=floor(lcd.x/5.3+5.5);
            if(n>=0. && n<11. && abs(lcd.x-(n-5.)*5.3)<2.06 && lcd.y<22.5 && lcd.y>18.-.48*n) contrast=mix(.22,1.,step(n,7.));
        }
        vec3 field=mix(vec3(.365,.436,.282)*(1.-.8*night),vec3(.421,.618,.238),status.z);
        col=mix(field,vec3(.038,.076,.029),contrast);
    }
    float t=radians(-112.+1.4*clamp(status.x,0.,160.));
    vec2 dir=vec2(sin(t),-cos(t));
    float ndist=line_dist(p,-dir*6.,dir*78.);
    float thick=mix(2.76,.81,clamp(r/78.,0.,1.));
    col=mix(col,vec3(1.,.139,.058)*(.883-.43*night+.512*status.z),1.-smoothstep(thick-aa,thick+aa,ndist));
    col=mix(col,vec3(.1,.11,.119)*(1.-night*.52),1.-smoothstep(9.3-aa,9.3+aa,r));
    col=mix(col,vec3(.054,.055,.061)*(1.-night*.52),1.-smoothstep(5.1-aa,5.1+aa,r));
    ALBEDO=col;
}
