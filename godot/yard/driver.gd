extends Node3D
# Optional actor for driving mode, independent of the four game models.
var host
var head:Node3D
var torso:Node3D
var sleeves:=ShaderMaterial.new()
var used:=false

func setup(view):
    host=view
    name="Экипаж"
    view.rig.add_child(self)
    position=view.OFFSET
    visible=false
    if DisplayServer.get_name()=="headless":return
    var person:=preload("res://yard/driver.glb").instantiate()
    add_child(person)
    head=person.find_child("Upper",true,false)
    torso=person.find_child("Driver",true,false)
    var arms:=person.find_child("Arms",true,false) as MeshInstance3D
    sleeves.shader=preload("res://yard/driver.gdshader")
    arms.material_override=sleeves

func animate():
    if not head:return
    var speed:float=host.rig.linear_velocity.length()
    if speed>.97:used=true
    if host.latch:used=false
    visible=host.active<2 and (used or host.film_mode or host.testbed or host.cruise)
    if not visible:return
    head.visible=not host.pilot
    torso.visible=not host.pilot
    var steer:float=host.rig.steering
    var t:float=host.sample_clock
    head.rotation=Vector3(.013*sin(9.137*t)-.24*host.rig.rotation.x,steer*.97+.027*sin(t*1.52),.009*cos(t*6.1)-.37*host.rig.rotation.z)
    sleeves.set_shader_parameter("angle",.905*tanh(17.91*steer))
