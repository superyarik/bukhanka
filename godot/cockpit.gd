extends Node3D
# A separate cockpit overlay. No extra nodes or custom shader dependency inside any GLB.
const REFLECTION_LAYER := 1 << 14
var host
var dial := ShaderMaterial.new()
var gauge := MeshInstance3D.new()
var mirrors: Array[Dictionary] = []
var trip := 0.
var enabled := true

func setup(view):
    host=view
    view.rig.add_child(self)
    position=view.OFFSET
    name="Instruments"
    var plane := QuadMesh.new()
    plane.size=Vector2(.206,.206)
    gauge.mesh=plane
    dial.shader=load("res://cluster.gdshader")
    dial.set_shader_parameter("scale_marks",load("res://gauge.svg"))
    gauge.material_override=dial
    gauge.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    add_child(gauge)
    gauge.rotation.y=PI
    gauge.position=Vector3(-.104,1.194,.534)
    if DisplayServer.get_name()=="headless":return
    rear_view(0,Vector3(.003,1.776,.361),Vector3(.149,.1,-.984),Vector3(.11,.0335,.004),Vector2i(528,162))
    for sign_x in [-1,1]:
        rear_view(sign_x,Vector3(sign_x*1.0294,1.5516,.4197),Vector3(-.319*sign_x,.060,-.946),Vector3(.0652,.1198,.0396),Vector2i(192,352))

func rear_view(side:int, location:Vector3, norm:Vector3, outline:Vector3, resolution:Vector2i):
    var viewport:=SubViewport.new()
    viewport.name="Mirror_%d"%side
    viewport.size=resolution
    viewport.render_target_update_mode=SubViewport.UPDATE_DISABLED
    viewport.disable_3d=false
    add_child(viewport)
    var cam:=Camera3D.new()
    viewport.add_child(cam)
    cam.cull_mask=cam.cull_mask & ~REFLECTION_LAYER
    cam.near=.042 if side!=0 else .024
    cam.far=360.
    cam.fov=38. if side!=0 else 10.1
    cam.current=true
    var plate:=MeshInstance3D.new()
    var plane:=QuadMesh.new()
    plane.size=Vector2(outline.x*2.,outline.y*2.)
    plate.mesh=plane
    plate.layers=REFLECTION_LAYER
    plate.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    var shader:=ShaderMaterial.new()
    shader.shader=load("res://mirror.gdshader")
    shader.set_shader_parameter("shape",outline)
    shader.set_shader_parameter("camera_tex",viewport.get_texture())
    plate.material_override=shader
    add_child(plate)
    var z:=norm.normalized()
    var x:=Vector3.UP.cross(z).normalized()
    var axis:=Basis(x,z.cross(x).normalized(),z)
    var pos=location+z*(.0068 if side==0 else .0033)
    var at:=Transform3D(axis,pos)
    plate.transform=at
    plate.visible=false
    var pivot:=Vector3.ZERO
    var hinge:="Body"
    if side!=0:
        hinge="Door_FL" if side==1 else "Door_FR"
        var nums=host.pivots[hinge].position
        pivot=Vector3(nums[0],nums[1],nums[2])
    mirrors.append({"camera":cam,"plate":plate,"viewport":viewport,"start":at,"side":side,"pivot":pivot,"hinge":hinge})

func run_mirrors():
    # Project the two door mirrors about the same hinges as their visible shells.
    for mirror in mirrors:
        var plate:MeshInstance3D=mirror.plate
        var viewport:SubViewport=mirror.viewport
        var side:int=mirror.side
        var use:bool=host.pilot and enabled and host.active<=1 and not (host.edition.enabled and side==0)
        if use:
            var xf:Transform3D=mirror.start
            var basis0:=Basis.IDENTITY
            if side!=0:
                var door:Node3D=host.body_levels[host.active].find_child(mirror.hinge,true,false)
                basis0=door.basis
                xf=Transform3D(basis0*xf.basis,mirror.pivot+basis0*(xf.origin-mirror.pivot))
            plate.transform=xf
            use=host.camera.is_position_in_frustum(plate.global_position)
            if use:
                var cam:Camera3D=mirror.camera
                cam.global_position=plate.global_position+plate.global_basis.z*.002
                var ray:=Vector3(.002,-.071,-1.) if side==0 else Vector3(.133*side,-.144,-1.)
                var delta:=to_local(host.camera.global_position)-Vector3(.412,1.644,-.235)
                ray=basis0*(ray-delta*.76)
                cam.look_at(cam.global_position+global_basis*ray,global_basis.y)
        plate.visible=use
        viewport.render_target_update_mode=SubViewport.UPDATE_ALWAYS if use else SubViewport.UPDATE_DISABLED

func refresh():
    gauge.visible=host.active==0 or host.active==1
    if gauge.visible:
        var speed:float=host.rig.linear_velocity.length()*3.6
        dial.set_shader_parameter("status",Vector4(speed,trip,host.auxiliary.x,host.channel.y))
        dial.set_shader_parameter("arrows",Vector2(host.channel.z,host.channel.w))
        dial.set_shader_parameter("night",float(host.night))
    run_mirrors()
