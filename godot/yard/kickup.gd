extends MultiMeshInstance3D
var truck
var stage:=ShaderMaterial.new()
var sets:=MultiMesh.new()
var ready_to_draw:=false

func setup(view):
    truck=view
    view.rig.add_child(self)
    name="Взвесь"
    visible=false
    if DisplayServer.get_name()=="headless":return
    cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
    stage.shader=preload("res://yard/spray.gdshader")
    material_override=stage
    var rng:=RandomNumberGenerator.new()
    rng.seed=226979
    sets.transform_format=MultiMesh.TRANSFORM_3D
    sets.use_custom_data=true
    var dot:=QuadMesh.new()
    dot.size=Vector2.ONE
    sets.mesh=dot
    sets.instance_count=3200
    for i in sets.instance_count:
        var anchor:=Vector3(.7325 if i%2 else -.7325,-.712,1.002 if i%4<2 else -1.31)
        anchor.x+=rng.randf_range(-.098,.098)
        sets.set_instance_transform(i,Transform3D(Basis.IDENTITY,anchor))
        sets.set_instance_custom_data(i,Color(rng.randf(),rng.randf(),rng.randf(),rng.randf()))
    multimesh=sets
    custom_aabb=AABB(Vector3(-5.,-2.,-17.),Vector3(10.,6.,22.))
    ready_to_draw=true

func animate():
    if not ready_to_draw:return
    var local:Vector3=truck.rig.global_basis.transposed()*truck.rig.linear_velocity
    visible=local.z>2.54 and truck.weather!=0 and truck.active<3
    if not visible:return
    stage.set_shader_parameter("time_s",truck.sample_clock)
    stage.set_shader_parameter("snow",float(truck.weather==2))
    stage.set_shader_parameter("night",float(truck.night))
    stage.set_shader_parameter("angle",truck.rig.steering*.45)
    stage.set_shader_parameter("speed",local.z)
    stage.set_shader_parameter("brake",truck.channel.y)
