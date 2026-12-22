"""Quick look at .mbin files without starting Unreal: blender -b -P preview.py -- out.png yaw pitch dist file[@x,y] ..."""
import bpy, sys, struct, numpy as np, math, mathutils, os
a = sys.argv[sys.argv.index('--') + 1:]; out, yaw, pitch, dist, tz = a[0], float(a[1]), float(a[2]), float(a[3]), float(a[4])
bpy.ops.wm.read_factory_settings(use_empty=True)
COL = {'CarPaint': (.55, .04, .03), 'CarGlass': (.01, .012, .015), 'CarTrim': (.012, .012, .014), 'CarChrome': (.8, .8, .8), 'CarRim': (.45, .46, .48), 'CarTire': (.02, .02, .02), 'HeadLight': (.9, .9, .95), 'TailLight': (.6, .01, .01), 'Plate': (.8, .8, .75), 'Skin': (.62, .42, .32), 'Hair': (1, 1, 1), 'Top': (.10, .36, .38), 'Top2': (.9, .9, .88), 'Bottom': (.06, .08, .13), 'Shoe': (1, 1, 1), 'Trim': (1, 1, 1), 'Teeth': (.8, .78, .7), 'Eye': (.7, .7, .68)}
def mat(n):
    m = bpy.data.materials.get(n) or bpy.data.materials.new(n)
    if not m.get('ok'):
        m['ok'] = 1; m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']; c = COL.get(n, (.5, .5, .5)); p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Roughness'].default_value = {'CarPaint': .25, 'CarGlass': .03, 'CarTire': .9, 'CarTrim': .5}.get(n, .4); p.inputs['Metallic'].default_value = {'CarPaint': .3, 'CarChrome': 1, 'CarRim': .9}.get(n, 0)
        if n == 'CarPaint': p.inputs['Coat Weight'].default_value = 1
        v = m.node_tree.nodes.new('ShaderNodeVertexColor'); mx = m.node_tree.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[6].default_value = (*c, 1); m.node_tree.links.new(v.outputs[0], mx.inputs[7]); m.node_tree.links.new(mx.outputs[2], p.inputs['Base Color'])
    return m
def load(f, off=(0, 0, 0)):
    d = open(f, 'rb').read(); p = 4; nv, nt, ns = struct.unpack_from('<iii', d, p); p += 12; S = []
    for _ in range(ns): l, = struct.unpack_from('<i', d, p); p += 4; S.append(d[p:p + l].decode()); p += l
    v = np.frombuffer(d, '<f4', nv * 3, p).reshape(-1, 3) * [.01, -.01, .01]; p += nv * 12; n = np.frombuffer(d, '<f4', nv * 3, p).reshape(-1, 3) * [1, -1, 1]; p += nv * 12 + nv * 8; c = np.frombuffer(d, 'u1', nv * 4, p).reshape(-1, 4) / 255.; p += nv * 4; t = np.frombuffer(d, '<i4', nt * 3, p).reshape(-1, 3); p += nt * 12; m = np.frombuffer(d, '<i4', nt, p)
    me = bpy.data.meshes.new('m'); me.from_pydata((v + off).tolist(), [], t.tolist()); [me.materials.append(mat(s)) for s in S]; me.polygons.foreach_set('material_index', m); me.polygons.foreach_set('use_smooth', [True] * nt); ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', c.astype('f4').ravel()); me.normals_split_custom_set_from_vertices(n.tolist()); o = bpy.data.objects.new('o', me); bpy.context.scene.collection.objects.link(o); return o
for f in a[5:]:
    q = f.split('@'); load(q[0], tuple(float(x) for x in q[1].split(',')) if len(q) > 1 else (0, 0, 0))
sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; g = nt.nodes.new('ShaderNodeTexSky'); g.sky_type = 'HOSEK_WILKIE' if 'HOSEK_WILKIE' in [i.identifier for i in g.bl_rna.properties['sky_type'].enum_items] else g.sky_type; g.sun_direction = (.4, -.6, .5) if hasattr(g, 'sun_direction') else None; nt.links.new(g.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = .6
sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (.8, .2, .6); sc.collection.objects.link(sun)
bpy.ops.mesh.primitive_plane_add(size=60); pl = bpy.context.object; pm = bpy.data.materials.new('floor'); pm.use_nodes = True; pm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.18, .18, .19, 1); pm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .5; pl.data.materials.append(pm)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; y, p = math.radians(yaw), math.radians(pitch); t = mathutils.Vector((float(os.environ.get('TX', 0)), 0, tz)); cam.location = t + mathutils.Vector((math.cos(y) * math.cos(p), math.sin(y) * math.cos(p), math.sin(p))) * dist; cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler(); cam.data.lens = float(os.environ.get('LENS', 50))
ids = [i.identifier for i in sc.render.bl_rna.properties['engine'].enum_items]; sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in ids else 'BLENDER_EEVEE_NEXT'; sc.view_settings.view_transform = 'AgX'; sc.render.resolution_x, sc.render.resolution_y = 1500, 800; sc.render.filepath = os.path.abspath(out); bpy.ops.render.render(write_still=True)
