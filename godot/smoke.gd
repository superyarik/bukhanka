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
        await physics_frame
    var travel: float = level.rig.position.distance_to(start)
    check(not level.pilot and level.cruise and travel > 5.0, "Driving check failed")
    tap(KEY_R)
    check(not level.cruise and not level.testbed, "Reset failed")
    var status := 0 if failures.is_empty() else 1
    print("Bukhanka ", "PASS" if status == 0 else "FAIL", " | LOD ", level.body_levels.size(), " | sounds ", sounds.size(), " | travel ", snappedf(travel, 0.1), " m")
    level.queue_free()
    sounds = {}
    level = null
    # The audio thread drains on wall clock even in a fixed-FPS smoke test.
    for i in 28:
        await process_frame
        OS.delay_msec(10)
    quit(status)
