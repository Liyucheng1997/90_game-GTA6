import bpy, os, math, mathutils
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
B=os.path.join(R,"Art","base")
bpy.ops.wm.read_factory_settings(use_empty=True)
def imp(n):
    before=set(bpy.data.objects); bpy.ops.import_scene.fbx(filepath=os.path.join(B,n+".fbx"))
    return [o for o in bpy.data.objects if o not in before]
x=0
for n in ["SKM_Body","SKM_Face","SKM_Manny","SM_SportsCar","SM_Offroad_Body"]:
    os_=imp(n)
    for o in os_:
        print("OBJ",n,o.name,o.type,len(o.data.vertices) if o.type=='MESH' else (len(o.data.bones) if o.type=='ARMATURE' else ''),tuple(round(v,2) for v in o.dimensions),[m.name for m in o.data.materials] if o.type=='MESH' else '', [u.name for u in o.data.uv_layers] if o.type=='MESH' else '')
    for o in os_:
        if o.parent is None: o.location.x+=x
    x+= 1.2 if n.startswith("SKM") else 5
sc=bpy.context.scene
sc.render.engine='BLENDER_WORKBENCH'; sc.display.shading.light='STUDIO'; sc.display.shading.show_cavity=True
cam=bpy.data.objects.new("c",bpy.data.cameras.new("c")); sc.collection.objects.link(cam); sc.camera=cam
def shot(p,t,name,l=50,r=(1400,800)):
    cam.location=p; d=mathutils.Vector(t)-mathutils.Vector(p); cam.rotation_euler=d.to_track_quat('-Z','Y').to_euler(); cam.data.lens=l
    sc.render.resolution_x,sc.render.resolution_y=r; sc.render.filepath=os.path.join(R,"Art","_"+name+".png"); bpy.ops.render.render(write_still=True)
shot((1.2,-5,1.2),(1.2,0,0.95),"people",45)
shot((3.6+1,-9,4),(3.6+3.5,0,0.5),"cars",32)
shot((1.35,-0.9,1.7),(1.2,0,1.62),"face",50)
