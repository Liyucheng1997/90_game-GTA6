"""Turns the exported body / head FBX into plain arrays (npz) for the clothing script."""
import bpy, os, numpy as np
R=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))); B=os.path.join(R,"Art","base")
for n in ("SKM_Body","SKM_Face"):
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=os.path.join(B,n+".fbx"))
    o=next(o for o in bpy.data.objects if o.type=='MESH'); arm=next(a for a in bpy.data.objects if a.type=='ARMATURE'); me=o.data; M=np.array(o.matrix_world)
    nv=len(me.vertices); v=np.empty(nv*3); me.vertices.foreach_get('co',v); v=(np.c_[v.reshape(-1,3),np.ones(nv)]@M.T)[:,:3]
    me.calc_loop_triangles(); t=np.array([lt.vertices[:] for lt in me.loop_triangles]); lp=np.array([lt.loops[:] for lt in me.loop_triangles]); m=np.array([lt.material_index for lt in me.loop_triangles])
    uv=np.empty(len(me.loops)*2); me.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2)
    names=[g.name for g in o.vertex_groups]; W=np.zeros((nv,8)); I=np.zeros((nv,8),int)
    for x in me.vertices:
        g=sorted(((g.weight,g.group) for g in x.groups),reverse=True)[:8]
        for k,(w,i) in enumerate(g): W[x.index,k]=w; I[x.index,k]=i
    AM=np.array(arm.matrix_world); bones=[b.name for b in arm.data.bones]; par=[b.parent.name if b.parent else '' for b in arm.data.bones]; head=np.array([(AM@np.array([*b.head_local,1]))[:3] for b in arm.data.bones])
    np.savez(os.path.join(B,n+".npz"),v=v,t=t,m=m,uv=uv[lp],names=np.array(names),W=W,I=I,bones=np.array(bones),par=np.array(par),head=head); print("DUMP",n,nv,len(t),np.bincount(m),v.min(0),v.max(0))
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=os.path.join(B,"SKM_Manny.fbx")); arm=next(a for a in bpy.data.objects if a.type=='ARMATURE'); print("MANNY",[b.name for b in arm.data.bones])
