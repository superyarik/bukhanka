extends SceneTree
# Run after import with: godot --headless --path . --fixed-fps 90 --script res://smoke.gd
var level
var failures: Array[String] = []

func _initialize() -> void:
    run.call_deferred()

func check(ok: bool, message: String) -> void:
    if not ok:
        failures.append(message)
        push_error(message)

func tap(key: Key) -> void:
    var e := InputEventKey.new()
    e.physical_keycode = key
    e.pressed = true
    level._unhandled_input(e)

func variants() -> void:
    tap(KEY_5)
    var base := []
    for lod in 4:
        base.append(level.body_levels[lod].find_child("Body",true,false).mesh)
    var car = level.edition
    tap(KEY_6)
    await physics_frame
    check(car.index == 1 and car.levels.size() == 4 and car.paint.r > .9, "Orange version")
    check(car.colliders.size() == 5 and car.colliders.all(func(c):return not c.disabled), "Expedition colliders")
    for lod in 4:
        tap((KEY_1+lod) as Key)
        for i in 3:await process_frame
        var root_lod = level.body_levels[lod]
        var body = root_lod.find_child("Body",true,false)
        var door = root_lod.find_child("Door_RL",true,false)
        var joint = car.levels[lod].joints
        check(level.active==lod and body.mesh!=base[lod] and joint.Carrier.visible, "Kit at LOD "+str(lod))
        check(level.visuals[lod].all(func(n):return n.visible and n.mesh!=null), "Wheel visibility")
        check(level.visuals[lod].all(func(n):return n.global_basis.determinant()>.99), "Outward tyre lettering")
        check(body.get_active_material(0).next_pass==level.optics[lod], "Body light circuits")
        level.opened=.24
        level.sync_animation()
        check(joint.Ladder.rotation.x>.5 and absf(joint.Carrier.rotation.y)<.001 and door.basis.is_equal_approx(Basis.IDENTITY), "Ladder before carrier")
        level.opened=.46
        level.sync_animation()
        check(joint.Ladder.rotation.x>1.79 and joint.Carrier.rotation.y<-.7 and door.basis.is_equal_approx(Basis.IDENTITY), "Carrier before doors")
        level.opened=1.
        level.sync_animation()
        check(joint.Carrier.basis.get_rotation_quaternion().get_angle()>2. and door.basis.get_rotation_quaternion().get_angle()>1.5, "Rear access")
        check(car.colliders[-1].basis.is_equal_approx(joint.Carrier.basis), "Spare collider transform")
        level.opened=0.
        level.sync_animation()
        check(joint.Carrier.basis.is_equal_approx(Basis.IDENTITY) and joint.Ladder.basis.is_equal_approx(Basis.IDENTITY), "Latches closed")
    tap(KEY_7)
    check(car.index==2 and car.paint.g>car.paint.r, "Green version")
    for lod in 2:
        var cut=car.levels[lod].trim
        check(not cut.badge.visible and cut.tyres.size()==5 and cut.tyres[0].mesh==car.trim["Classic"+str(lod)],"Launch tread")
    tap(KEY_L)
    check(car.index==3 and car.paint.g>.5 and car.paint.r<.02,"65th green finish")
    for lod in 4:
        var kit=car.levels[lod]
        check(kit.enamel.get_shader_parameter("raptor") and kit.solid.roughness>.5,"Raptor finish")
        if lod>=2:continue
        check(kit.trim.badge.visible and kit.trim.tyres[4].get_parent()==kit.joints.Carrier,"Badge and spare")
        for tyre in kit.trim.tyres:
            check(tyre.visible and tyre.mesh==car.trim["Bravo"+str(lod)],"Maxxis tread")
    tap(KEY_6)
    check(not car.levels[0].trim.badge.visible and not car.levels[0].enamel.get_shader_parameter("raptor"),"Restore launch paint")
    tap(KEY_7)
    tap(KEY_Z)
    check(car.index==3,"Keyboard cycle to jubilee")
    tap(KEY_Z)
    await physics_frame
    check(car.index==4 and not car.enabled and car.colliders.all(func(c):return c.disabled),"Mint uses passenger collision hull")
    for lod in 4:
        var body=level.body_levels[lod].find_child("Body",true,false)
        var door=level.body_levels[lod].find_child("Door_RL",true,false)
        check(body.mesh==base[lod] and body.get_active_material(0) is ShaderMaterial,"Mint stock body")
        check(body.get_active_material(0).next_pass==level.optics[lod] and door.get_active_material(0).next_pass==level.optics[lod],"Mint lights preserved")
        check(body.get_active_material(0).get_shader_parameter("finish_mask")!=null,"Mint coachwork atlas")
        check(absf(door.get_active_material(0).get_shader_parameter("local_line")-float(car.spec.twoTone.line)+door.position.y)<.00001,"Rest-space belt line")
        check(not car.levels[lod].joints.Carrier.visible and level.visuals[lod].all(func(n):return n.get_active_material(0) is ShaderMaterial and n.visible==(level.active==lod)),"White wheel, no carrier")
        if lod<2:
            var details=car.levels[lod].trim
            check(details.mint.size()==3 and details.mint.all(func(n):return n.visible) and not details.badge.visible,"Mint trim")
            check(details.tyres.all(func(n):return not n.visible),"No AT tyres on Mint")
    tap(KEY_6)
    tap(KEY_F6)
    check(car.index==4 and car.paint.g>car.paint.r,"Mint shortcut")
    level.opened=.46
    level.sync_animation()
    check(not level.body_levels[level.active].find_child("Door_RL",true,false).basis.is_equal_approx(Basis.IDENTITY),"Mint rear opens without a carrier")
    level.opened=0.
    level.sync_animation()
    tap(KEY_0)
    tap(KEY_8)
    level.update_view()
    check(level.indoors and not level.pilot and level.active==0, "Passenger viewpoint")
    var eye:Vector3=level.rig.to_local(level.camera.global_position)-level.OFFSET
    check(eye.z<-.75 and eye.z>-1.2, "Passenger eye position")
    tap(KEY_9)
    level.update_view()
    eye=level.rig.to_local(level.camera.global_position)-level.OFFSET
    check(not level.indoors and eye.z<-5. and level.camera.fov<60., "Rear door viewpoint")
    tap(KEY_9)
    check(level.viewpoint==level.View.ORBIT, "Restore orbit")
    car.picker.pressed.emit()
    await physics_frame
    check(car.index==0 and not car.enabled and car.colliders.all(func(c):return c.disabled), "HUD switch to stock")
    check(not car.levels[0].trim.badge.visible and car.levels[0].trim.tyres.all(func(n):return not n.visible and n.mesh==null),"No trim left on passenger vehicle")
    for lod in 4:
        var body = level.body_levels[lod].find_child("Body",true,false)
        check(body.mesh==base[lod] and body.get_active_material(0) is StandardMaterial3D and body.get_active_material(0).next_pass==level.optics[lod] and not car.levels[lod].joints.Ladder.visible, "Stock restored")
    tap(KEY_Z)
    check(car.index==1, "Keyboard cycle")
    tap(KEY_5)

func run() -> void:
    var project := load("res://test.tscn") as PackedScene
    if not project:
        push_error("Could not load test.tscn. Import project.godot first.")
        quit(1)
        return
    level = project.instantiate()
    root.add_child(level)
    for i in 145:
        await physics_frame
    check(level.body_levels.size() == 4, "Expected four vehicle meshes")
    check(level.tires.size() == 4, "Expected four wheels")
    # Headless mode normally skips playback. Validate every PCM slice either
    # directly or through the live audio rig when --verify-sound is supplied.
    var sounds: Dictionary = level.audio_rig.sounds
    if DisplayServer.get_name() == "headless" and not OS.get_cmdline_user_args().has("--verify-sound"):
        sounds = preload("res://yard/sound_bank.gd").prepare()
    check(sounds.size() == 55, "Incomplete vehicle sound bank")
    for clip in sounds.values():
        check(clip.get_length() > 0.0, "Empty sound in the bank")
    await variants()
    check(level.camera.current, "Camera is inactive")
    check(level.rig.position.y > 0.1, "The vehicle fell through the ground")
    for i in 4:
        tap((KEY_1 + i) as Key)
        for j in 5:
            await process_frame
        check(level.active == i, "Failed to switch to LOD " + str(i))
    tap(KEY_0)
    tap(KEY_B)
    tap(KEY_F)
    tap(KEY_T)
    tap(KEY_V)
    check(level.pilot and level.lamps_on and level.weather == 1 and level.sweeping, "Cabin, lights, rain or wipers failed")
    tap(KEY_C)
    tap(KEY_G)
    var start: Vector3 = level.rig.position
    for i in 360:
        if i==90:tap(KEY_6)
        if i==180:tap(KEY_7)
        if i==270:tap(KEY_5)
        await physics_frame
    var travel: float = level.rig.position.distance_to(start)
    check(not level.pilot and level.cruise and travel > 5.0, "Driving check failed")
    tap(KEY_R)
    check(not level.cruise and not level.testbed, "Reset failed")
    var status := 0 if failures.is_empty() else 1
    print("Bukhanka ", "PASS" if status == 0 else "FAIL", " | LOD ", level.body_levels.size(), " | variants ", level.edition.IDS.size(), " | sounds ", sounds.size(), " | travel ", snappedf(travel, 0.1), " m")
    level.queue_free()
    sounds = {}
    level = null
    # The audio thread drains on wall clock even in a fixed-FPS smoke test.
    for i in 28:
        await process_frame
        OS.delay_msec(10)
    quit(status)
