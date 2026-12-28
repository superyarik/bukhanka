extends RefCounted
# Mesh sets share the live vehicle, wheel contacts, suspension, steering and the four PBR atlases.
const NAMES = ["Пассажирская", "Экспедиция · оранжевая", "Экспедиция · защитная"]
const IDS = ["stock", "orange", "green"]
const WHEELS = ["Wheel_FL","Wheel_FR","Wheel_RL","Wheel_RR"]
const SWATCH = ["#88a08d","#f76620","#879267"]
var host
var index := 0
var spec: Dictionary
var levels := []
var colliders := []
var picker := Button.new()
var paint := Color.WHITE
var lamps := {}
var enabled: bool:
    get:return index != 0

func setup(view, stack: VBoxContainer):
    host = view
    spec = JSON.parse_string(FileAccess.get_file_as_string("res://expedition.json"))
    picker.focus_mode=Control.FOCUS_NONE
    picker.mouse_default_cursor_shape=Control.CURSOR_POINTING_HAND
    picker.flat=true
    picker.alignment=HORIZONTAL_ALIGNMENT_LEFT
    picker.add_theme_font_size_override("font_size",16)
    picker.tooltip_text="Z — следующая машина. 5 — пассажирская, 6 — оранжевая, 7 — защитная"
    picker.pressed.connect(next)
    stack.add_child(picker)
    stack.move_child(picker,1)
    # Additional collision volumes for the basket, guard, rear bumper and external spare.
    for q in [[Vector3(1.59,.208,2.85),Vector3(0,2.175,-1.538)],
              [Vector3(1.66,.142,.133),Vector3(0,.587,1.067)],
              [Vector3(1.645,.492,.069),Vector3(0,.952,.986)],
              [Vector3(1.896,.152,.113),Vector3(0,.587,-3.353)],
              [Vector3(.644,.644,.226),Vector3(.098,1.154,-3.493)]]:
        var hull:=CollisionShape3D.new()
        var box:=BoxShape3D.new()
        box.size=q[0]
        hull.shape=box
        hull.disabled=true
        host.rig.add_child(hull)
        hull.position=host.OFFSET+q[1]
        colliders.append(hull)
    update_picker()
    for arg in OS.get_cmdline_user_args():
        if arg.begins_with("--variant="):
            var key:=arg.trim_prefix("--variant=")
            if IDS.has(key):select(IDS.find(key))
            else:push_warning("Unknown variant "+key)

func update_picker():
    picker.text="●  "+NAMES[index]+"     ·     Z  сменить машину"
    picker.add_theme_color_override("font_color",Color(SWATCH[index]).lerp(Color.WHITE,.28))
    picker.add_theme_color_override("font_hover_color",Color.WHITE)

func next():
    select((index+1)%3)

func lamp(key:String) -> StandardMaterial3D:
    if key not in lamps:
        var a:=StandardMaterial3D.new()
        a.albedo_color=Color("af130c") if key=="RearFog" else Color("cccac2")
        a.emission_enabled=true
        a.emission=Color("ff1606") if key=="RearFog" else Color("fff4df")
        a.roughness=.21
        a.emission_energy_multiplier=0.
        lamps[key]=a
    return lamps[key]

func load_level(lod: int):
    var stock:Node3D=host.body_levels[lod]
    var prefab:PackedScene=load("res://vehicle/UAZ-Expedition-LOD%d.glb"%lod)
    var kit:=prefab.instantiate()
    var original:=stock.find_child("Body",true,false) as MeshInstance3D
    var textured:=original.mesh.surface_get_material(0) as StandardMaterial3D
    var glass:=original.mesh.surface_get_material(1) as StandardMaterial3D
    var enamel:=ShaderMaterial.new()
    enamel.shader=preload("res://expedition.gdshader")
    enamel.set_shader_parameter("base_color",textured.albedo_texture)
    enamel.set_shader_parameter("orm",textured.roughness_texture)
    enamel.set_shader_parameter("relief",textured.normal_texture)
    var solid:=StandardMaterial3D.new()
    solid.roughness=.291
    solid.metallic=.051
    var bindings:=[]
    var attachments:={}
    for part in kit.find_children("*","MeshInstance3D",true,false):
        var name_key:=String(part.name)
        var record:={}
        var node:MeshInstance3D
        if name_key=="Ladder" or name_key=="Carrier":
            node=MeshInstance3D.new()
            node.name=name_key
            node.transform=part.transform
            stock.add_child(node)
            attachments[name_key]=node
            var point=spec.pivots[name_key]
            assert(node.position.distance_to(Vector3(point[0],point[2],-point[1]))<.00005)
        elif name_key in WHEELS:
            node=host.visuals[lod][WHEELS.find(name_key)]
        else:
            node=stock.find_child(name_key,true,false) as MeshInstance3D
            assert(node!=null and node.position.distance_to(part.position)<.00005,name_key)
        var overrides:=[]
        if node.mesh:
            for j in node.mesh.get_surface_count():
                overrides.append(node.get_surface_override_material(j))
        record.original=[node.mesh,overrides]
        record.node=node
        var assigned:=[]
        for j in part.mesh.get_surface_count():
            var src=part.mesh.surface_get_material(j) as StandardMaterial3D
            var mat:Material=src
            match src.resource_name:
                "GlassAtlas":mat=glass
                "BaseAtlas":
                    mat=textured
                    # Only the body carries the inherited multi-circuit tail and head lamps.
                    if name_key=="Body":mat=original.get_active_material(0)
                "EnamelAtlas":mat=enamel
                "KitEnamel":mat=solid
                "RearFog","Reversing","PlateLamp":mat=lamp(src.resource_name)
                "BlackRim","Accessories","AccessorySteel":pass
                _:assert(false,"Unknown surface "+src.resource_name)
            assigned.append(mat)
        record.kit=[part.mesh,assigned]
        bindings.append(record)
    assert(bindings.size()==15 and attachments.size()==2)
    levels.append({"bindings":bindings,"enamel":enamel,"solid":solid,"joints":attachments})
    kit.free()

func select(value:int):
    if value==index or value<0 or value>=IDS.size():return
    if value>0 and levels.is_empty():
        for lod in 4:load_level(lod)
    var swap_meshes:bool=enabled!=(value>0)
    index=value
    if enabled:
        var rgb=spec.paint[IDS[index]]
        paint=Color(rgb[0],rgb[1],rgb[2])
    for entry in levels:
        if enabled:
            entry.enamel.set_shader_parameter("paint",paint.linear_to_srgb())
            entry.solid.albedo_color=paint.linear_to_srgb()
        if not swap_meshes:continue
        for binding in entry.bindings:
            var dst:MeshInstance3D=binding.node
            var state:Array=binding.kit if enabled else binding.original
            # Clear stale overrides when a mesh changes its surface count.
            if dst.mesh:
                for j in dst.mesh.get_surface_count():dst.set_surface_override_material(j,null)
            dst.mesh=state[0]
            dst.visible=host.active==levels.find(entry) if String(dst.name).begins_with("Wheel_") else dst.mesh!=null
            for j in state[1].size():dst.set_surface_override_material(j,state[1][j])
    for hull in colliders:hull.set_deferred("disabled",not enabled)
    update_picker()
    host.sync_animation()

func fraction(key:String,t:float) -> float:
    var range_data=spec.interval[key]
    return clampf((t-float(range_data[0]))/(float(range_data[1])-float(range_data[0])),0.,1.)

func pose(lod:int,t:float,aux:Vector3):
    if not enabled:return
    var joints:Dictionary=levels[lod].joints
    joints.Ladder.rotation.x=float(spec.angles.Ladder)*fraction("Ladder",t)
    joints.Carrier.rotation.y=float(spec.angles.Carrier)*fraction("Carrier",t)
    lamps.RearFog.emission_energy_multiplier=aux.z*3.1
    lamps.Reversing.emission_energy_multiplier=aux.y*2.7
    lamps.PlateLamp.emission_energy_multiplier=aux.x*1.6
    # Keep the spare's collision box on the moving support when the rear is open.
    var origin:=Vector3(.826,.658,-3.407)
    colliders[-1].basis=joints.Carrier.basis
    colliders[-1].position=host.OFFSET+origin+joints.Carrier.basis*(Vector3(.098,1.154,-3.493)-origin)
