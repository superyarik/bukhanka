extends Node3D
# Vehicle assets are local in metres, nose at +Z. One shared physics rig drives all four meshes.
const OFFSET = Vector3(0, -0.75, 1.15)
const OPEN = {"Door_FL": -73., "Door_FR": 73., "Door_Side": 89., "Door_RL": -93., "Door_RR": 93.}
const BANDS = [10., 23., 48.]
var rig := VehicleBody3D.new()
var linkage := preload("res://steering.gd").new()
var tires: Array[VehicleWheel3D] = []
var body_levels: Array[Node3D] = []
var visuals := []
var camera := Camera3D.new()
var info := Label.new()
var beams: Array[SpotLight3D] = []
var yaw := -0.84
var pitch := 0.227
var distance := 6.76
var active := -1
var forced := -1
var edition := preload("res://expedition.gd").new()
var latch := false
var opened := 0.
var sweeping := false
var sweep := 0.
var check := OS.get_cmdline_user_args().has("--verify")
var recording := OS.get_cmdline_user_args().has("--film")
var step_id := 0
var max_speed := 0.
var steer_heading := 0.
var reached := {}
var all_in_contact := true
var pivots: Dictionary
var optics: Array[ShaderMaterial] = []
var channel := Vector4.ZERO
var auxiliary := Vector3.ZERO
var marker_on := false
var fog_on := false
var calibration := false
var calibration_channels := Vector4.ZERO
var calibration_aux := Vector3.ZERO
var tail_spill: Array[SpotLight3D] = []
var reversing := SpotLight3D.new()
var circuit_checks := 0
var movement_ok := true
var sun_source: DirectionalLight3D
var environment: Environment
var track:=preload("res://yard/range.gd").new()
var weather:=0
var cruise:=false
var testbed:=false
var ui_expanded:=false
var film_mode:=false
var film_accel:=0
var film_heading:=.0
var film_brakes:=false
var night := false
var crew := preload("res://yard/driver.gd").new()
var jets := preload("res://yard/kickup.gd").new()
var audio_rig := preload("res://yard/vehicle_audio.gd").new()
var park_rev := false
var interior := preload("res://cockpit.gd").new()
enum View { ORBIT, DRIVER, SALON, REAR }
var viewpoint := View.ORBIT
var pilot:bool:
    get:return viewpoint==View.DRIVER
    set(enabled):set_view(View.DRIVER if enabled else View.ORBIT)
var indoors:bool:
    get:return viewpoint==View.DRIVER or viewpoint==View.SALON
var pilot_yaw:=0.
var pilot_pitch:=0.
var pilot_fov:=67.
var turn_signal := 0
var lamps_on := false
var heads_up := true
var panel := PanelContainer.new()
var readout := Label.new()
var cabin_fill := OmniLight3D.new()
var wheel_check := 0
var test_axes := {}
var extrema := {}
var peak_roll := 0.
var sample_clock := 0.

func get_axis(key: String) -> Vector3:
    var a = pivots[key].axis
    return Vector3(a[0], a[1], a[2]).normalized()

func circuit_material(level: Node3D, idx: int) -> ShaderMaterial:
    var body := level.find_child("Body",true,false) as MeshInstance3D
    if not body and level.name == "Body": body = level as MeshInstance3D
    assert(body, "The GLB root must expose Body")
    var stage := ShaderMaterial.new()
    stage.shader = load("res://optics.gdshader")
    stage.set_shader_parameter("circuits",load("res://vehicle/LOD%d-Lights.png"%idx))
    var found := false
    for target in [body,level.find_child("Door_RL", true, false)]:
        var part := target as MeshInstance3D
        assert(part)
        found = false
        for i in part.mesh.get_surface_count():
            var m = part.get_active_material(i)
            if m is StandardMaterial3D and m.transparency == BaseMaterial3D.TRANSPARENCY_DISABLED:
                var copy := m.duplicate() as StandardMaterial3D
                copy.next_pass = stage
                part.set_surface_override_material(i,copy)
                found = true
        assert(found)
    return stage

func set_time(dark: bool):
    night = dark
    track.cycle(night,weather)
    cabin_fill.light_energy = .097 if dark else .224

func switch_lights(on: bool):
    lamps_on=on
    for beam in beams:beam.visible=on

func create_ui():
    var layer := CanvasLayer.new()
    add_child(layer)
    layer.add_child(panel)
    var bg := StyleBoxFlat.new()
    bg.bg_color = Color("101c20db")
    bg.set_corner_radius_all(10)
    bg.content_margin_left=22
    bg.content_margin_top=14
    bg.content_margin_right=22
    bg.content_margin_bottom=16
    panel.add_theme_stylebox_override("panel",bg)
    panel.position=Vector2(24,22)
    var stack := VBoxContainer.new()
    panel.add_child(stack)
    stack.add_child(readout)
    stack.add_child(info)
    readout.add_theme_color_override("font_color",Color("f7c373"))
    readout.add_theme_font_size_override("font_size",21)
    info.add_theme_font_size_override("font_size",15)
    info.add_theme_color_override("font_color",Color("edf1e9"))
    info.text="WASD   движение    Пробел   тормоз    R   сброс    G   круг    Y   грунт\nЛКМ   обзор    Колесо   зум    B   кабина    C   за машиной    M   зеркала\nO   двери    V   щётки    F   фары    N   ночь    T   погода    P   габариты\nQ, E   поворот    X   аварийка    J   ПТФ    1–4   LOD    0   авто\nI   зажигание    Shift   газ на месте    K   сигнал\nU   звук    − / +   громкость    Tab   подсказки    H   меню"
    info.text+="\nZ   смена    5   пассажирская    6   оранжевая    7   защитная    L   65 лет"
    info.text+="\n8   салон    9   задние двери    ПКМ   вернуть ракурс"
    info.visible=false
    edition.setup(self,stack)
func reset_car(loc:Vector3):
    crew.used=false
    rig.linear_velocity=Vector3.ZERO
    rig.angular_velocity=Vector3.ZERO
    rig.steering=0.
    rig.transform=Transform3D(Basis.IDENTITY,loc)
    latch=false
    cruise=false
    testbed=false

func shape(parent: Node3D, size: Vector3, pos: Vector3):
    var col := CollisionShape3D.new()
    var box := BoxShape3D.new()
    box.size = size
    col.shape = box
    parent.add_child(col)
    col.position = pos
func test_track():
    track.setup(self)
    sun_source=track.sun
    environment=track.env

func _ready():
    get_viewport().msaa_3d = Viewport.MSAA_4X
    test_track()
    pivots = JSON.parse_string(FileAccess.get_file_as_string("res://pivots.json"))
    for key in pivots: test_axes[key]=get_axis(key)
    rig.name = "UAZ"
    rig.mass = 2040
    rig.center_of_mass_mode = RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
    rig.center_of_mass = Vector3(0,-.184,0)
    rig.can_sleep = false
    add_child(rig)
    rig.position = Vector3(0,.82,0)
    var defs = JSON.parse_string(FileAccess.get_file_as_string("res://colliders.json"))
    for entry in defs:
        var p = entry[1]
        var d = entry[2]
        shape(rig,Vector3(d[0],d[2],d[1]),OFFSET+Vector3(p[0],p[2],-p[1]))
    for id in ["FL","FR","RL","RR"]:
        var w := VehicleWheel3D.new()
        w.name = "Axle_"+id
        w.wheel_radius = .369
        w.wheel_rest_length = .18
        w.suspension_travel = .125
        w.suspension_stiffness = 43.
        w.suspension_max_force = 12200.
        w.damping_compression = 4.65
        w.damping_relaxation = 5.28
        w.wheel_roll_influence = .25
        w.wheel_friction_slip = 3.2
        w.use_as_steering = id.begins_with("F")
        w.use_as_traction = true
        w.position = Vector3(.7325 if id.ends_with("L") else -.7325,-.296,1.15 if w.use_as_steering else -1.15)
        rig.add_child(w)
        tires.append(w)
    rig.add_child(cabin_fill)
    cabin_fill.position=OFFSET+Vector3(.09,1.71,-.06)
    cabin_fill.omni_range=1.54
    cabin_fill.light_color=Color("f6eadb")
    set_time(false)
    for n in range(4):
        var level = load("res://vehicle/UAZ-v10-LOD%d.glb"%n).instantiate()
        rig.add_child(level)
        level.position = OFFSET
        body_levels.append(level)
        linkage.register_level(level,n)
        optics.append(circuit_material(level,n))
        for key in pivots:
            if key=="Body":continue
            var loaded := level.find_child(key,true,false) as Node3D
            assert(loaded, "Missing node "+key)
            var pt = pivots[key].position
            var reference := Vector3(pt[0],pt[1],pt[2])
            assert(level.to_local(loaded.global_position).distance_to(reference) < .00004, "Pivot "+key)
        var meshes := []
        for w in tires:
            var wheel: Node3D = level.find_child("Wheel_"+str(w.name).right(2),true,false)
            wheel.reparent(w,false)
            wheel.position = Vector3.ZERO
            meshes.append(wheel)
        visuals.append(meshes)
    for s in [-1,1]:
        var light := SpotLight3D.new()
        rig.add_child(light)
        light.position = OFFSET + Vector3(s*.596,1.045,.9625)
        light.rotation_degrees = Vector3(-10.,180.+s*2.,0.)
        light.spot_range = 21.
        light.spot_angle = 33.
        light.light_energy = 14.
        light.light_color = Color("ffe6bb")
        light.visible = false
        beams.append(light)
    for side in [-1,1]:
        var tail := SpotLight3D.new()
        rig.add_child(tail)
        tail.position = OFFSET + Vector3(.839*side,.977,-3.42)
        tail.spot_range = 2.7
        tail.spot_angle = 38.
        tail.rotation_degrees = Vector3(-48.,0.,0.)
        tail.light_color = Color("ff1e0a")
        tail.light_energy = 0.
        tail_spill.append(tail)
    rig.add_child(reversing)
    reversing.spot_range = 4.1
    reversing.spot_angle = 47.
    reversing.light_color = Color("ffeccc")
    reversing.light_energy = 1.8
    reversing.visible = false
    add_child(camera)
    camera.current = true
    camera.fov = 39.
    camera.far = 600.
    camera.near = .026
    interior.setup(self)
    crew.setup(self)
    jets.setup(self)
    audio_rig.setup(self)
    create_ui()
    show_level(0)
    update_view()
func show_level(n: int):
    if n==active: return
    active=n
    reached[n]=true
    for j in range(4):
        body_levels[j].visible = j==active
        for wheel in visuals[j]:wheel.visible=j==active
    sync_animation()
func set_view(mode:View):
    viewpoint=mode
    pilot_pitch=0.
    pilot_yaw=0.
    pilot_fov=76. if mode==View.SALON else 50. if mode==View.REAR else 67.

func _unhandled_input(e):
    if e is InputEventMouseMotion and Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT):
        if viewpoint!=View.ORBIT:
            pilot_yaw=clampf(pilot_yaw-e.relative.x*.0039,-2.36,2.36)
            pilot_pitch=clampf(pilot_pitch-e.relative.y*.0038,-.81,.68)
        else:
            yaw-=e.relative.x*.008
            pitch=clamp(pitch+e.relative.y*.005,.035,1.38)
    if e is InputEventMouseButton and e.pressed:
        if viewpoint!=View.ORBIT:
            if e.button_index==MOUSE_BUTTON_WHEEL_UP:pilot_fov=maxf(31.,pilot_fov-4.)
            if e.button_index==MOUSE_BUTTON_WHEEL_DOWN:pilot_fov=minf(90.,pilot_fov+4.)
            if e.button_index==MOUSE_BUTTON_RIGHT:set_view(viewpoint)
            return
        if e.button_index==MOUSE_BUTTON_WHEEL_UP:distance=max(2.6,distance*.84)
        if e.button_index==MOUSE_BUTTON_WHEEL_DOWN:distance=min(98.,distance*1.18)
    if e is InputEventKey and not e.echo:
        if e.physical_keycode==KEY_K:audio_rig.set_horn(e.pressed)
        if e.physical_keycode==KEY_SHIFT:park_rev=e.pressed
    if e is InputEventKey and e.pressed and not e.echo:
        match e.physical_keycode:
            KEY_I:
                if rig.linear_velocity.length()<.58:audio_rig.set_engine(not audio_rig.running)
            KEY_U:audio_rig.toggle_mute()
            KEY_PLUS,KEY_EQUAL,KEY_KP_ADD:audio_rig.set_volume(audio_rig.volume+.1)
            KEY_MINUS,KEY_KP_SUBTRACT:audio_rig.set_volume(audio_rig.volume-.1)
            KEY_0:forced=-1
            KEY_1,KEY_2,KEY_3,KEY_4:forced=e.physical_keycode-KEY_1
            KEY_Z:edition.next()
            KEY_5,KEY_6,KEY_7:edition.select(e.physical_keycode-KEY_5)
            KEY_L:edition.select(3)
            KEY_F6:edition.select(4)
            KEY_O:latch=not latch
            KEY_F:switch_lights(not lamps_on)
            KEY_P:marker_on=not marker_on
            KEY_J:fog_on=not fog_on
            KEY_N:set_time(not night)
            KEY_T:weather=(weather+1)%3;set_time(night)
            KEY_B:pilot=not pilot
            KEY_8:set_view(View.ORBIT if viewpoint==View.SALON else View.SALON)
            KEY_9:set_view(View.ORBIT if viewpoint==View.REAR else View.REAR)
            KEY_M:interior.enabled=not interior.enabled
            KEY_Q:turn_signal=0 if turn_signal==1 else 1
            KEY_E:turn_signal=0 if turn_signal==2 else 2
            KEY_X:turn_signal=0 if turn_signal==3 else 3
            KEY_H:heads_up=not heads_up
            KEY_V:sweeping=not sweeping
            KEY_C:pilot=false;yaw=PI;pitch=.21;distance=7.6
            KEY_TAB:ui_expanded=not ui_expanded
            KEY_G:
                if cruise:cruise=false
                else:
                    if track.lane_error(rig.position)>2.47 or absf(rig.position.x)>.59 or absf(rig.position.z)>11.8 or absf(rig.rotation.y)>.71:
                        reset_car(Vector3(.0,.82,.0))
                    testbed=false
                    cruise=true
                    latch=false
            KEY_Y:
                reset_car(Vector3(21.8,.82,-81.))
                testbed=true
            KEY_R:reset_car(Vector3(.0,.82,.0))
func update_view():
    if recording:
        var u:=clampf((step_id-171.)/542.,0.,1.)
        heads_up=false
        distance=6.9+1.5*sin(PI*u)
        yaw=-.72-3.13*smoothstep(0.,1.,u)
        pitch=.18+.19*sin(PI*u)
    if viewpoint!=View.ORBIT:
        camera.fov=pilot_fov
        var driving:=bool((crew.used or film_mode or cruise or testbed) and not rig.freeze)
        var eye:=Vector3(.473,1.695,.056) if driving else Vector3(.412,1.644,-.235)
        var aim:=Vector3(-.268,-.931,3.755)
        if viewpoint==View.SALON:
            eye=Vector3(-.082,1.765,-.928)
            aim=Vector3(.03,1.116,-1.972)-eye
        elif viewpoint==View.REAR:
            # Leave room for the tip of the raised ladder and the spare's arc.
            var clear:=smoothstep(.0,.365,opened) if edition.enabled else 0.
            eye=Vector3(.235,1.852,-6.66).lerp(Vector3(1.28,2.117,-7.53),clear)
            aim=Vector3(.152,1.352+.212*clear,-3.18)-eye
        camera.global_position=rig.to_global(OFFSET+eye)
        var direction:=Basis(Vector3.UP,pilot_yaw)*Basis(Vector3.RIGHT,pilot_pitch if viewpoint==View.SALON else -pilot_pitch)*aim
        camera.look_at(camera.global_position+rig.global_basis*direction,rig.global_basis.y)
        show_level(forced if forced>=0 else 0)
        return
    camera.fov=39.
    var target := rig.global_position+Vector3.UP*.23
    var angle := yaw+rig.rotation.y
    camera.global_position = target+Vector3(sin(angle)*cos(pitch),sin(pitch),cos(angle)*cos(pitch))*distance
    camera.look_at(target)
    var lod := active
    while lod<3 and distance>BANDS[lod]*1.05:lod+=1
    while lod>0 and distance<BANDS[lod-1]*.95:lod-=1
    show_level(forced if forced>=0 else lod)
func _process(_delta):
    update_view()
    interior.refresh()
    crew.animate()
    jets.animate()
    track.sync_frame()
    panel.visible=heads_up
    info.visible=ui_expanded
    var lamps := "   /   СВЕТ" if lamps_on else ""
    if marker_on:lamps+="   /   ГАБ"
    if fog_on:lamps+="   /   ПТФ"
    if cruise:lamps+="   /   КРУГ"
    if testbed:lamps+="   /   ГРУНТ"
    if not film_mode:lamps+=audio_rig.hud()
    if not ui_expanded:lamps+="    Tab  ·  помощь"
    var hazard := ["","   ‹","   ›","   ‹  ›"][turn_signal] as String
    readout.text=("УАЗ   390995" if edition.enabled else "УАЗ   220695")+"     /     %02d км/ч     /     LOD %d   %s%s%s"%[roundi(rig.linear_velocity.length()*3.6),active,"АВТО" if forced<0 else "",lamps,hazard]
func _physics_process(dt):
    step_id+=1
    var speed:=rig.linear_velocity.length()
    interior.trip+=speed*dt*.001
    var intent:=int(Input.is_physical_key_pressed(KEY_W))-int(Input.is_physical_key_pressed(KEY_S))
    var turn:=int(Input.is_physical_key_pressed(KEY_A))-int(Input.is_physical_key_pressed(KEY_D))
    var stop:=Input.is_key_pressed(KEY_SPACE)
    var drive_mix:=1.
    var setpoint:=.0
    var guided:=false
    if (cruise or testbed) and not film_mode and not check and (intent!=0 or turn!=0 or stop):
        cruise=false
        testbed=false
    if cruise or testbed:
        var directive:=track.pursue(rig.global_transform,speed)
        if testbed:
            var local:=rig.to_local(Vector3(21.8,rig.position.y,rig.position.z+4.4))
            directive=Vector2(clampf(.185*local.x,-.302,.302),5.24)
            if rig.position.z>77.:directive.y=0.
        intent=int(directive.y>speed+.032)
        stop=speed>directive.y+.68 or directive.y<=.01
        drive_mix=clampf((directive.y-speed)*.76,.18,1.)
        setpoint=directive.x
        guided=true
    elif film_mode:
        intent=film_accel
        setpoint=film_heading
        guided=true
        stop=film_brakes
    if check:
        if not recording:
            latch = step_id>21 and step_id<(200 if edition.enabled else 126)
            sweeping = step_id>27 and step_id<568
            switch_lights(step_id>18 and step_id<572)
            turn_signal = 3 if step_id<72 else (1 if step_id<460 else 0)
            fog_on = step_id>=66 and step_id<123
            marker_on = step_id>=100 and step_id<541
            if step_id==(191 if edition.enabled else 103):movement_ok = movement_ok and opened>.97 and channel.x>.9
            if step_id==140: set_time(true)
            if step_id==398: set_time(false)
        intent=int(step_id>210 and step_id<550)
        turn=int(step_id>360 and step_id<420)
        stop=step_id>=550
        distance=[6.,16.,35.,61.,6.][mini(step_id/150,4)]
        update_view()
        if step_id >= 150 and step_id%150==0:
            all_in_contact = all_in_contact and tires.all(func(w):return w.is_in_contact())
            print(step_id," position ",rig.position," speed ",speed," contacts ",tires.map(func(w):return w.is_in_contact()))
        max_speed=max(max_speed,speed)
        steer_heading=max(steer_heading,absf(rig.rotation.y))
        if step_id==800:
            print("LOD ",reached.keys()," peak ",max_speed," rotated ",steer_heading," end ",speed)
            var ok:=max_speed>3.0 and rig.global_position.z>4.0 and steer_heading>.04 and speed<1. and (recording or reached.size()==4) and rig.global_basis.y.y>.9 and all_in_contact
            if not recording:
                ok = ok and movement_ok and wheel_check==8 and optics.size()==4 and circuit_checks==3 and opened<.001 and sweep<.001
                print("Verified axes ",test_axes.size()," moving nodes ",wheel_check," optics ",optics.size()," success ",ok)
                var path:=OS.get_environment("UAZ_VERIFY")
                if path!="":
                    var file:=FileAccess.open(path,FileAccess.WRITE)
                    file.store_string(JSON.stringify({"ok":ok,"variant":edition.IDS[edition.index],"levels":reached.keys(),"peak_mps":max_speed,"yaw_rad":steer_heading,"end_mps":speed,"z_m":rig.global_position.z,"contact":all_in_contact,"step":step_id,"pivot_count":test_axes.size(),"active_controls":extrema,"optics":optics.size(),"lamp_probes":circuit_checks,"max_roll":peak_roll,"engine":Engine.get_version_info().string},"  "))
                    file.close()
            get_tree().quit(0 if ok else 1)
    rig.brake=41. if stop else (1.1 if intent==0 else 0.)
    rig.engine_force=0. if stop else intent*drive_mix*1740.*clampf(1.-speed/34.,0.,1.)
    rig.steering=move_toward(rig.steering,setpoint if guided else turn*clampf(.442-speed*.014,.162,.442),1.25*dt)
    opened=move_toward(opened,float(latch),(.57 if edition.enabled else 1.65)*dt)
    sweep=wrapf(sweep+dt*4.,0.,TAU) if sweeping else move_toward(sweep,0,8.*dt)
    sample_clock += dt
    var pulse:=float(fmod(sample_clock,.786)<.393)
    channel = Vector4(float(lamps_on), float(stop),pulse*float(turn_signal&1),pulse*float((turn_signal>>1)&1))
    auxiliary=Vector3(float(marker_on or lamps_on),float(intent<0),float(fog_on))
    if calibration:
        channel=calibration_channels
        auxiliary=calibration_aux
    if check and not recording:
        if step_id==105:
            circuit_checks += int(channel.x>.99 and auxiliary.x>.99 and auxiliary.z>.99)
        if step_id==555:
            circuit_checks += int(channel.y>.99 and auxiliary.z==0.)
        if step_id==601:
            circuit_checks += int(channel.x==0. and channel.y>.99 and auxiliary.x==0.)
    if not check and not film_mode:audio_rig.tick(dt,intent,stop)
    peak_roll=maxf(peak_roll,absf(rig.rotation.z))
    sync_animation()
func drive_axis(view: Node3D, key: String, angle: float):
    var obj:=view.find_child(key,true,false) as Node3D
    obj.basis=Basis(test_axes[key],angle)
    if check and absf(angle)>.01:
        movement_ok=movement_ok and absf(obj.basis.determinant()-1.)<.001
        if key not in extrema:wheel_check+=1
        extrema[key]=maxf(extrema.get(key,0.),absf(angle))
func sync_animation():
    if active<0:return
    # VehicleWheel3D can supply a reflected local Z axis. Restore handedness
    # on the graphics only, preserving the wheel's physics, spin and steering.
    for wheel in visuals[active]:
        if wheel.global_basis.determinant()<0.:
            wheel.basis.z=-wheel.basis.z
    var view:=body_levels[active]
    var ease_open:=smoothstep(0.,1.,opened)
    edition.pose(active,ease_open,auxiliary)
    for key in OPEN:
        var t:=ease_open
        if edition.enabled and key in ["Door_RL","Door_RR"]:t=edition.fraction("Doors",ease_open)
        drive_axis(view,key,deg_to_rad(pivots[key].degrees)*t)
    var hand:=linkage.update(active,rig.steering,OFFSET,tires,visuals[active])
    drive_axis(view,"Steering",hand)
    for side in ["L","R"]:
        var key := "Wiper_"+str(side)
        drive_axis(view,key,deg_to_rad(pivots[key].degrees)*.5*(1.-cos(sweep)))
    optics[active].set_shader_parameter("power",channel)
    optics[active].set_shader_parameter("auxiliary",auxiliary)
    for i in tail_spill.size():
        var spill:=tail_spill[i]
        spill.light_energy=.059*auxiliary.x+.474*channel.y+(.434*auxiliary.z if i==1 else 0.)
        spill.visible=spill.light_energy>.0
    reversing.visible = auxiliary.y>.01
    if reversing.visible and edition.enabled:
        reversing.transform=Transform3D(Basis(Vector3.RIGHT,-.49),OFFSET+Vector3(-.743,.457,-3.456))
    elif reversing.visible:
        var door:=view.find_child("Door_RL",true,false) as Node3D
        reversing.global_transform=door.global_transform*Transform3D(Basis(Vector3.RIGHT,-.49),Vector3(-.307,.097,-.128))
