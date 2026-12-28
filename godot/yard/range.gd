extends Node3D
# A continuous 667.6 m road with two radius 37.5 m bends and a parallel articulation course.
const CENTER:=39.3
const ARC:=37.5
const HALF:=108.
const TOTAL:=HALF*4.+TAU*ARC
var rng:=RandomNumberGenerator.new()
var sun:=DirectionalLight3D.new()
var fill:=DirectionalLight3D.new()
var env:=Environment.new()
var sky_mat:=ShaderMaterial.new()
var ground:=ShaderMaterial.new()
var pines:Array[ShaderMaterial]=[]
var garage_lamps:Array[Light3D]=[]
var haze:=false
var night:=false
var weather:=0
var light_color:=StandardMaterial3D.new()
var concrete:=StandardMaterial3D.new()
var alpha_glass:=StandardMaterial3D.new()
var rubber:=StandardMaterial3D.new()
var columns:={}
var boxes:={}
var body:=StaticBody3D.new()
var cones:=[]
var truck
var windscreens:=[]
var shadows:=[]
var patches:=[]
var all_poles:=[]
var canopy_patches:={}
var blocks:={}
var forest_density:=1.
var headless:=false
var rain:=MultiMeshInstance3D.new()
var weather_material:=ShaderMaterial.new()

func _init():
    rng.seed=220695042
    name="Полигон"
    headless=DisplayServer.get_name()=="headless"

func load_uniform(shader:String)->ShaderMaterial:
    var mat:=ShaderMaterial.new()
    mat.shader=load("res://yard/"+shader+".gdshader")
    return mat

func rnd(a:float,b:float)->float:
    return rng.randf_range(a,b)

func setup(view):
    truck=view
    view.add_child(self)
    if headless:add_child(rain)
    add_child(body)
    body.name="Дорога"
    var sky:=WorldEnvironment.new()
    env.background_mode=Environment.BG_SKY
    env.sky=Sky.new()
    sky_mat=load_uniform("sky")
    sky_mat.set_shader_parameter("clouds",load("res://yard/aggregate.png"))
    env.sky.sky_material=sky_mat
    env.sky.radiance_size=Sky.RADIANCE_SIZE_256
    env.ambient_light_source=Environment.AMBIENT_SOURCE_SKY
    env.ambient_light_energy=.684
    env.tonemap_mode=Environment.TONE_MAPPER_FILMIC
    env.tonemap_exposure=.87
    env.fog_enabled=true
    env.fog_mode=Environment.FOG_MODE_DEPTH
    env.fog_depth_begin=16.
    env.fog_depth_end=434.
    env.fog_depth_curve=.8
    env.fog_density=.86
    env.fog_height_density=.0
    env.fog_sky_affect=.034
    env.fog_light_color=Color("abbfcc")
    env.fog_light_energy=.835
    sky.environment=env
    add_child(sky)
    sun.rotation_degrees=Vector3(-36.4,-37.,0.)
    sky_mat.set_shader_parameter("sun_vector",sun.transform.basis.z)
    sun.light_color=Color("ffebc9")
    sun.light_energy=1.2
    sun.shadow_enabled=true
    sun.shadow_opacity=.76
    sun.shadow_normal_bias=.916
    sun.shadow_bias=.046
    sun.directional_shadow_max_distance=57.
    sun.directional_shadow_split_1=.135
    sun.directional_shadow_split_2=.326
    sun.directional_shadow_split_3=.642
    sun.directional_shadow_blend_splits=true
    add_child(sun)
    fill.rotation_degrees=Vector3(-19.,126.,0.)
    fill.light_color=Color("acc8de")
    fill.light_specular=.215
    add_child(fill)
    ground=load_uniform("ground")
    ground.set_shader_parameter("noise_tex",load("res://yard/aggregate.png"))
    ground.set_shader_parameter("bump",load("res://yard/pebbles.png"))
    var road:=MeshInstance3D.new()
    var plane:=PlaneMesh.new()
    plane.size=Vector2(1030.,1030.)
    road.mesh=plane
    road.material_override=ground
    road.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    add_child(road)
    collision(Vector3(846,.38,846),Vector3(0,-.19,0))
    bumps()
    for i in range(5):
        var z:=24.+i*2.8
        var position0:=Vector3(-1.,.022,z)
        var size:=Vector3(1.7,.048,.43)
        unit(size,position0,Color("282c29"),true,"rubber")
        for j in range(5):unit(Vector3(.174,.002,.362),Vector3(-1.68+.341*j,.0463,z),Color("d9a24a"))
    if not headless:
        for i in 2:
            var mat:=load_uniform("trees")
            mat.set_shader_parameter("tree",load("res://yard/spruce%d.png"%i))
            pines.append(mat)
    road_edge()
    workshops()
    shelter()
    if not headless:
        mountains()
        forest()
        finish()
        precipitation()
    cycle(false,0)

func cycle(dark:bool,climate:int):
    night=dark
    weather=climate
    var wet:=climate==1
    var snow:=climate==2
    sun.shadow_opacity=.78 if climate==0 else .481
    sun.light_energy=.217 if night else (.55 if wet else (.854 if snow else 1.06))
    sun.light_color=Color("98bdec" if night else ("d7e7f3" if wet else ("fff5e0" if snow else "ffe8c8")))
    fill.light_energy=.164 if night else (.213 if wet else (.114 if snow else .092))
    env.ambient_light_source=Environment.AMBIENT_SOURCE_COLOR
    env.ambient_light_color=Color("7898be" if night else ("8aa2b8" if wet else ("99b5cf" if snow else "94b2c5")))
    env.ambient_light_sky_contribution=.316
    env.ambient_light_energy=.297 if night else (.549 if wet else (.36 if snow else .351))
    env.tonemap_exposure=1.174 if night else (.967 if wet else (.817 if snow else .747))
    env.background_energy_multiplier=.673 if night else (.741 if wet else .998)
    env.fog_light_color=Color("2d4161" if night else ("8aa2b2" if wet else ("c1d1d8" if snow else "b3c9d6")))
    env.fog_light_energy=.522 if night else (.884 if snow else .88)
    env.fog_depth_end=146. if wet else (206. if snow else 456.)
    env.fog_depth_begin=7. if climate>0 else 18.
    env.fog_density=.964 if climate>0 else .878
    sky_mat.set_shader_parameter("night",float(dark))
    sky_mat.set_shader_parameter("cloud",float(wet or snow))
    ground.set_shader_parameter("climate",float(climate))
    rain.visible=climate!=0
    if not headless:
        weather_material.set_shader_parameter("night",float(night))
        weather_material.set_shader_parameter("snow",float(snow))
    for mat in pines:mat.set_shader_parameter("snow",float(snow))
    for lamp in garage_lamps:lamp.visible=dark or wet
    light_color.emission_enabled=dark or wet
    light_color.emission=Color("ffbd70")
    light_color.emission_energy_multiplier=1.244 if dark else .546

func collision(size:Vector3,at:Vector3,axes:=Basis.IDENTITY):
    var sh:=BoxShape3D.new()
    sh.size=size
    var co:=CollisionShape3D.new()
    co.shape=sh
    body.add_child(co)
    co.transform=Transform3D(axes,at)

func part(bucket:Dictionary,mat:String,xf:Transform3D,tint:Color):
    if not bucket.has(mat):bucket[mat]=[]
    bucket[mat].append([xf,tint])

func unit(size:Vector3,at:Vector3,color:Color,solid:=false,finish0:="paint",rot:=Basis.IDENTITY):
    if solid:collision(size,at,rot)
    if not headless:part(boxes,finish0,Transform3D(rot*Basis.from_scale(size),at),color)

func tube(a:Vector3,b:Vector3,r:float,tone:Color,mat:="paint"):
    if headless:return
    var n:=(b-a).normalized()
    var x:=Vector3.FORWARD.cross(n)
    if x.length_squared()<.001:x=Vector3.UP.cross(n)
    x=x.normalized()
    var z:=x.cross(n).normalized()
    part(columns,mat,Transform3D(Basis(x*r,n*a.distance_to(b),z*r),(a+b)*.5),tone)

func batch(mesh:Mesh,data:Array,mat:Material,label:String,shade:=true,reach:=0.):
    if not data.size():return
    var inst:=MultiMeshInstance3D.new()
    inst.name=label
    var multi:=MultiMesh.new()
    multi.transform_format=MultiMesh.TRANSFORM_3D
    multi.use_colors=true
    multi.mesh=mesh
    multi.instance_count=data.size()
    for i in data.size():
        multi.set_instance_transform(i,data[i][0])
        multi.set_instance_color(i,data[i][1])
    inst.multimesh=multi
    inst.material_override=mat
    if reach>0.:
        inst.visibility_range_end=reach
        inst.visibility_range_end_margin=10.
    if not shade:inst.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    add_child(inst)

func finish():
    var cube:=BoxMesh.new()
    var cylinder:=CylinderMesh.new()
    cylinder.radial_segments=9
    cylinder.top_radius=1.
    cylinder.bottom_radius=1.
    cylinder.height=1.
    var paint:=StandardMaterial3D.new()
    for mat in [paint,alpha_glass,light_color,rubber,concrete]:
        mat.vertex_color_use_as_albedo=true
        mat.vertex_color_is_srgb=true
    paint.roughness=.767
    rubber.roughness=.933
    concrete.roughness=.984
    alpha_glass.roughness=.156
    alpha_glass.metallic=.63
    var mats:={"paint":paint,"iron":alpha_glass,"warm":light_color,"rubber":rubber,"cement":concrete}
    for key in boxes:batch(cube,boxes[key],mats[key],"Полигон • "+key)
    for key in columns:batch(cylinder,columns[key],mats[key],"Стойки • "+key)
    var cone:=CylinderMesh.new()
    cone.radial_segments=15
    cone.bottom_radius=.173
    cone.top_radius=.051
    cone.height=.513
    batch(cone,cones,paint,"Конусы")
    if all_poles.size()>0:batch(cylinder,all_poles,concrete,"Стволы",true,173.)

func height_at(x:float,z:float)->float:
    var u:=x-21.8
    var z0:=z+72.
    var y:=.0
    var width:=smoothstep(4.4,2.1,absf(u))
    if z0>0. and z0<26.:
        y=(.196+.119*sin(z0*1.471+u*2.197))*smoothstep(0.,3.7,z0)*smoothstep(26.,22.3,z0)
    if z>=-31. and z< -2.:
        y=smoothstep(-31.,-19.,z)*smoothstep(-2.,-14.,z)*2.277
    if z>9. and z<28.:
        y=(.132+.104*sin(z*1.421+u*1.676))*smoothstep(9.,11.9,z)*smoothstep(28.,24.6,z)
    if z>37. and z<72.:
        y=(.48+.172*u)*smoothstep(37.,46.,z)*smoothstep(72.,61.,z)
    return -.006+width*maxf(0.,y)
func bumps():
    var tool:=SurfaceTool.new()
    tool.begin(Mesh.PRIMITIVE_TRIANGLES)
    var nx:=19
    var nz:=451
    for j in range(nz):
        var z:=-76.+j*.34
        for i in range(nx):
            var x:=17.3+i*.5
            tool.add_vertex(Vector3(x,height_at(x,z),z))
            if i and j:
                var k:=j*nx+i
                for a in [k-1-nx,k-nx,k,k-1-nx,k,k-1]:tool.add_index(a)
    tool.generate_normals()
    var terrain:=tool.commit()
    var bump:=MeshInstance3D.new()
    bump.mesh=terrain
    bump.material_override=ground
    add_child(bump)
    var collider:=CollisionShape3D.new()
    var shape:=terrain.create_trimesh_shape()
    shape.backface_collision=true
    collider.shape=shape
    body.add_child(collider)

func lap_point(s:float,outer:float)->Vector3:
    var a:=HALF*2.
    var b:=ARC*PI
    var r:=ARC+outer
    if s<a:return Vector3(CENTER-r,0,s-HALF)
    if s<a+b:
        var w:=(s-a)/ARC
        return Vector3(CENTER-r*cos(w),0,HALF+r*sin(w))
    if s<a*2.+b:return Vector3(CENTER+r,0,HALF-(s-a-b))
    var w:=(s-a*2.-b)/ARC
    return Vector3(CENTER+r*cos(w),0,-HALF-r*sin(w))
func road_edge():
    for side in [-1,1]:
        var pp:=Vector3.ZERO
        for idx in range(121):
            var s:=TOTAL*idx/120.
            var p:=lap_point(s,5.64*side)
            var outer:=p.x<0.
            var barrier:bool=absf(p.z)>111. and side==1
            var free=(outer and absf(p.z+11.)<65.) or (not outer and (absf(absf(p.z)-85.)<8.5 or absf(p.z+42.)<9. or (p.x<40. and absf(p.z-16.)<18.)))
            if idx<120 and not free:
                var shift:=Vector3(0,.39,0)
                if barrier or idx%2==0:
                    var axis:=(p-lap_point(s,0.)).normalized()
                    var rot:=Basis(Vector3.UP,atan2(axis.x,axis.z))
                    unit(Vector3(.138,.762,.084),p+shift,Color("929993" if barrier else "ede7d6"),barrier,"paint",rot)
                    if not barrier:
                        unit(Vector3(.141,.173,.087),p+Vector3.UP*.627,Color("272c2f"),false,"paint",rot)
                        unit(Vector3(.147,.063,.091),p+Vector3.UP*.634,Color("be3024" if outer else "f3b147"),false,"paint",rot)
                if idx>0 and barrier and absf(pp.z)>111.:
                    var n=(pp-p).normalized()
                    var q:=Basis(Vector3.UP,atan2(n.x,n.z))
                    var sz:=p.distance_to(pp)+.02
                    unit(Vector3(.092,.285,sz),(p+pp)*.5+Vector3.UP*.592,Color("9ea8aa"),true,"paint",q)
                    for h in [.49,.67]:
                        unit(Vector3(.136,.07,sz),(p+pp)*.5+Vector3.UP*h,Color("c2c8c0"),false,"paint",q)
            pp=p
    for k in range(14):
        var z:=-67.+k*10.4
        for sign_x in [-1.,1.]:
            var a:=Vector3(21.8+sign_x*4.812,.0,z)
            unit(Vector3(.394,.072,.394),a+Vector3.UP*.036,Color("282b29"),true,"rubber")
            cones.append([Transform3D(Basis.IDENTITY,a+Vector3.UP*.322),Color("eb541d")])
            for i in 2:
                var f:=a+Vector3.UP*(.228+i*.168)
                tube(f-Vector3.UP*.037,f+Vector3.UP*.037,.151-.042*i,Color("eeeedd"))
    # Catch only a run that has already left the surrounding scenery.
    for side in [-1.,1.]:
        collision(Vector3(2.,6.,388.),Vector3(CENTER+side*111.,2.,0.))
        collision(Vector3(228.,6.,2.),Vector3(CENTER,2.,side*181.))
func workshops():
    var wall:=Color("c0bcab")
    var edges:=Color("38484a")
    var sill:=Color("667178")
    var windows:=Color("49677a")
    var rust:=Color("b44622")
    for unit_id in 3:
        var z0:=-39.5+unit_id*27.5
        var h:=6.48+(.46 if unit_id==1 else 0.)
        unit(Vector3(15.,h,26.8),Vector3(-32.,h*.5,z0),wall,true,"cement")
        unit(Vector3(15.7,.265,27.23),Vector3(-32.,h,z0),edges)
        unit(Vector3(15.22,.21,27.),Vector3(-32.,h-.39,z0),sill)
        unit(Vector3(15.19,.315,26.83),Vector3(-32.,4.89,z0),rust)
        unit(Vector3(15.06,.755,26.89),Vector3(-32.,.375,z0),Color("5e6261"))
        for j in range(4):
            var a:=z0+(float(j)-1.5)*6.625
            var hue:=Color("3c585a" if j!=2 else "6d807d")
            unit(Vector3(.357,4.62,5.48),Vector3(-24.47,2.31,a),edges)
            unit(Vector3(.524,4.4,5.01),Vector3(-24.417,2.2,a),hue)
            for k in range(12):
                unit(Vector3(.582,.036,5.026),Vector3(-24.43,.107+.355*k,a),edges)
            for k in range(4):
                unit(Vector3(.616,.592,.958),Vector3(-24.441,3.102,a+1.184*(k-1.5)),Color("17323f"))
                unit(Vector3(.635,.468,.831),Vector3(-24.432,3.114,a+1.184*(k-1.5)),windows,false,"iron")
            unit(Vector3(.775,.107,5.75),Vector3(-24.136,4.62,a),sill)
            unit(Vector3(.25,.141,1.431),Vector3(-23.929,4.517,a),Color("f7ebc7"),false,"warm")
            for sign_z in [-1,1]:
                tube(Vector3(-23.67,0,a+2.688*sign_z),Vector3(-23.67,1.18,a+2.688*sign_z),.077,Color("d9a738"))
                tube(Vector3(-23.67,.67,a+2.688*sign_z),Vector3(-23.67,.89,a+2.688*sign_z),.08,edges)
                unit(Vector3(.113,.17,.074),Vector3(-24.09,1.47,a+.167*sign_z),Color("9faead"))
            unit(Vector3(.161,.922,5.28),Vector3(-24.411,h-1.08,a),edges)
            for k in range(5):unit(Vector3(.174,.821,.932),Vector3(-24.402,h-1.079,a+1.024*(k-2)),windows,false,"iron")
            if j%2==0 and not headless:lamp(Vector3(-22.8,4.415,a),5.41,2.08)
        for k in range(56):
            var z:=z0-13.244+k*.481
            unit(Vector3(.135,1.357,.037),Vector3(-24.511,h-.912,z),Color("93958e"))
        tube(Vector3(-24.18,0,z0-13.22),Vector3(-24.18,h,z0-13.22),.112,sill)
        for offset in [-5.,-1.,4.]:
            var y:=h+rnd(.5,1.92)
            tube(Vector3(-31.33,h,z0+offset),Vector3(-31.33,y,z0+offset),.364,sill)
            tube(Vector3(-31.33,y,z0+offset),Vector3(-31.33,y+.14,z0+offset),.498,edges)
    # Freestanding steel service canopy.
    unit(Vector3(13.45,.322,8.94),Vector3(-18.9,5.623,41.146),sill)
    unit(Vector3(13.963,.252,9.221),Vector3(-18.9,5.912,41.146),rust)
    for x in [-24.3,-13.48]:
        for z in [37.6,44.7]:
            unit(Vector3(.414,5.617,.413),Vector3(x,2.817,z),sill,true)
            unit(Vector3(.57,.376,.57),Vector3(x,.188,z),Color("9a9682"))
            unit(Vector3(.452,.147,.452),Vector3(x,1.5,z),rust)
    if not headless:lamp(Vector3(-18.9,5.123,41.2),7.,4.12)
    var prev:=Vector3.ZERO
    for i in range(10):
        var p:=Vector3(-10.2,0.,-127.+i*28.3)
        collision(Vector3(.213,8.,.214),p+Vector3.UP*4.)
        tube(p,p+Vector3.UP*8.46,.151,Color("767568"))
        tube(p+Vector3(-1.04,7.83,0),p+Vector3(1.05,7.83,0),.067,edges)
        tube(p+Vector3(0,5.67,0),p+Vector3(2.411,7.17,0),.063,sill)
        unit(Vector3(1.12,.156,.354),p+Vector3(2.457,7.136,0),edges)
        unit(Vector3(.88,.054,.262),p+Vector3(2.457,7.0325,0),Color("fff6df"),false,"warm")
        if not headless and absf(p.z)<78.:lamp(p+Vector3(2.457,6.821,0),11.75,7.96)
        for x in [-.916,0.,.917]:
            var a:=p+Vector3(x,7.995,0.)
            tube(a-Vector3.UP*.19,a,.061,Color("3d4230"))
            if i:
                var b:=prev+Vector3(x,7.995,0.)
                var q:=a
                for j in range(1,11):
                    var t:=j*.1
                    var f:Vector3=a.lerp(b,t)-Vector3.UP*(.442+x*.03)*4.*t*(1.-t)
                    tube(q,f,.0158,Color("262821"))
                    q=f
        prev=p
func lamp(p:Vector3,r:float,power:float):
    var spot:=SpotLight3D.new()
    spot.position=p
    spot.spot_angle=62.
    spot.spot_range=r
    spot.light_energy=power
    spot.light_color=Color("fbd7a3")
    spot.rotation_degrees=Vector3(-90.,0.,0.)
    add_child(spot)
    garage_lamps.append(spot)
func shelter():
    # A distant communications tower, warning chevrons and armco ends.
    var p:=Vector3(48.,0.,62.)
    var h:=37.
    var col:=Color("c04c28")
    var off:=Color("e5ddc8")
    for i in 12:
        var z0:=i/12.
        var z1:=(i+1)/12.
        var tint:=col if i%4<2 else off
        for j in 3:
            var x:=Vector3(cos(j*TAU/3.),0,sin(j*TAU/3.))
            var y:=Vector3(cos((j+1)*TAU/3.),0,sin((j+1)*TAU/3.))
            var a:=p+x*(3.-2.53*z0)+Vector3.UP*h*z0
            var b:=p+x*(3.-2.53*z1)+Vector3.UP*h*z1
            var c:=p+y*(3.-2.53*z1)+Vector3.UP*h*z1
            var d:=p+y*(3.-2.53*z0)+Vector3.UP*h*z0
            tube(a,b,.116,tint);tube(a,c,.049,tint);tube(d,b,.049,tint);tube(b,c,.061,tint)
            if i==0:collision(Vector3(.246,3.4,.246),a+Vector3.UP*1.7)
    tube(p+Vector3.UP*h,p+Vector3.UP*(h+6.),.1,col)
    tube(p+Vector3.UP*(h+6.),p+Vector3.UP*(h+6.32),.163,Color("fb5334"),"warm")
    for side in [-1.,1.]:
        var at:=Vector3(1.8,0.,129.*side)
        unit(Vector3(2.435,.937,.091),at+Vector3.UP*1.65,off)
        for x in [-.76,.0,.76]:
            for y in [-1.,1.]:
                unit(Vector3(.475,.261,.112),at+Vector3(x,1.65+y*.159,0),col,false,"paint",Basis(Vector3.BACK,-.746*y))
        for x in [-.947,.947]:tube(at+Vector3(x,0,0),at+Vector3(x,1.96,0),.066,Color("717775"))

func mountains():
    var mat:=StandardMaterial3D.new()
    mat.vertex_color_use_as_albedo=true
    mat.vertex_color_is_srgb=true
    mat.cull_mode=BaseMaterial3D.CULL_DISABLED
    mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
    for band in range(2):
        var st:=SurfaceTool.new()
        st.begin(Mesh.PRIMITIVE_TRIANGLES)
        var noise:=FastNoiseLite.new()
        noise.seed=369+91*band
        noise.frequency=.012
        noise.fractal_octaves=6
        var nx:=688
        var nz:=9
        for k in range(nz):
            for i in range(nx+1):
                var a:=TAU*i/nx
                var c:=Vector3(cos(a),0,sin(a))
                var r:=196.+band*114.+k*14.23
                var loc:=c*r
                var n:=noise.get_noise_2d(loc.x,loc.z)
                var base:=k/float(nz-1)
                var y:=base*(29.+32.*band+17.*sin(a*4.77+band*14.1)+12.*cos(a*8.+1.2*band))+base*n*21.6-2.
                st.set_color(Color("344847").lerp(Color("879396"),clampf(.317*band+.27*n+base*.24,.0,1.)))
                st.add_vertex(loc+Vector3(CENTER,y,0.))
                if i and k:
                    var ix:=k*(nx+1)+i
                    for idx in [ix-nx-2,ix-nx-1,ix,ix-nx-2,ix,ix-1]:st.add_index(idx)
        st.generate_normals()
        var m:=MeshInstance3D.new()
        m.mesh=st.commit()
        m.material_override=mat
        m.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
        add_child(m)

func forest():
    # Cells limit the number of alpha-tested cards for the cockpit and side mirrors.
    for i in range(4650):
        var x:=rnd(-227.,282.)
        var z:=rnd(-264.,251.)
        var d:=absf(Vector2(x-CENTER,maxf(absf(z)-HALF,0.)).length()-ARC)
        var inside:=x>8. and x<69. and absf(z)<113.
        if d<10.5 or (x< -2. and x> -49. and absf(z+11.)<80.):continue
        if d<26. and rnd(0.,1.)<.6:continue
        if inside:
            if x<32. or (absf(z+42.)<16. or absf(z)>74.):continue
            if (Vector2(x,z)-Vector2(48.,62.)).length()<11.:continue
        if x> -12. and x<104. and absf(z)>119. and absf(z)<153.:continue
        var radius:=rnd(7.08,25.27)
        if inside:radius*=.76
        var pivot:=Vector3(x,-.48,z)
        var species:=int(rng.randf()<.412)
        var hue:=Color("bacac9").lerp(Color("faf6da"),rng.randf())
        plant(pivot,radius,species,hue)
        if d<34.:all_poles.append([Transform3D(Basis.from_scale(Vector3(.112,radius*.7,.112)),pivot+Vector3.UP*radius*.341),Color("66513c")])
    for i in 2:
        var mesh:=foliage()
        for key in canopy_patches:
            if key.z!=i:continue
            batch(mesh,canopy_patches[key],pines[i],"Ели",true,358.)
    grasses()

func plant(pos:Vector3,h:float,kind:int,color:Color):
    var cell:=Vector3i(floori(pos.x/74.),floori(pos.z/74.),kind)
    if not canopy_patches.has(cell):canopy_patches[cell]=[]
    var axis:=Basis(Vector3.UP,rnd(-PI,PI))*Basis.from_scale(Vector3(h,h,h))
    canopy_patches[cell].append([Transform3D(axis,pos),color])

func foliage()->ArrayMesh:
    var triangles:=SurfaceTool.new()
    triangles.begin(Mesh.PRIMITIVE_TRIANGLES)
    for i in range(3):
        var a:=i*PI/3.
        var x:=Vector3(cos(a),0,sin(a))
        for pt in [Vector2(0,0),Vector2(1,0),Vector2(1,1),Vector2(0,0),Vector2(1,1),Vector2(0,1)]:
            triangles.set_uv(pt)
            triangles.set_normal(Vector3.UP)
            triangles.add_vertex(Vector3.UP*(1.-pt.y)+x*(pt.x-.5)*.49)
    return triangles.commit()

func grasses():
    var patches0:Array=[]
    var mat:=StandardMaterial3D.new()
    mat.vertex_color_use_as_albedo=true
    mat.vertex_color_is_srgb=true
    mat.roughness=1.
    mat.cull_mode=BaseMaterial3D.CULL_DISABLED
    var g:=SurfaceTool.new()
    g.begin(Mesh.PRIMITIVE_TRIANGLES)
    for j in range(17):
        var theta:=j*TAU/17.
        var x:=Vector3(cos(theta),0,sin(theta))
        var z:=x.cross(Vector3.UP)
        var at:=x*rnd(.013,.233)
        var t:=at+x*rnd(-.07,.23)+Vector3.UP*rnd(.19,.62)
        var w:=rnd(.019,.048)
        g.set_normal((Vector3.UP+x*.73).normalized())
        for p in [at-z*w,t,at+z*w]:g.add_vertex(p)
    var mesh:=g.commit()
    for i in range(8800):
        var p:=lap_point(rnd(0.,TOTAL),rnd(6.13,18.)*(1. if i%2 else -1.))
        if p.x<0. and p.x> -39. and absf(p.z+11.)<63.:continue
        if p.x>0. and p.x<38. and (absf(p.z+42.)<7. or absf(absf(p.z)-85.)<8. or (p.x>16.6 and p.x<27.)):continue
        var t:=rnd(.317,.831)
        var basis0:=Basis(Vector3.UP,rnd(-PI,PI))*Basis.from_scale(Vector3(t,t,t))
        patches0.append([Transform3D(basis0,p-Vector3.UP*.043),Color("50572e").lerp(Color("aaa26b"),rnd(0.,1.))])
    batch(mesh,patches0,load_uniform("grasses"),"Сухая трава",false)
func precipitation():
    var multi:=MultiMesh.new()
    multi.transform_format=MultiMesh.TRANSFORM_3D
    multi.use_custom_data=true
    var flake:=QuadMesh.new()
    flake.size=Vector2(1.,1.)
    multi.mesh=flake
    multi.instance_count=13600
    for i in multi.instance_count:
        multi.set_instance_transform(i,Transform3D.IDENTITY)
        multi.set_instance_custom_data(i,Color(rng.randf(),rng.randf(),rng.randf(),rng.randf()))
    rain.multimesh=multi
    weather_material=load_uniform("precip")
    rain.material_override=weather_material
    rain.custom_aabb=AABB(Vector3(-266,-13,-266),Vector3(532,70,532))
    rain.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    rain.visible=false
    add_child(rain)
func sync_frame():
    if headless:return
    var car:Transform3D=truck.rig.global_transform
    ground.set_shader_parameter("car",car)
    ground.set_shader_parameter("lamps",Vector3(truck.channel.x,truck.channel.y+.216*truck.auxiliary.x,truck.auxiliary.y))
    if weather!=0:
        weather_material.set_shader_parameter("vehicle",car)
        weather_material.set_shader_parameter("time_s",truck.sample_clock)
        weather_material.set_shader_parameter("lit",truck.channel.x)
# Arc length along the circuit at the current vehicle position.
func station(loc:Vector3)->float:
    var rel:=Vector2(loc.x-CENTER,maxf(0.,absf(loc.z)-HALF))
    var angle:=acos(clampf(-rel.x/maxf(.001,rel.length()),-1.,1.))
    if loc.z>HALF:return HALF*2.+ARC*angle
    if loc.z< -HALF:return TOTAL-ARC*angle
    if loc.x>CENTER:return HALF*3.+PI*ARC-loc.z
    return HALF+loc.z
func lane_error(loc:Vector3)->float:
    var diff:=loc-lap_point(station(loc),1.8)
    return Vector2(diff.x,diff.z).length()
func pursue(vehicle:Transform3D,velocity:float)->Vector2:
    var rear:=vehicle.origin-vehicle.basis.z*1.15
    var u:=station(rear)
    var lead:=clampf(4.62+velocity*.426,5.2,12.)
    var ahead:=lap_point(fposmod(u+lead,TOTAL),1.8)
    var target:=vehicle.basis.transposed()*(ahead-rear)
    var steering:=atan(4.6*target.x/maxf(1.,target.x*target.x+target.z*target.z))
    var curve:=smoothstep(66.,97.,absf(rear.z))
    var speed:=lerpf(14.65,9.58,curve)
    return Vector2(clampf(steering*1.043,-.446,.446),speed)
