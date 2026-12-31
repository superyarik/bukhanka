extends RefCounted
## Visual steering and live front axle. Centres in steering.json come from the
## same Blender export as the GLBs. +X driver, +Y up, +Z forwards in Godot.
## VehicleWheel3D keeps ownership of tyre contact / forces / ABS-free braking.

const X := Vector3.RIGHT
const Y := Vector3.FORWARD # aft in the vehicle
const Z := Vector3.UP
var spec:Dictionary
var rest:Dictionary = {}
var levels:Array[Dictionary] = []
var keys:Array[int] = []
var hub:float
var lead:float
var reach:float
var radius:float
var tip:Vector3
var pin:Vector3
var arm:Vector3
var link_squared:float
var angles:Vector3
var wheel_x:float
var hand_angle:=0.
var sector_angle:=0.
var left:=0.
var right:=0.
var lift:=0.
var roll:=0.
var last:=Vector2.ZERO
var shaft:=0.
var rear_shaft:=0.
var last_rear:=Vector2.ZERO
var started:=false
var neutral_tubes:Dictionary={}
var drive_axis:=Y
var frames:Dictionary = {}
var spring_weights:=PackedFloat32Array([0.,0.,0.,0.,0.])

static func point(p:Array) -> Vector3:
    return Vector3(p[0],p[1],p[2])

static func local_point(p:Array) -> Vector3:
    return Vector3(p[0],p[2],-p[1])

func _init():
    spec=JSON.parse_string(FileAccess.get_file_as_string("res://steering.json"))
    for name in spec.pivots[0]:rest[name]=point(spec.pivots[0][name])
    hub=spec.axis
    lead=spec.lead
    reach=spec.out
    radius=spec.radius
    tip=local_point(spec.tip)
    pin=local_point(spec.pitman)
    arm=local_point(spec.arm)
    angles=point(spec.shaftTilts)
    wheel_x=JSON.parse_string(FileAccess.get_file_as_string("res://pivots.json")).Wheel_FL.position[0]
    link_squared=(rest.Kingpin_L+tip-(pin+arm)).length_squared()
    var tilt:float=spec.get("shaftTilt",0.)
    drive_axis=Y*cos(tilt)-Z*sin(tilt)
    for tag in ["_F","_R"]:
        if rest.has("Input"+tag):
            neutral_tubes[tag]=tube(rest["Input"+tag],rest["Output"+tag],X)

func register_level(level:Node3D,lod:int):
    var nodes:={}
    for name in spec.pivots[lod]:
        var part:=level.find_child(name,true,false) as MeshInstance3D
        assert(part!=null and part.position.distance_to(rest[name])<.00004,"Pin "+name)
        nodes[name]=part
        if name=="Leaf_F":
            assert(part.get_blend_shape_count()==5)
            if keys.is_empty():
                for label in ["Lift","Drop","Left","Right","Curve"]:
                    keys.append(part.find_blend_shape_by_name(label))
                    assert(keys[-1]>=0,label)
    levels.append(nodes)

static func tube(a:Vector3,b:Vector3,trunnion:Vector3) -> Basis:
    var axis:=(b-a).normalized()
    var y:=axis.cross(trunnion).normalized()
    return Basis(y.cross(axis),y,axis)

# Lower stud spacing is fixed. Positive input turns the vehicle left.
func swivel(steer:float):
    var t:=absf(steer)
    var dx:=2.*hub+reach*cos(t)+lead*sin(t)
    var dy:=reach*sin(t)-lead*cos(t)
    var length:=sqrt(dx*dx+dy*dy)
    var r:=sqrt(reach*reach+lead*lead)
    var span:=2.*(hub+reach)
    var outer:=atan2(dy,dx)-acos(clampf((length*length+r*r-span*span)/(2.*r*length),-1.,1.))+atan2(lead,-reach)
    left=-outer if steer<0. else t
    right=-t if steer<0. else outer

static func phase(a:float,ratio:float) -> float:
    return a+atan2((ratio-1.)*sin(a)*cos(a),1.+(ratio-1.)*sin(a)*sin(a))

static func swivel_axis(tilt:float) -> Vector3:
    return Z*cos(tilt)+Y*sin(tilt)

static func swing(source:Vector3,target:Vector3) -> Basis:
    return Basis(Quaternion(source.normalized(),target.normalized()))

# Blender Damped Track is defined in the parent's original frame. Rotate
# from that frame, then undo the neutral pose to preserve the trunnion phase.
static func joint(parent:Basis,axis:Vector3,initial:Vector3,live:Vector3) -> Basis:
    return swing(parent*axis,live)*parent*swing(axis,initial).transposed()

func column(upper:Vector3):
    # Intersect the pitman circle with a sphere around the knuckle.
    var d:=upper-pin-arm.x*X
    var a:=sqrt(arm.y*arm.y+arm.z*arm.z)
    var b:=sqrt(d.y*d.y+d.z*d.z)
    var c:=(d.length_squared()+a*a-link_squared)/(2.*a*b)
    sector_angle=atan2(d.y,-d.z)-acos(clampf(c,-1.,1.))-atan2(arm.y,-arm.z)
    var pitman:=Basis(X,sector_angle)
    frames.Pitman=Transform3D(pitman,pin)
    var ball:=pin+pitman*arm
    var drag:=joint(pitman,Y,rest.Kingpin_L+tip-(pin+arm),upper-ball)
    frames.Drag_Link=Transform3D(drag,ball)
    # Two phased universal joints, with the sector ratio applied at the input.
    var spin:float=-spec.sectorRatio*sector_angle
    var ratio:=cos(angles.z-angles.y)
    var middle:=phase(spin,ratio)
    hand_angle=phase(spin,ratio/cos(angles.x-angles.y))
    var input:=Basis(swivel_axis(angles.z),spin)
    var hand:=Basis(swivel_axis(angles.x),hand_angle)
    frames.Steer_Input=Transform3D(input,rest.Steer_Input)
    frames.Steer_Middle=Transform3D(Basis(swivel_axis(angles.y),middle),rest.Steer_Middle)
    frames.Steering=Transform3D(hand,local_point(spec.columnPivots[0]))
    var low:=angles.z-angles.y
    var high:=angles.x-angles.y
    frames.Cross_Lower=Transform3D(input*Basis(X,asin(cos(middle)*sin(low))-low),rest.Cross_Lower)
    frames.Cross_Upper=Transform3D(hand*Basis(X,asin(cos(middle)*sin(high))-high),rest.Cross_Upper)

func suspension(axle:Transform3D,side:String):
    var p:="Piston_F"+side
    var q:="Damper_F"+side
    var bottom:Vector3=axle*(rest[p]-rest.Axle_F)
    var original:Vector3=rest[q]-rest[p]
    var live:Vector3=rest[q]-bottom
    frames[p]=Transform3D(joint(axle.basis,Z,original,live),bottom)
    frames[q]=Transform3D(joint(Basis.IDENTITY,Z,-original,-live),rest[q])
    var bar:="Stabilizer_Link_"+side
    var seat:=local_point(spec.barSaddle)
    if side=="R":seat.x*=-1.
    var arm0:Vector3=rest.Axle_F+seat-rest[bar]
    var arm1:Vector3=axle*seat-rest[bar]
    # Only the direction along the stay follows the small change in reach.
    var axis:=arm0.normalized()
    var ext:=axis*(arm1.length()/arm0.length()-1.)
    var scale_on_axis:=Basis(X+ext*axis.x,Z+ext*axis.y,-Y+ext*axis.z)
    frames[bar]=Transform3D(joint(Basis.IDENTITY,Y,arm0,arm1)*scale_on_axis,rest[bar])

func driveline(tag:String,b:Vector3,angle:float):
    var a:Vector3=rest["Input"+tag]
    var drive:=Basis(drive_axis,angle)
    var current:=tube(a,b,drive.x)
    var base:Basis=neutral_tubes[tag]
    var spin:=current*base.transposed()
    var pinion:=current.y.cross(-Y if tag=="_F" else Y).normalized()
    frames["Input"+tag]=Transform3D(drive,a)
    frames["Output"+tag]=Transform3D(Basis(pinion,(-Y).cross(pinion),-Y),b)
    frames["Sleeve"+tag]=Transform3D(spin,b)
    frames["Prop"+tag]=Transform3D(spin,a)
    # 9.20. Each spider has a pin carried by the flange and an
    # orthogonal one carried by the tube, including on the rear drum.
    var inverse:=Basis(X,base.y,X.cross(base.y)).transposed()
    frames["CrossA"+tag]=Transform3D(Basis(drive.x,current.y,drive.x.cross(current.y))*inverse,a)
    frames["CrossB"+tag]=Transform3D(Basis(pinion,current.y,pinion.cross(current.y))*inverse,b)

func solve(h:float,bank:float,front_shaft:float):
    lift=h
    roll=bank
    var axle:=Transform3D(Basis(Y,bank),Vector3(0.,radius+h,0.))
    frames.Axle_F=axle
    frames.Kingpin_L=axle*Transform3D(Basis(Z,left),X*hub)
    frames.Kingpin_R=axle*Transform3D(Basis(Z,right),-X*hub)
    column(frames.Kingpin_L*tip)
    var height:float=spec.trackHeight-radius
    var r:Vector3=frames.Kingpin_R*Vector3(-reach,height,lead)
    var l:Vector3=frames.Kingpin_L*Vector3(reach,height,lead)
    frames.Steering_Link=Transform3D(joint(axle.basis,Z,X,l-r),r)
    suspension(axle,"L")
    suspension(axle,"R")
    driveline("_F",axle*(rest.Output_F-rest.Axle_F),front_shaft)
    if rest.has("Output_R"):
        # Rear differential and springs share Body in this game model.
        driveline("_R",rest.Output_R,rear_shaft)
    frames.Leaf_F=Transform3D(Basis.IDENTITY,rest.Leaf_F)
    var f:Array=spec.leafKeys
    spring_weights[0]=maxf(h,0.)/f[0]
    spring_weights[1]=maxf(-h,0.)/f[0]
    spring_weights[2]=maxf(sin(bank),0.)/f[1]
    spring_weights[3]=maxf(-sin(bank),0.)/f[1]
    spring_weights[4]=(1.-cos(bank))/f[2]

func pose(lod:int):
    var nodes:=levels[lod]
    for key in nodes:
        if key!="Leaf_F":
            nodes[key].transform=frames[key]
        else:
            for i in keys.size():
                nodes[key].set_blend_shape_value(keys[i],spring_weights[i])

static func spin_of(wheel:Basis) -> float:
    return atan2(wheel.x.cross(Z).dot(wheel.y),wheel.y.y)

func update(lod:int,steer:float,offset:Vector3,tires:Array,meshes:Array) -> float:
    swivel(steer)
    var a:Transform3D=tires[0].transform
    var b:Transform3D=tires[1].transform
    var phase_now:=Vector2(spin_of(a.basis),spin_of(b.basis))
    var rear_now:=Vector2(spin_of(tires[2].transform.basis),spin_of(tires[3].transform.basis))
    var initialized:=minf(a.origin.y,b.origin.y)<-.32
    if started and initialized:
        var movement:=angle_difference(last.x,phase_now.x)+angle_difference(last.y,phase_now.y)
        shaft=wrapf(shaft+movement*.5*spec.finalDrive,-PI,PI)
        var rear:=angle_difference(last_rear.x,rear_now.x)+angle_difference(last_rear.y,rear_now.y)
        rear_shaft=wrapf(rear_shaft+rear*.5*spec.finalDrive,-PI,PI)
    last=phase_now
    last_rear=rear_now
    started=initialized
    # Reconstruct a rigid axle from the two measured suspension heights.
    # Account for the offset between each kingpin and the actual wheel centre.
    var l:=hub+(wheel_x-hub)*cos(left)
    var r:=hub+(wheel_x-hub)*cos(right)
    var s:=(b.origin.y-a.origin.y)/(l+r) if initialized else 0.
    var h:=a.origin.y+s*l-offset.y-radius if initialized else 0.
    solve(h,asin(clampf(s,-1.,1.)),shaft)
    pose(lod)
    for i in 2:
        var bearing:Transform3D=frames.Kingpin_L if i==0 else frames.Kingpin_R
        var position:=offset+bearing*(X*((wheel_x-hub) if i==0 else (hub-wheel_x)))
        var orient:=bearing.basis*Basis(X,phase_now[i])
        meshes[i].transform=tires[i].transform.affine_inverse()*Transform3D(orient,position)
    return hand_angle
