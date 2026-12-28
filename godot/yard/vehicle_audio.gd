extends Node
## Vehicle audio follows the physics step, including guided driving. The model
## still uses VehicleBody3D's continuous engine force. Gear changes approximate
## a driver for sound and the tachometer, not a second source of wheel torque.
const RATIOS := [0.,4.155,2.48,1.55,1.,.88]
# The driver's automatic lap cruises at 52.7 km/h, fast enough to select fifth.
const SHIFTS := [0.,17.,29.,42.,51.]
const FWD := 2
const REAR := 3
const STREET := 1
const CAB := 0
const BANK := preload("res://yard/sound_bank.gd")
var sounds:Dictionary
var vehicle
var buses:Array[StringName]=[]
var outside_filter:=AudioEffectLowPassFilter.new()
var front_pan:=AudioEffectPanner.new()
var rear_pan:=AudioEffectPanner.new()
var loops:={}
var levels:={}
var players:Array[AudioStreamPlayer]=[]
var active:=false
var running:=false
var ignition:=0.
var rpm:=0.
var gear:=0
var clutch:=0.
var load_mix:=0.
var motor_mix:=0.
var volume:=.72
var muted:=false
var in_focus:=true
var horn_down:=false
var horn_left:=0.
var odometer:=0.
var gap:=0.
var dirty_mix:=0.
var incident:=0
var last_lift:=0.
var lift_time:=0.
var elapsed:=0.
var announcement:=0.
var prior:={}
var coverage:={}
var proof_mode:=false
var last_join:=-1.
var cutoff:=17000.

func add_bus(part:String,target:StringName) -> int:
    var n:=AudioServer.bus_count
    AudioServer.add_bus()
    var tag:=StringName("Bukhanka %d "%get_instance_id()+part)
    AudioServer.set_bus_name(n,tag)
    AudioServer.set_bus_send(n,target)
    buses.append(tag)
    return n

func setup(truck):
    vehicle=truck
    vehicle.add_child(self)
    name="Звуки автомобиля"
    proof_mode=OS.get_cmdline_user_args().has("--verify-sound")
    if not proof_mode and (DisplayServer.get_name()=="headless" or truck.recording or truck.check):return
    sounds=BANK.prepare()
    var sum:=add_bus("Салон",&"Master")
    var limiter:=AudioEffectHardLimiter.new()
    limiter.ceiling_db=-1.85
    AudioServer.add_bus_effect(sum,limiter)
    var street:=add_bus("Улица",buses[CAB])
    outside_filter.cutoff_hz=cutoff
    outside_filter.resonance=.12
    AudioServer.add_bus_effect(street,outside_filter)
    AudioServer.add_bus_effect(add_bus("Перед",buses[STREET]),front_pan)
    AudioServer.add_bus_effect(add_bus("Корма",buses[STREET]),rear_pan)
    for i in range(14):players.append(unit(CAB))
    # Stable phase between the three layers of the engine. Unused sources
    # are asleep until their contribution becomes audible.
    for key in BANK.CUTS:
        if not BANK.CUTS[key][2]:continue
        var route:=STREET
        if key in ["idle","drive","power","horn"]:route=FWD
        if key in ["throat","pull","roar"]:route=REAR
        var sound:=unit(route)
        sound.stream=sounds[key]
        sound.name="Петля • "+key
        sound.volume_db=-80.
        loops[key]=sound
        levels[key]=.0
    active=true
    refresh_volume()

func unit(route:int)->AudioStreamPlayer:
    var player:=AudioStreamPlayer.new()
    add_child(player)
    player.bus=buses[route]
    return player

func _exit_tree():
    active=false
    for p in get_children():
        if p is AudioStreamPlayer:p.stop()
    for i in range(buses.size()-1,-1,-1):
        var n:=AudioServer.get_bus_index(buses[i])
        if n>0:AudioServer.remove_bus(n)
    buses.clear()

func _notification(what):
    if not active:return
    if what==NOTIFICATION_APPLICATION_FOCUS_OUT or what==NOTIFICATION_APPLICATION_PAUSED:
        in_focus=false
        vehicle.park_rev=false
        horn_down=false
        horn_left=0.
        refresh_volume()
    if what==NOTIFICATION_APPLICATION_FOCUS_IN or what==NOTIFICATION_APPLICATION_RESUMED:
        in_focus=true
        refresh_volume()

func refresh_volume():
    if not active:return
    var i:=AudioServer.get_bus_index(buses[CAB])
    if i<1:return
    var silent:=muted or not in_focus or volume<=.001
    AudioServer.set_bus_mute(i,silent)
    AudioServer.set_bus_volume_db(i,linear_to_db(maxf(volume,.00001)))
    if silent:
        for p in players:p.stop()
        for key in loops:
            loops[key].stop()
            levels[key]=.0

func set_volume(next:float):
    volume=clampf(next,0.,1.)
    muted=volume<.001
    announcement=1.85
    refresh_volume()

func toggle_mute():
    if muted and volume<.001:volume=.72
    muted=not muted
    announcement=1.85
    refresh_volume()

func play(key:String,gain:float=1.,pitch:float=1.,route:int=CAB):
    if not active or not in_focus or muted or volume<=.001:return
    if proof_mode:coverage[key]=coverage.get(key,0)+1
    var chosen:=players[0]
    for player in players:
        if not player.playing:
            chosen=player
            break
        if player.volume_db<chosen.volume_db:chosen=player
    if chosen.playing:chosen.stop()
    chosen.bus=buses[route]
    chosen.stream=sounds[key]
    chosen.volume_db=linear_to_db(gain)
    chosen.pitch_scale=clampf(pitch,.15,3.8)
    chosen.play()

func layer(key:String,gain:float,pitch:float,dt:float,tau:float=.073):
    var stream:=loops[key] as AudioStreamPlayer
    var amp:float=lerpf(levels[key],gain,1.-exp(-dt/tau))
    levels[key]=amp
    if amp<.00023 or not in_focus or muted or volume<=.001:
        if stream.playing:stream.stop()
        return
    stream.volume_db=linear_to_db(amp)
    pitch=clampf(pitch,.15,3.8)
    if not stream.playing:
        stream.pitch_scale=pitch
        stream.play()
        if proof_mode:coverage[key]=coverage.get(key,0)+1
    else:
        stream.pitch_scale=lerpf(stream.pitch_scale,pitch,1.-exp(-dt/.041))

func set_engine(state:bool):
    if state==running:return
    running=state
    ignition=0.
    if state:
        play("keys",.45)
        play("starter",.46,.94,FWD)
    else:
        play("off",.447,.99,FWD)
        play("switchOff",.33)
        gear=0

func set_horn(state:bool):
    if state==horn_down:return
    horn_down=state
    if state:
        horn_left=.219
        play("detent",.226,1.14)
        play("honk",.36,.92,FWD)
    else:play("pin",.236,1.07)

func tune(speed:float,forward:float,throttle:int,braking:bool,touching:float,dt:float):
    if throttle or vehicle.cruise or vehicle.testbed:set_engine(true)
    var v:=speed*3.6
    var next:=gear
    if not running or (throttle==0 and v<1.6):next=0
    elif forward<-.54 or (throttle<0 and forward<.54):next=-1
    else:
        next=maxi(next,1)
        while next<5 and v>float(SHIFTS[next]):next+=1
        while next>1 and v<float(SHIFTS[next-1])-4.:next-=1
    if next!=gear:
        var first:=gear==0 or next==0
        clutch=.232 if first else .33
        play("gear2" if next<gear else "gear",.282 if first else .50,1.046-next*.025)
        gear=next
    clutch=maxf(0.,clutch-dt)
    var shift:=sin(PI*clampf(clutch/.33,0.,1.))
    var short_rev:=bool(vehicle.park_rev and v<2.1 and throttle==0 and running)
    var demand:=.0
    if not braking and running and throttle!=0:
        demand=clampf(absf(vehicle.rig.engine_force)/1740.,.17,1.)*(1.-shift*.89)
    if short_rev:demand=.84
    if last_join>.52 and demand<.1 and rpm>1050. and clutch<.01:
        play("burble",.232+.083*clampf((rpm-700.)/2400.,0.,1.),.78+rpm/7600.,REAR)
    last_join=demand
    load_mix=lerpf(load_mix,demand,1.-exp(-dt/.126))
    var target:=.0
    if running:
        var prev_time:=ignition
        ignition+=dt
        if prev_time<.59 and ignition>=.59:play("fire",.323,1.,FWD)
        var ratio:float=3.83 if gear<0 else RATIOS[gear]
        var idle:=791.+6.2*sin(elapsed*6.09)+4.8*sin(elapsed*9.5)
        target=maxf(idle+224.*load_mix,speed*60.*4.625*ratio/(TAU*.369))
        if short_rev:target=idle+3047.*load_mix
    rpm=move_toward(rpm,clampf(target,0.,4210.),dt*(5770. if rpm<target else 4640.))
    motor_mix=lerpf(motor_mix,smoothstep(.32,.89,ignition) if running else 0.,1.-exp(-dt/.072))
    var pilot:bool=vehicle.indoors
    var open:float=vehicle.opened
    var door_damp:=1.-open
    var focus:=1. if vehicle.viewpoint==vehicle.View.REAR else clampf(7.5/maxf(1.,vehicle.distance),.169,1.)
    var ext:=lerpf(1.,.56,door_damp) if pilot else focus
    var side:float=vehicle.camera.global_basis.x.dot(vehicle.rig.global_basis.z)
    front_pan.pan=clampf(side*(.235 if pilot else .432),-.48,.48)
    rear_pan.pan=-front_pan.pan
    cutoff=lerpf(cutoff,lerpf(14900.,3160.,door_damp) if pilot else 17100.,1.-exp(-dt/.123))
    outside_filter.cutoff_hz=cutoff
    var gain:=motor_mix*(.899 if pilot else focus)
    var back:=motor_mix*ext
    var r:=rpm/30.
    var rough:=1.+.0032*sin(elapsed*22.1)+.0047*sin(elapsed*8.52)
    var mid:=smoothstep(898.,1518.,rpm)
    var high:=smoothstep(1840.,2602.,rpm)
    var torq:=smoothstep(1450.,2359.,rpm)
    var fast:=smoothstep(2340.,3134.,rpm)
    layer("idle",gain*.52*sqrt(1.-mid),r*2./68.1*rough,dt)
    layer("drive",gain*(.429+.175*load_mix)*sqrt(mid*(1.-high)),r/69.8,dt)
    layer("power",gain*(.389+.26*load_mix)*sqrt(high),r/86.1,dt)
    layer("throat",back*(.235+.322*load_mix)*sqrt(1.-torq),r*2./73.3*rough,dt)
    layer("pull",back*(.263+.316*load_mix)*sqrt(torq*(1.-fast)),r/83.7,dt)
    layer("roar",back*(.306+.314*load_mix)*sqrt(fast),r/96.7,dt)
    var k:=clampf(v/7.,0.,1.)
    layer("box",k*(.068 if pilot else .048)*ext,clampf(.296+v/55.,.236,1.598),dt)
    layer("reverse",k*(.127 if forward<-.12 else 0.)*ext,.264+v*.029,dt)
    horn_left=maxf(0.,horn_left-dt)
    layer("horn",.18*maxf(.59,ext) if horn_down or horn_left>0. else 0.,.916,dt,.045)
    update_surface(v,ext,touching,dt)

func update_surface(kmh:float,exterior:float,touching:float,dt:float):
    var at:Vector3=vehicle.rig.position
    # Match the masks in ground.gdshader: two gravel connections, the
    # central articulation course and a service track across the infield.
    var on_dirt:=absf(at.x-21.8)<4.72 and absf(at.z)<87.6
    on_dirt=on_dirt or (absf(at.x-16.2)<21.3 and absf(absf(at.z)-85.)<5.42)
    on_dirt=on_dirt or (absf(at.x-40.)<37. and absf(at.z+42.)<5.8)
    var apron:=absf(at.x+17.)<17. and absf(at.z+11.)<62.
    if not apron and vehicle.track.lane_error(at)>6.7:on_dirt=true
    dirty_mix=lerpf(dirty_mix,float(on_dirt),1.-exp(-dt/.162))
    var rain:bool=vehicle.weather==1
    var snow:bool=vehicle.weather==2
    var roll:float=(.54*smoothstep(0.,24.,kmh)+.46*clampf(kmh/69.,.0,1.))*exterior*touching
    var rate:=.696+kmh/99.
    layer("asphalt",roll*lerpf(.405,.095,dirty_mix)*(.33 if snow else 1.),rate,dt)
    layer("gravel",roll*dirty_mix*(.18 if snow else .531),rate,dt)
    layer("snow",roll*(.53 if snow else 0.),rate,dt)
    layer("water",roll*(.285 if rain else 0.),rate,dt)
    layer("air",(.119+.076*vehicle.opened)*exterior*smoothstep(6.,71.,kmh),rate*.89,dt)
    layer("rain",(.23 if vehicle.indoors else .191)*exterior if rain else .0,1.009,dt)
    if rain and kmh>2.9:
        odometer+=kmh*dt/3.6*touching
        if odometer>gap:
            incident+=1
            gap=(4.7 if on_dirt else 23.)+fmod(incident*7.178,6.4)
            odometer=.0
            play("mud" if on_dirt else "splash",.227+.46*roll,rate*(.963+.087*(incident%3)),FWD if incident%2 else REAR)
    else:
        odometer=.0
        gap=3.25

func tick(dt:float,intent:int,braking:bool):
    if not active:return
    elapsed+=dt
    announcement=maxf(.0,announcement-dt)
    var vel:Vector3=vehicle.rig.linear_velocity
    var speed:=Vector2(vel.x,vel.z).length()
    if speed<.099:speed=.0
    var touch:=.0
    for tyre in vehicle.tires:
        if tyre.is_in_contact():touch+=.25
    tune(speed,vel.dot(vehicle.rig.global_basis.z),intent,braking,touch,dt)
    var pulse:=bool(vehicle.channel.z>.1 or vehicle.channel.w>.1)
    var door:float=vehicle.opened
    var half:=bool(vehicle.sweep>=PI)
    var limits:=bool(absf(vehicle.rig.steering)>.398)
    var states:={
        "signal":vehicle.turn_signal,"pulse":pulse,"lamps":vehicle.lamps_on,
        "fog":vehicle.fog_on,"park":vehicle.marker_on,"brake":braking,
        "mirror":vehicle.interior.enabled,"inside":vehicle.indoors,
        "sweep":vehicle.sweeping,"half":half,"door":door,"limit":limits,
        "airborne":touch<.51
    }
    if prior:
        if states.signal!=prior.signal:play("stalk",.489)
        if pulse!=prior.pulse:play("tick" if pulse else "tock",.603,1.004 if pulse else .995)
        for key in ["lamps","fog","park","sweep"]:
            if states[key]!=prior[key]:
                play("switchOn" if states[key] else "switchOff",.533,.91+float(states[key])*.1)
                if key=="lamps":play("light",.296,1.,FWD)
        if states.mirror!=prior.mirror:play("snap",.297,.81)
        if states.inside!=prior.inside:play("seat",.21,.95)
        if states.limit and not prior.limit:play("detent",.355,.762)
        if states.brake!=prior.brake:
            play("pedal" if braking else "return",.618)
            if braking and speed>1.3:play("brake",.297,.932,STREET)
        if states.sweep and (not prior.sweep or states.half!=prior.half):
            play("wipeBack" if half else "wipe",.46,.986 if half else 1.014)
        if prior.sweep and not states.sweep:play("pin",.246,.94)
        if prior.door==0. and door>0.:
            play("handle",.486,1.05,FWD)
            play("barn",.366,.94,REAR)
            play("side",.374)
            play("rod",.237,1.03,REAR)
        if prior.door==1. and door<1.:play("pin",.325,1.05)
        if prior.door<1. and door==1.:
            play("hold",.279,1.,FWD)
            play("barnOpen",.333,.91,REAR)
            play("sideOpen",.223)
        if prior.door>0. and door==0.:
            play("slam",.422,1.03,FWD)
            play("barnClose",.38,.976,REAR)
            play("sideClose",.382)
            play("lock",.289,.96,REAR)
        if elapsed-lift_time>.31 and speed>2.:
            if prior.airborne and not states.airborne:
                play("coil",.26,.9,STREET)
                lift_time=elapsed
            elif absf(vel.y)>1.12 and absf(last_lift)<1.12:
                play("strain" if vel.y>0. else "rebound",clampf(.119*absf(vel.y),.16,.335),.97,STREET)
                lift_time=elapsed
    last_lift=vel.y
    layer("hinge",.324 if door>0. and door<1. else 0.,.897+door*.176,dt,.033)
    prior=states

func hud()->String:
    if not active:return ""
    if announcement>0.:return "   /   ЗВУК %d %%"%roundi(100.*volume) if not muted else "   /   БЕЗ ЗВУКА"
    if muted:return "   /   БЕЗ ЗВУКА"
    if not running:return ""
    var badge:="R" if gear<0 else ("N" if gear==0 else str(gear))
    return "   /   %s   %d об/мин"%[badge,10*roundi(rpm*.1)]
