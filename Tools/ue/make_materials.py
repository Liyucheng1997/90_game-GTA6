"""Builds every master material and material instance of the game. Safe to run again."""
import unreal, os

MEL = unreal.MaterialEditingLibrary
EAL = unreal.EditorAssetLibrary
AT = unreal.AssetToolsHelpers.get_asset_tools()
MP = unreal.MaterialProperty
DIR = "/Game/Mirage/Materials"
SC = "/Game/StarterContent/Textures/"
E = unreal


def fresh(path, cls, factory):
    if EAL.does_asset_exist(path): return EAL.load_asset(path)
    folder, name = path.rsplit("/", 1)
    return AT.create_asset(name, folder, cls, factory)


# ---------------------------------------------------------------- shared parameter collection
MPC = fresh(DIR + "/MPC_World", unreal.MaterialParameterCollection, unreal.MaterialParameterCollectionFactoryNew())
want = {"Night": 0.0, "Wet": 0.0, "Rain": 0.0, "Wind": 1.0, "Hour": 12.0, "NeonBoost": 1.0}
have = {str(p.get_editor_property("parameter_name")): p for p in MPC.get_editor_property("scalar_parameters")}
arr = []
for k, v in want.items():
    p = have.get(k) or unreal.CollectionScalarParameter()
    p.set_editor_property("parameter_name", k); p.set_editor_property("default_value", v); arr.append(p)
MPC.set_editor_property("scalar_parameters", arr)
EAL.save_loaded_asset(MPC)


class Mat:
    """Small wrapper that keeps material graphs readable from code."""
    def __init__(s, name, **props):
        s.path = DIR + "/" + name
        s.m = fresh(s.path, unreal.Material, unreal.MaterialFactoryNew())
        while MEL.get_num_material_expressions(s.m) > 0: MEL.delete_all_material_expressions(s.m)
        for k, v in props.items(): s.m.set_editor_property(k, v)
        s.x = -1600; s.y = -600
    def n(s, cls, **props):
        e = MEL.create_material_expression(s.m, cls, s.x, s.y); s.y += 170
        if s.y > 1400: s.y = -600; s.x += 320
        for k, v in props.items(): e.set_editor_property(k, v)
        return e
    def c(s, a, b, pin="", out=""):
        if isinstance(a, tuple): a, out = a
        if not MEL.connect_material_expressions(a, out, b, pin): unreal.log_error("MIRAGE bad link %s %s->%s" % (s.path, out, pin))
        return b
    def scalar(s, name, v): return s.n(E.MaterialExpressionScalarParameter, parameter_name=name, default_value=v)
    def color(s, name, v): return s.n(E.MaterialExpressionVectorParameter, parameter_name=name, default_value=unreal.LinearColor(*v))
    def mpc(s, name): return s.n(E.MaterialExpressionCollectionParameter, collection=MPC, parameter_name=name)
    def tex(s, name, path, uv, kind="color"):
        t = EAL.load_asset(path)
        st = {"color": E.MaterialSamplerType.SAMPLERTYPE_COLOR, "normal": E.MaterialSamplerType.SAMPLERTYPE_NORMAL,
              "linear": E.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR, "mask": E.MaterialSamplerType.SAMPLERTYPE_MASKS,
              "gray": E.MaterialSamplerType.SAMPLERTYPE_LINEAR_GRAYSCALE}[kind]
        if kind == "auto" or t is None: unreal.log_error("MIRAGE texture " + path)
        if kind != "normal":
            cs = t.get_editor_property("compression_settings"); srgb = t.get_editor_property("srgb")
            if cs == unreal.TextureCompressionSettings.TC_MASKS: st = E.MaterialSamplerType.SAMPLERTYPE_MASKS
            elif cs in (unreal.TextureCompressionSettings.TC_GRAYSCALE, unreal.TextureCompressionSettings.TC_ALPHA):
                st = E.MaterialSamplerType.SAMPLERTYPE_GRAYSCALE if srgb else E.MaterialSamplerType.SAMPLERTYPE_LINEAR_GRAYSCALE
            else: st = E.MaterialSamplerType.SAMPLERTYPE_COLOR if srgb else E.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR
        e = s.n(E.MaterialExpressionTextureSampleParameter2D, parameter_name=name, texture=t)
        if 'T_Depth' in path: e.set_editor_property('sampler_type', E.MaterialSamplerType.SAMPLERTYPE_LINEAR_GRAYSCALE)
        else: e.set_editor_property('sampler_type', st)
        e.set_editor_property("sampler_source", E.SamplerSourceMode.SSM_WRAP_WORLD_GROUP_SETTINGS)
        if uv is not None: s.c(uv, e, "UVs")
        return e
    def hlsl(s, code, inputs, out="float3", extra=None):
        t = {"float": E.CustomMaterialOutputType.CMOT_FLOAT1, "float2": E.CustomMaterialOutputType.CMOT_FLOAT2,
             "float3": E.CustomMaterialOutputType.CMOT_FLOAT3, "float4": E.CustomMaterialOutputType.CMOT_FLOAT4}
        ins = []
        for k in inputs:
            i = unreal.CustomInput(); i.set_editor_property("input_name", k); ins.append(i)
        outs = []
        for k, ty in (extra or {}).items():
            o = unreal.CustomOutput(); o.set_editor_property("output_name", k); o.set_editor_property("output_type", t[ty]); outs.append(o)
        e = s.n(E.MaterialExpressionCustom, code=code, output_type=t[out], inputs=ins, additional_outputs=outs)
        for k, a in inputs.items(): s.c(a, e, k)
        return e
    def out(s, node, prop, pin=""):
        if isinstance(node, tuple): node, pin = node
        if not MEL.connect_material_property(node, pin, prop): unreal.log_error("MIRAGE bad output %s %s" % (s.path, prop))
    def done(s):
        MEL.recompile_material(s.m); EAL.save_loaded_asset(s.m); return s.m


def inst(name, parent, scalars=None, colors=None, textures=None):
    p = DIR + "/MI_" + name
    i = fresh(p, unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    MEL.clear_all_material_instance_parameters(i)
    MEL.set_material_instance_parent(i, parent)
    for k, v in (scalars or {}).items(): MEL.set_material_instance_scalar_parameter_value(i, k, v)
    for k, v in (colors or {}).items(): MEL.set_material_instance_vector_parameter_value(i, k, unreal.LinearColor(*(list(v) + [1.0])[:4]))
    for k, v in (textures or {}).items():
        t = EAL.load_asset(v)
        if not t: unreal.log_error("MIRAGE texture " + v)
        MEL.set_material_instance_texture_parameter_value(i, k, t)
    MEL.update_material_instance(i); EAL.save_loaded_asset(i)
    return i


NOISE = """
struct N { static float h(float2 p){ p=frac(p*float2(123.34,456.21)); p+=dot(p,p+45.32); return frac(p.x*p.y); }
 static float v(float2 p){ float2 i=floor(p),f=frac(p); f=f*f*(3-2*f); return lerp(lerp(h(i),h(i+float2(1,0)),f.x),lerp(h(i+float2(0,1)),h(i+1),f.x),f.y); }
 static float f(float2 p){ return v(p)*.5+v(p*2.03+7.1)*.25+v(p*4.1+3.3)*.125+v(p*8.2+1.7)*.0625; } };
"""


def common(m):
    wp = m.n(E.MaterialExpressionWorldPosition)
    return wp, m.mpc("Wet"), m.mpc("Night")


def uv_scaled(m, tiling):
    t = m.n(E.MaterialExpressionTextureCoordinate); q = m.n(E.MaterialExpressionMultiply); m.c(t, q, "A"); m.c(tiling, q, "B"); return q


# ---------------------------------------------------------------- generic surface: texture + tint + grime + rain
def surface():
    m = Mat("M_Surface", used_with_nanite=True, used_with_instanced_static_meshes=True)
    wp, wet, night = common(m)
    uv = uv_scaled(m, m.scalar("Tiling", .5))
    alb = m.tex("Albedo", SC + "T_Concrete_Poured_D", uv); nrm = m.tex("Normal", SC + "T_Concrete_Poured_N", uv, "normal")
    vc = m.n(E.MaterialExpressionVertexColor); nw = m.n(E.MaterialExpressionVertexNormalWS)
    pic = m.n(E.MaterialExpressionPerInstanceCustomData3Vector, const_default_value=unreal.LinearColor(1, 1, 1, 1))
    pic.set_editor_property("data_index", 1)
    h = m.hlsl(NOISE + """
float lum=dot(T,float3(.3,.59,.11)); float3 t=lerp(lum.xxx/max(Mean,.01),T/max(Mean,.01),Sat); t=lerp(1,t,TexAmt);
float2 wuv=abs(NW.z)>.7?W.xy:float2(W.x+W.y,W.z); wuv*=.01;
float n=N::f(wuv*.35)*1.07, st=N::f(float2(wuv.x*2.5,wuv.y*.18));
float3 c=Tint*lerp(1,VC,VCAmt)*lerp(1,IC,InstAmt)*t; c*=lerp(1,lerp(.72,1.1,n),Grime); c*=lerp(1,lerp(.62,1.0,smoothstep(.28,.6,st)),Grime*.6*(1-abs(NW.z)));
float up=saturate(NW.z); float w=Wet*lerp(.45,1,up); float pud=smoothstep(.50,.62,n)*up*Wet;
Ro=lerp(R0,R1,saturate(lum*1.2+ (n-.5)*.4)); Ro=lerp(Ro,Ro*.42,w); Ro=lerp(Ro,.06,pud); Fl=1-pud*.85;
return saturate(c*lerp(1,.58,w*(1-Me)));""",
               {"T": (alb, "RGB"), "Mean": m.scalar("Mean", .4), "Sat": m.scalar("Sat", 0.3), "TexAmt": m.scalar("TexAmt", .8), "W": wp, "NW": nw, "Tint": m.color("Tint", (.6, .6, .6, 1)),
                "VC": vc, "VCAmt": m.scalar("VCAmt", 1), "IC": pic, "InstAmt": m.scalar("InstAmt", 0), "Grime": m.scalar("Grime", .5), "Wet": wet,
                "R0": m.scalar("RoughA", .55), "R1": m.scalar("RoughB", .9), "Me": m.scalar("Metallic", 0)}, "float3", {"Ro": "float", "Fl": "float"})
    fl = m.hlsl("return normalize(float3(Nm.xy*Amt*Fl,Nm.z));", {"Nm": (nrm, "RGB"), "Amt": m.scalar("NormalAmt", 1), "Fl": (h, "Fl")})
    m.out(h, MP.MP_BASE_COLOR); m.out((h, "Ro"), MP.MP_ROUGHNESS); m.out(fl, MP.MP_NORMAL)
    me = m.scalar("MetallicOut", 0); m.out(me, MP.MP_METALLIC); m.out(m.scalar("Spec", .5), MP.MP_SPECULAR)
    em = m.hlsl("return Tint*VC*E*lerp(Day,1,Night);", {"Tint": m.color("EmissiveTint", (1, 1, 1, 1)), "VC": vc, "E": m.scalar("Emissive", 0), "Day": m.scalar("DayEmissive", 0), "Night": night})
    m.out(em, MP.MP_EMISSIVE_COLOR)
    return m.done()


def ground():
    m = Mat("M_Ground", used_with_nanite=True, used_with_instanced_static_meshes=True)
    wp, wet, night = common(m); vc = m.n(E.MaterialExpressionVertexColor); nw = m.n(E.MaterialExpressionVertexNormalWS)
    def u(s): return m.hlsl("return W.xy*.01*S;", {"W": wp, "S": m.n(E.MaterialExpressionConstant, r=s)}, "float2")
    ug, us, up = u(.33), u(.22), u(.16)
    uz = m.hlsl("float3 a=abs(NW); return (a.x>a.y?W.yz:W.xz)*.01*.12;", {"W": wp, "NW": nw}, "float2")
    g, gn = m.tex("Grass", SC + "T_Ground_Grass_D", ug), m.tex("GrassN", SC + "T_Ground_Grass_N", ug, "normal")
    r, rn = m.tex("Rock", SC + "T_Rock_Slate_D", uz), m.tex("RockN", SC + "T_Rock_Slate_N", uz, "normal")
    s_, sn = m.tex("Sand", SC + "T_Ground_Gravel_D", us), m.tex("SandN", SC + "T_Ground_Gravel_N", us, "normal")
    p, pn = m.tex("Pave", SC + "T_Concrete_Panels_D", up), m.tex("PaveN", SC + "T_Concrete_Panels_N", up, "normal")
    h = m.hlsl(NOISE + """
float n=N::f(W.xy*.0006), n2=N::f(W.xy*.006+9), n3=N::v(W.xy*.05);
float4 w=float4(VC.r,VC.g,VC.b,A); w.r*=.75+n2; w.g*=.6+n3*.9; w=pow(saturate(w),3); w/=max(dot(w,1),1e-4); Wt=w;
float gl=dot(G,.333), sl=dot(S,.333), rl=dot(R,.333), pl=dot(Pv,.333);
float3 gc=lerp(float3(.022,.050,.012),float3(.075,.095,.028),saturate(n*1.5-.1+n3*.25))*(.35+gl*3.0);
float3 rc=lerp(float3(.075,.068,.055),float3(.19,.165,.13),n2)*(.35+rl*1.6);
float3 sc=lerp(float3(.52,.40,.27),float3(.66,.55,.39),n2+n3*.2)*(.80+sl*.35);
float damp=1-smoothstep(40,190,W.z); sc*=lerp(1,.45,damp);
float3 pc=lerp(float3(.125,.118,.108),float3(.185,.174,.158),n2)*(.45+pl*1.4);
float3 c=gc*w.r+rc*w.g+sc*w.b+pc*w.a; float pud=smoothstep(.5,.6,n2)*w.a*Wet;
Ro=lerp(dot(w,float4(.9,.82,.95,.8)),.25,damp*w.b*.8); Ro=lerp(Ro,Ro*.55,Wet); Ro=lerp(Ro,.07,pud);
return c*lerp(1,.62,Wet);""", {"W": wp, "VC": (vc, ""), "A": (vc, "A"), "G": (g, "RGB"), "R": (r, "RGB"), "S": (s_, "RGB"), "Pv": (p, "RGB"), "Wet": wet}, "float3", {"Ro": "float", "Wt": "float4"})
    nn = m.hlsl("float3 n=G*w.r+R*w.g+float3(S.xy*.5,S.z)*w.b+float3(P.xy*.45,P.z)*w.a; return normalize(n);", {"G": (gn, "RGB"), "R": (rn, "RGB"), "S": (sn, "RGB"), "P": (pn, "RGB"), "w": (h, "Wt")})
    m.out(h, MP.MP_BASE_COLOR); m.out((h, "Ro"), MP.MP_ROUGHNESS); m.out(nn, MP.MP_NORMAL); m.out(m.n(E.MaterialExpressionConstant, r=.35), MP.MP_SPECULAR)
    return m.done()


def asphalt():
    m = Mat("M_Asphalt", used_with_nanite=True, used_with_instanced_static_meshes=True)
    wp, wet, night = common(m); rain = m.mpc("Rain"); time = m.n(E.MaterialExpressionTime); nw = m.n(E.MaterialExpressionVertexNormalWS)
    uv = m.hlsl("return W.xy*.01*1.35;", {"W": wp}, "float2")
    g, gn = m.tex("Gravel", SC + "T_Ground_Gravel_D", uv), m.tex("GravelN", SC + "T_Ground_Gravel_N", uv, "normal")
    h = m.hlsl(NOISE + """
float2 p=W.xy*.01; float l=dot(G,.333); float a=N::f(p*.09), b=N::f(p*.55+4), c=N::v(p*22);
float cr=abs(N::f(p*.42+11)-.47); float cr2=abs(N::f(p*.31+31)-.47); float crack=(1-smoothstep(.002,.007,min(cr,cr2)))*smoothstep(.45,.62,a);
float2 pc=floor(p/float2(3.7,5.3)); float patch=step(.86,N::h(pc+3))*step(.12,frac(p.x/3.7))*step(.1,frac(p.y/5.3));
float3 col=lerp(.040,.085,saturate(a*1.2+(b-.4)*.5)).xxx*float3(1.02,1.0,.97); col*=.62+l*1.15; col*=lerp(1,.55,patch*.8); col*=1-crack*.32; col*=lerp(.85,1.12,c);
float flat_=smoothstep(.985,.9995,NW.z); float pud=smoothstep(.43,.56,a*.65+b*.45)*Wet*flat_; float film=Wet;
Ro=lerp(.86,.72,a)-patch*.1; Ro=lerp(Ro,.24+b*.16,film); Ro=lerp(Ro,.028,pud); Fl=lerp(1,.35,film)*(1-pud);
float2 rp=p*2.6; float2 ic=floor(rp), f=frac(rp)-.5; float rnd=N::h(ic); float t=frac(T*1.4+rnd); float d=length(f-(float2(N::h(ic+7),N::h(ic+13))-.5)*.5); float ring=sin((d-t*.42)*70)*smoothstep(.09,0,abs(d-t*.42))*(1-t);
Rp=normalize(f+1e-4)*ring*Rain*.35*saturate(pud+.25);
return col*lerp(1,.42,film);""", {"W": wp, "G": (g, "RGB"), "Wet": wet, "Rain": rain, "T": time, "NW": nw}, "float3", {"Ro": "float", "Fl": "float", "Rp": "float2"})
    nn = m.hlsl("return normalize(float3(Nm.xy*.28*Fl+Rp,1));", {"Nm": (gn, "RGB"), "Fl": (h, "Fl"), "Rp": (h, "Rp")})
    m.out(h, MP.MP_BASE_COLOR); m.out((h, "Ro"), MP.MP_ROUGHNESS); m.out(nn, MP.MP_NORMAL)
    return m.done()


def window():
    """UV0 is measured in rooms (u) and floors (v): every unit cell shows a small parallax room behind the glass."""
    m = Mat("M_Window", used_with_nanite=True, used_with_instanced_static_meshes=True)
    wp, wet, night = common(m); uv = m.n(E.MaterialExpressionTextureCoordinate); hour = m.mpc("Hour")
    cam = m.n(E.MaterialExpressionCameraVectorWS); tr = m.n(E.MaterialExpressionTransform, transform_source_type=E.MaterialVectorCoordTransformSource.TRANSFORMSOURCE_WORLD, transform_type=E.MaterialVectorCoordTransform.TRANSFORM_TANGENT); m.c(cam, tr, "")
    rnd = m.n(E.MaterialExpressionPerInstanceCustomData, const_default_value=.37); rnd.set_editor_property("data_index", 0)
    vc = m.n(E.MaterialExpressionVertexColor)
    dist = m.n(E.MaterialExpressionPixelDepth)
    h = m.hlsl(NOISE + """
float2 cell=floor(UV), f=frac(UV); float3 V=normalize(-Vt); V.z=-abs(V.z);
float s1=N::h(cell+R*91.7+3.1), s2=N::h(cell*1.7+R*33.3+8.4), s3=N::h(cell*.7+R*17+1.2);
float3 d=float3(V.x/Aspect, V.y, -V.z*.85); float3 o=float3(f,0); float3 inv=1/(abs(d)+1e-4)*sign(d+1e-6);
float tx=(d.x>0?(1-o.x):-o.x)*inv.x, ty=(d.y>0?(1-o.y):-o.y)*inv.y, tz=1.0*inv.z; float t=min(min(tx,ty),tz); float3 h=o+d*t;
float3 wall=lerp(float3(.75,.66,.54),float3(.55,.62,.68),s2); wall=lerp(wall,float3(.8,.78,.74),step(.6,s3)); float3 col=wall;
if(t==ty) col=(d.y<0)?wall*float3(1.05,1.05,1.05):float3(.32,.22,.15);
if(t==tz){ float furn=step(.55+.25*s1,h.y); float2 g=frac(h.xy*float2(3,1)); col=lerp(wall,lerp(float3(.18,.12,.09),float3(.35,.3,.28),s3),furn*step(.1,g.x)); float pic=step(abs(h.x-.3-.4*s2),.13)*step(abs(h.y-.33),.1); col=lerp(col,float3(s1,s2,s3)*.5,pic); }
if(t==tx) col*=.82; float ao=saturate(1-h.z*.45); col*=ao;
float lampd=length(float3((h.x-.5)*Aspect,h.y-.06,h.z-.5)); float lamp=exp(-lampd*1.7);
float off_=step(.5,Office); float occ=lerp(.36,.46,off_); float late=saturate((abs(frac((Hour-3)/24+.5)-.5)<.12)?.45:1); float floorOn=N::h(float2(cell.y*3.1+R*9,floor(cell.x/7)));
float on=lerp(step(1-occ*late,s1),step(.44,floorOn*.6+s1*.4),off_);
float3 lc=lerp(float3(1.0,.50,.18),float3(1.0,.74,.44),s2); lc=lerp(lc,float3(.75,.88,1.0),step(.86,s3)); lc=lerp(lc,lerp(lerp(float3(.55,.80,1),float3(1,.74,.42),step(.55,s2)),float3(.95,.90,.80),step(.8,s3)),off_);
float cur=step(.55,s3)*(1-off_); float cx=smoothstep(.30-.2*s1,.32-.2*s1,abs(f.x-.5)); float3 cc=lerp(float3(.75,.7,.62),float3(.5,.42,.4),s2)*(.8+.2*sin(f.x*90)); float curt=cur*cx;
float blind=step(.72,s2)*off_*step(f.y,.25+s1*.6); cc=lerp(cc,float3(.6,.6,.58)*(.7+.3*step(.5,frac(f.y*22))),blind); curt=max(curt,blind);
float fade=saturate((Dp-9000)/26000);
float3 room=lerp(col,wall*.55,fade); float3 lit=room*lc*(lamp*2.4+.35); lit=lerp(lit,cc*lc*.55,curt);
Em=lit*on*Night*Bright*lerp(.35,1.5,s2*s1+.2); float3 day=lerp(room*.13,cc*.35,curt);
Em+=day*(1-Night)*.10*DayGlow; Ro=.045+.05*N::h(floor(UV));
float2 tilt=(float2(s1,s3)-.5)*Wob; Nn=normalize(float3(tilt+(float2(N::v(UV*2.3),N::v(UV*2.3+9))-.5)*Wob*.6,1));
return lerp(lerp(GlassTint,day,.45),GlassTint,saturate(fade+.2))*VC;""",
               {"UV": uv, "Vt": tr, "R": rnd, "Night": night, "Hour": hour, "Dp": dist, "Aspect": m.scalar("Aspect", 1.0), "Office": m.scalar("Office", 0), "Bright": m.scalar("Bright", 5.0), "DayGlow": m.scalar("DayGlow", 1),
                "GlassTint": m.color("GlassTint", (.02, .03, .035, 1)), "Wob": m.scalar("Wobble", .012), "VC": vc}, "float3", {"Em": "float3", "Ro": "float", "Nn": "float3"})
    m.out(h, MP.MP_BASE_COLOR); m.out((h, "Em"), MP.MP_EMISSIVE_COLOR); m.out((h, "Ro"), MP.MP_ROUGHNESS); m.out((h, "Nn"), MP.MP_NORMAL)
    m.out(m.scalar("Spec", 1.0), MP.MP_SPECULAR); m.out(m.scalar("Metal", .35), MP.MP_METALLIC)
    return m.done()


def leaf():
    m = Mat("M_Leaf", used_with_nanite=True, used_with_instanced_static_meshes=True, two_sided=True, shading_model=E.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE)
    wp, wet, night = common(m); vc = m.n(E.MaterialExpressionVertexColor); wind = m.mpc("Wind"); time = m.n(E.MaterialExpressionTime)
    pr = m.n(E.MaterialExpressionPerInstanceRandom); uv = m.n(E.MaterialExpressionTextureCoordinate)
    h = m.hlsl("float3 c=lerp(A,B,saturate(VC.g*.75+R*.4)); float v=abs(frac(UV.x)-.5)*2; c*=.80+.35*smoothstep(0,.12,v); Sub=c*float3(1.25,1.5,.5)*.75; return c*lerp(.55,1.05,VC.b)*lerp(1,.75,Wet);",
               {"A": m.color("ColorA", (.035, .085, .018, 1)), "B": m.color("ColorB", (.11, .17, .035, 1)), "VC": vc, "R": pr, "UV": uv, "Wet": wet}, "float3", {"Sub": "float3"})
    w = m.hlsl("float ph=W.x*.0011+W.y*.0013; float g=.6+.4*sin(T*.7+ph*2); float s=sin(T*1.6+ph*6)*.6+sin(T*2.9+ph*13)*.3; float fl=sin(T*7+W.x*.05+W.z*.07)*.12; return float3(s*g+fl,s*.6*g-fl,-abs(s)*.35)*VC.r*Amt*Wind;",
               {"W": wp, "T": time, "VC": vc, "Amt": m.scalar("WindAmt", 22), "Wind": wind})
    m.out(h, MP.MP_BASE_COLOR); m.out((h, "Sub"), MP.MP_SUBSURFACE_COLOR); m.out(m.scalar("Rough", .55), MP.MP_ROUGHNESS); m.out(m.n(E.MaterialExpressionConstant, r=.35), MP.MP_SPECULAR); m.out(w, MP.MP_WORLD_POSITION_OFFSET)
    m.m.set_editor_property("max_world_position_offset_displacement", 120.0)
    return m.done()


def neon():
    m = Mat("M_Neon", used_with_nanite=True, used_with_instanced_static_meshes=True)
    vc = m.n(E.MaterialExpressionVertexColor); night = m.mpc("Night"); boost = m.mpc("NeonBoost"); t = m.n(E.MaterialExpressionTime); wp = m.n(E.MaterialExpressionWorldPosition)
    h = m.hlsl("float r=frac(sin(dot(floor(W.xy*.002),float2(12.9,78.2)))*43758.5); float fl=lerp(1,step(.06,frac(sin(floor(T*14+r*50))*917.3)),step(.93,r)); return Tint*VC*I*lerp(Day,1,Night)*B*fl;",
               {"VC": vc, "Tint": m.color("Tint", (1, 1, 1, 1)), "I": m.scalar("Intensity", 7), "Day": m.scalar("Day", .06), "Night": night, "B": boost, "T": t, "W": wp})
    b = m.hlsl("return Tint*VC*.35;", {"Tint": m.color("Tint", (1, 1, 1, 1)), "VC": vc})
    m.out(h, MP.MP_EMISSIVE_COLOR); m.out(b, MP.MP_BASE_COLOR); m.out(m.n(E.MaterialExpressionConstant, r=.3), MP.MP_ROUGHNESS)
    return m.done()


def water():
    m = Mat("M_Water", shading_model=E.MaterialShadingModel.MSM_SINGLE_LAYER_WATER, two_sided=False)
    wp = m.n(E.MaterialExpressionWorldPosition, world_position_shader_offset=E.WorldPositionIncludedOffsets.WPT_EXCLUDE_ALL_SHADER_OFFSETS); time = m.n(E.MaterialExpressionTime); rain = m.mpc("Rain"); dp = m.n(E.MaterialExpressionPixelDepth)
    uvd = m.hlsl("return clamp(float2((W.x*.01+2000)/4000,(W.y*.01+550+2000)/4000),.003,.997);", {"W": wp}, "float2")
    dep = m.tex("Depth", "/Game/Mirage/Textures/T_Depth", uvd, "linear")
    WAVES = """
struct G { static void a(float2 p,float2 d,float L,float A,float t,inout float3 o,inout float3 n){ d=normalize(d); float k=6.28318/L; float s=sqrt(9.8*k); float ph=k*dot(d,p)-s*t; float c=cos(ph),q=sin(ph); o+=float3(d*A*.7*c,A*q); n+=float3(-d*k*A*c,0);} };
"""
    wpo = m.hlsl(WAVES + """float2 p=W.xy*.01; float3 o=0,n=0; float sh=saturate((.5-Dv)*32/7); float outb=smoothstep(560,1000,length(p-float2(0,-300)))*.75+.25; float a=sh*outb;
G::a(p,float2(1,.3),62,.55,T,o,n); G::a(p,float2(.7,-.6),38,.34,T,o,n); G::a(p,float2(-.2,1),23,.19,T,o,n); G::a(p,float2(.9,.8),13,.10,T,o,n); return o*a*100;""", {"W": wp, "T": time, "Dv": (dep, "R")})
    def pan(sc, vx, vy): return m.hlsl("return W.xy*.01*S+T*float2(X,Y);", {"W": wp, "T": time, "S": m.n(E.MaterialExpressionConstant, r=sc), "X": m.n(E.MaterialExpressionConstant, r=vx), "Y": m.n(E.MaterialExpressionConstant, r=vy)}, "float2")
    WN = SC + "T_Water_N"; nd = m.tex("ND", WN, pan(.0061, .002, .003), "normal"); na, nb, nc = m.tex("NA", WN, pan(.031, .010, .006), "normal"), m.tex("NB", WN, pan(.083, -.014, .012), "normal"), m.tex("NC", WN, pan(.31, .03, -.04), "normal")
    h = m.hlsl(NOISE + WAVES + """
float2 p=W.xy*.01; float d=(.5-Dv)*32; float sh=saturate(d/7); float outb=smoothstep(560,1000,length(p-float2(0,-300)))*.75+.25; float3 o=0,n=0;
G::a(p,float2(1,.3),62,.55,T,o,n); G::a(p,float2(.7,-.6),38,.34,T,o,n); G::a(p,float2(-.2,1),23,.19,T,o,n); G::a(p,float2(.9,.8),13,.10,T,o,n); n*=sh*outb;
float fade=exp(-Dp*.000045), fd2=exp(-Dp*.0006); float big=N::f(p*.0013); float2 g=(NA.xy*.55+NB.xy*.6)*lerp(.10,1,fade)*.34+NC.xy*.16*fd2+ND.xy*.06*(1-fade)*(.4+big);
if(Rain>.01){ float2 ic=floor(p*3), f=frac(p*3)-.5; float r=N::h(ic),t=frac(T*1.5+r),dd=length(f); g+=normalize(f+1e-4)*sin((dd-t*.45)*60)*smoothstep(.1,0,abs(dd-t*.45))*(1-t)*.7*Rain*fd2; }
float wv=sin(d*1.5+T*1.1+N::v(p*.08)*7); float fo=N::f(p*.9+float2(T*.12,-T*.08))*N::f(p*2.7-T*.1)*3.4; float shore=(1-smoothstep(0,2.3,d))*step(-1,d); Foam=saturate(shore*smoothstep(.35,.75,fo+wv*.22)*1.3+(1-smoothstep(0,.35,d))*.55*step(-.6,d));
Foam=max(Foam,smoothstep(.85,1.1,fo*(.5+o.z*.5)*outb*sh)*.35*fade);
Nn=normalize(float3(n.xy+g,1)); Ro=lerp(lerp(.035,.12,saturate(Dp/250000)),.75,Foam);
return Foam*float3(.82,.88,.9);""", {"W": wp, "T": time, "Dv": (dep, "R"), "Dp": dp, "Rain": rain, "NA": (na, "RGB"), "NB": (nb, "RGB"), "NC": (nc, "RGB"), "ND": (nd, "RGB")}, "float3", {"Nn": "float3", "Ro": "float", "Foam": "float"})
    m.m.set_editor_property("tangent_space_normal", False)
    m.out(h, MP.MP_BASE_COLOR); m.out((h, "Nn"), MP.MP_NORMAL); m.out((h, "Ro"), MP.MP_ROUGHNESS); m.out(wpo, MP.MP_WORLD_POSITION_OFFSET); m.out(m.n(E.MaterialExpressionConstant, r=.5), MP.MP_SPECULAR)
    op = m.hlsl("return F*.9;", {"F": (h, "Foam")}, "float"); m.out(op, MP.MP_OPACITY)
    sl = m.n(E.MaterialExpressionSingleLayerWaterMaterialOutput)
    m.c(m.color("Scatter", (.00016, .00042, .00062, 1)), sl, "ScatteringCoefficients"); m.c(m.color("Absorb", (.0062, .0026, .0016, 1)), sl, "AbsorptionCoefficients"); m.c(m.n(E.MaterialExpressionConstant, r=.2), sl, "PhaseG")
    return m.done()


def paint():
    m = Mat("M_CarPaint", shading_model=E.MaterialShadingModel.MSM_CLEAR_COAT, used_with_nanite=True, used_with_instanced_static_meshes=True, used_with_skeletal_mesh=True)
    wp = m.n(E.MaterialExpressionWorldPosition); wet = m.mpc("Wet"); fr = m.n(E.MaterialExpressionFresnel, exponent=3.0, base_reflect_fraction=0.0); lp = m.n(E.MaterialExpressionLocalPosition)
    pic = m.n(E.MaterialExpressionPerInstanceCustomData3Vector, const_default_value=unreal.LinearColor(1, 1, 1, 1)); pic.set_editor_property("data_index", 1); vc = m.n(E.MaterialExpressionVertexColor)
    h = m.hlsl(NOISE + "float3 c=Tint*IC*VC; float d=N::f(L.xy*.03+L.z*.02)*Dirt*smoothstep(70,10,L.z); float fl=N::h(floor(L.xy*9)+floor(L.z*9)); c=lerp(c,c*1.7+Flip*.12,F*Flk); c=lerp(c,float3(.16,.13,.10),d*.6); Ro=lerp(.34,.7,d)+fl*.06; CC=1-d*.8; return c;",
               {"Tint": m.color("Paint", (.6, .02, .03, 1)), "IC": pic, "VC": vc, "L": lp, "Dirt": m.scalar("Dirt", .35), "F": fr, "Flk": m.scalar("Flake", .7), "Flip": m.color("Flip", (1, .8, .6, 1))}, "float3", {"Ro": "float", "CC": "float"})
    m.out(h, MP.MP_BASE_COLOR); m.out((h, "Ro"), MP.MP_ROUGHNESS); unreal.MirageImport.connect_custom_data(m.m, h, "CC", 0); unreal.MirageImport.connect_custom_data(m.m, m.n(E.MaterialExpressionConstant, r=.03), "", 1); m.out(m.scalar("Metallic", .55), MP.MP_METALLIC)
    return m.done()


def simple(name, sm=None, **kw):
    """plain parameter material for glass-like and light-like car parts, usable on any mesh type"""
    p = dict(used_with_nanite=True, used_with_instanced_static_meshes=True, used_with_skeletal_mesh=True); p.update(kw)
    if sm: p["shading_model"] = sm
    m = Mat(name, **p); c = m.color("Tint", (.02, .02, .02, 1)); vc = m.n(E.MaterialExpressionVertexColor)
    b = m.hlsl("return T*lerp(1,VC,A);", {"T": c, "VC": vc, "A": m.scalar("VCAmt", 0)}); m.out(b, MP.MP_BASE_COLOR)
    m.out(m.scalar("Roughness", .08), MP.MP_ROUGHNESS); m.out(m.scalar("Metallic", 0), MP.MP_METALLIC); m.out(m.scalar("Specular", .5), MP.MP_SPECULAR)
    e = m.hlsl("return T*I;", {"T": m.color("EmissiveTint", (1, 1, 1, 1)), "I": m.scalar("Emissive", 0)}); m.out(e, MP.MP_EMISSIVE_COLOR)
    return m.done()



def psp(m):
    v = m.n(E.MaterialExpressionVertexInterpolator); m.c(m.n(E.MaterialExpressionPreSkinnedPosition), v, ''); return v
SK = dict(used_with_skeletal_mesh=True, used_with_instanced_static_meshes=True)


def skin():
    m = Mat("M_Skin", shading_model=E.MaterialShadingModel.MSM_SUBSURFACE_PROFILE, **SK); vc = m.n(E.MaterialExpressionVertexColor); uv = m.n(E.MaterialExpressionTextureCoordinate); wet = m.mpc("Wet"); lp = psp(m)
    h = m.hlsl(NOISE + "float n=N::f(L.xz*2.2+L.y), p=N::v(L.xz*14+L.y*9); float3 c=T*VC*lerp(.92,1.06,n); c*=lerp(.97,1.02,p); Ro=lerp(.40,.55,n)+(1-VC.g)*.10-Wet*.12; float e=.35; float a=N::v(L.xz*14+float2(e,0)+L.y*9),b=N::v(L.xz*14+float2(0,e)+L.y*9); Nn=normalize(float3((p-a)*.10,(p-b)*.10,1)); return c;", {"T": m.color("Tint", (.50, .335, .25, 1)), "VC": vc, "L": lp, "Wet": wet}, "float3", {"Ro": "float", "Nn": "float3"})
    m.out(h, MP.MP_BASE_COLOR); m.out((h, "Ro"), MP.MP_ROUGHNESS); m.out((h, "Nn"), MP.MP_NORMAL); m.out(m.n(E.MaterialExpressionConstant, r=.38), MP.MP_SPECULAR); m.out(m.n(E.MaterialExpressionConstant, r=.85), MP.MP_OPACITY)
    sp = EAL.load_asset("/Engine/EngineMaterials/DefaultSubsurfaceProfile") if EAL.does_asset_exist("/Engine/EngineMaterials/DefaultSubsurfaceProfile") else None
    if sp: m.m.set_editor_property("subsurface_profile", sp)
    return m.done()


def eye():
    m = Mat("M_Eye", **SK); uv = m.n(E.MaterialExpressionTextureCoordinate)
    h = m.hlsl(NOISE + "float2 p=float2(UV.x-.5,(1-UV.y)-.5)*2; float r=length(p); float a=atan2(p.y,p.x); float ir=smoothstep(.50,.46,r); float pu=smoothstep(.20,.17,r); float f=N::v(float2(a*9,r*6))*.5+N::v(float2(a*22,r*3))*.5; float3 i=lerp(Iris*.35,Iris*1.7,f)*lerp(1.25,.45,smoothstep(.22,.5,r)); float3 sc=lerp(float3(.72,.68,.65),float3(.62,.40,.36),smoothstep(.55,1.0,r)*.6); float3 c=lerp(sc,i,ir); c=lerp(c,.004,pu); c*=lerp(.45,1,smoothstep(.62,.05,p.y)); return c;", {"UV": uv, "Iris": m.color("Iris", (.16, .08, .04, 1))})
    m.out(h, MP.MP_BASE_COLOR); m.out(m.n(E.MaterialExpressionConstant, r=.06), MP.MP_ROUGHNESS); m.out(m.n(E.MaterialExpressionConstant, r=.6), MP.MP_SPECULAR); return m.done()


def hair():
    m = Mat("M_Hair", two_sided=True, **SK); vc = m.n(E.MaterialExpressionVertexColor); uv = m.n(E.MaterialExpressionTextureCoordinate)
    h = m.hlsl(NOISE + "float s=N::v(float2(UV.x*26,UV.y*2)); float t=N::v(float2(UV.x*60+7,UV.y*3)); Ro=lerp(.34,.60,s); Nn=normalize(float3((s-.5)*.9+(t-.5)*.6,0,1)); return VC*T*lerp(.45,1.5,s)*lerp(.75,1.2,t);", {"VC": vc, "UV": uv, "T": m.color("Tint", (1, 1, 1, 1))}, "float3", {"Ro": "float", "Nn": "float3"})
    m.out(h, MP.MP_BASE_COLOR); m.out((h, "Ro"), MP.MP_ROUGHNESS); m.out((h, "Nn"), MP.MP_NORMAL); m.out(m.n(E.MaterialExpressionConstant, r=.55), MP.MP_SPECULAR); return m.done()


def cloth():
    """Pattern: 0 plain, 1 leaf print, 2 stripes, 3 denim, 4 check"""
    m = Mat("M_Cloth", two_sided=True, **SK); vc = m.n(E.MaterialExpressionVertexColor); L = psp(m); wet = m.mpc("Wet"); fr = m.n(E.MaterialExpressionFresnel, exponent=3.5, base_reflect_fraction=0.0); m.c(m.n(E.MaterialExpressionVertexNormalWS), fr, 'Normal'); dp = m.n(E.MaterialExpressionPixelDepth)
    h = m.hlsl(NOISE + """float2 p=float2(atan2(L.x,L.y)*16,L.z); float3 c=A; float n=N::f(L.xz*.35+L.y*.2);
if(Pt>.5&&Pt<1.5){ float2 q=p*.16; float2 ic=floor(q); float m=0,m2=0; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ float2 g=ic+float2(i,j); float2 o=float2(N::h(g),N::h(g+9)); float2 d=q-g-o; float an=N::h(g+3)*6.28; d=mul(d,float2x2(cos(an),-sin(an),sin(an),cos(an))); float l=length(d*float2(1,2.6+sin(d.x*30)*.5)); float k=smoothstep(.62,.56,l); if(N::h(g+5)>.45)m=max(m,k); else m2=max(m2,k);} c=lerp(c,B,m); c=lerp(c,C,m2*(1-m)); }
if(Pt>1.5&&Pt<2.5) c=lerp(A,B,step(.5,frac(L.z*.16))); if(Pt>2.5&&Pt<3.5){ float w=N::v(float2(p.x*7,L.z*1.1)); c=A*lerp(.75,1.25,w)*lerp(1.0,1.45,N::f(L.xz*.05)*smoothstep(110,60,L.z)); } if(Pt>4.5){ float z=L.z+abs(L.x)*.10; float b1=step(124,z)*step(z,133), l1=step(133,z)*step(z,134.6)+step(122.4,z)*step(z,124); c=lerp(c,B,b1); c=lerp(c,C,saturate(l1)); } else if(Pt>3.5){ float2 g=step(.62,frac(p*float2(.14,.14))); c=lerp(A,B,(g.x+g.y)*.5); }
float near=saturate(1-Dp/700); float wv=(sin(p.x*22)*sin(L.z*22)); c*=1+wv*.10*near; c*=lerp(.86,1.08,n); c+=F*Fuzz*(c+.03); Ro=lerp(R,R*.6,Wet); Nn=normalize(float3(cos(p.x*22)*.12*near,cos(L.z*22)*.12*near,1)); return c*VC*lerp(1,.6,Wet);""",
               {"A": m.color("ColorA", (.1, .1, .1, 1)), "B": m.color("ColorB", (.8, .8, .75, 1)), "C": m.color("ColorC", (.8, .3, .2, 1)), "Pt": m.scalar("Pattern", 0), "Fuzz": m.scalar("Fuzz", .5), "R": m.scalar("Rough", .85), "VC": vc, "L": L, "F": fr, "Wet": wet, "Dp": dp}, "float3", {"Ro": "float", "Nn": "float3"})
    m.out(h, MP.MP_BASE_COLOR); m.out((h, "Ro"), MP.MP_ROUGHNESS); m.out((h, "Nn"), MP.MP_NORMAL); m.out(m.n(E.MaterialExpressionConstant, r=.28), MP.MP_SPECULAR); return m.done()



TR = E.BlendMode.BLEND_TRANSLUCENT; AD = E.BlendMode.BLEND_ADDITIVE


def fx():
    m = Mat("M_Puff", blend_mode=TR, two_sided=True, translucency_lighting_mode=E.TranslucencyLightingMode.TLM_VOLUMETRIC_NON_DIRECTIONAL); uv = m.n(E.MaterialExpressionTextureCoordinate); df = m.n(E.MaterialExpressionDepthFade, fade_distance_default=45.0)
    h = m.hlsl(NOISE + "float2 p=UV-.5; float r=length(p)*2; float a=Seed+Age*.9; float2 q=float2(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a)); float n=N::f(q*4+Seed*3)*1.07; float d=saturate((1-r)*1.6+(n-.5)*1.5)*smoothstep(1,.72,r); Op=saturate(d*O)*DF; Em=C*Glow*d*lerp(.6,1.6,n); return C*lerp(.7,1.15,n);", {"UV": uv, "C": m.color("Color", (.5, .5, .5, 1)), "O": m.scalar("Opacity", .5), "Glow": m.scalar("Glow", 0), "Seed": m.scalar("Seed", 0), "Age": m.scalar("Age", 0), "DF": df}, "float3", {"Op": "float", "Em": "float3"})
    m.out(h, MP.MP_BASE_COLOR); m.out((h, "Op"), MP.MP_OPACITY); m.out((h, "Em"), MP.MP_EMISSIVE_COLOR); m.out(m.n(E.MaterialExpressionConstant, r=1), MP.MP_ROUGHNESS); m.done()
    m = Mat("M_Streak", blend_mode=AD, two_sided=True, shading_model=E.MaterialShadingModel.MSM_UNLIT); uv = m.n(E.MaterialExpressionTextureCoordinate); h = m.hlsl("float e=1-abs(UV.x-.5)*2; return C*O*pow(e,1.5)*14*smoothstep(0,.25,1-UV.y)*smoothstep(0,.3,UV.y+.1);", {"UV": uv, "C": m.color("Color", (1, .7, .4, 1)), "O": m.scalar("Opacity", 1)}); m.out(h, MP.MP_EMISSIVE_COLOR); m.done()
    m = Mat("M_Rain", blend_mode=TR, two_sided=True, translucency_lighting_mode=E.TranslucencyLightingMode.TLM_VOLUMETRIC_NON_DIRECTIONAL); uv = m.n(E.MaterialExpressionTextureCoordinate); vc = m.n(E.MaterialExpressionVertexColor); rain = m.mpc("Rain"); t = m.n(E.MaterialExpressionTime)
    h = m.hlsl("float e=1-abs(UV.x-.5)*2; return e*smoothstep(0,.5,UV.y)*smoothstep(1,.6,UV.y)*.62*step(VC.g,R);", {"UV": uv, "VC": vc, "R": rain}, "float"); w = m.hlsl("float H=1800; float s=lerp(.85,1.15,VC.g); float f=frac(T*s*.62+VC.r); return float3(f*60,f*22,-f*H);", {"T": t, "VC": vc}); m.out(m.n(E.MaterialExpressionConstant3Vector, constant=unreal.LinearColor(.75, .82, .9)), MP.MP_BASE_COLOR); m.out(h, MP.MP_OPACITY); m.out(w, MP.MP_WORLD_POSITION_OFFSET); m.done()
    m = Mat("M_Beam", blend_mode=AD, two_sided=True, shading_model=E.MaterialShadingModel.MSM_UNLIT); uv = m.n(E.MaterialExpressionTextureCoordinate); t = m.n(E.MaterialExpressionTime); df = m.n(E.MaterialExpressionDepthFade, fade_distance_default=60.0); h = m.hlsl("float v=1-UV.y; float g=pow(1-v,5)*.16+exp(-v*42)*.8; g*=.75+.25*sin(UV.x*60+T*2)*sin(v*90-T*4); return C*g*DF;", {"UV": uv, "T": t, "DF": df, "C": m.color("Color", (1, .50, .22, 1))}); m.out(h, MP.MP_EMISSIVE_COLOR); m.done()
    m = Mat("M_Stars", blend_mode=AD, two_sided=True, shading_model=E.MaterialShadingModel.MSM_UNLIT, disable_depth_test=False); uv = m.n(E.MaterialExpressionTextureCoordinate); vc = m.n(E.MaterialExpressionVertexColor); h = m.hlsl("float r=length(UV-.5)*2; return VC*pow(saturate(1-r),2)*.55*smoothstep(.55,1,Nt)*(1-Rn);", {"UV": uv, "VC": vc, "Nt": m.mpc("Night"), "Rn": m.mpc("Rain")}); m.out(h, MP.MP_EMISSIVE_COLOR); m.done()
    DC = dict(material_domain=E.MaterialDomain.MD_DEFERRED_DECAL, blend_mode=TR)
    m = Mat("M_Skid", **DC); uv = m.n(E.MaterialExpressionTextureCoordinate); wp = m.n(E.MaterialExpressionWorldPosition); h = m.hlsl(NOISE + "float2 u=UV; float e=smoothstep(0,.12,u.y)*smoothstep(1,.88,u.y); float tr=.65+.35*step(.18,frac(u.y*4)); return e*tr*(.45+.4*N::v(W.xy*.05));", {"UV": uv, "W": wp}, "float"); m.out(m.n(E.MaterialExpressionConstant3Vector, constant=unreal.LinearColor(.008, .008, .009)), MP.MP_BASE_COLOR); m.out(h, MP.MP_OPACITY); m.out(m.n(E.MaterialExpressionConstant, r=.65), MP.MP_ROUGHNESS); m.done()
    m = Mat("M_Hole", **DC); uv = m.n(E.MaterialExpressionTextureCoordinate); h = m.hlsl(NOISE + "float r=length(UV-.5)*2; return smoothstep(.75,.2,r+N::v(UV*14)*.3);", {"UV": uv}, "float"); m.out(m.n(E.MaterialExpressionConstant3Vector, constant=unreal.LinearColor(.02, .018, .016)), MP.MP_BASE_COLOR); m.out(h, MP.MP_OPACITY); m.out(m.n(E.MaterialExpressionConstant, r=.9), MP.MP_ROUGHNESS); m.done()
    for a in ("Puff", "Rain", "Beam", "Stars"): inst(a, EAL.load_asset(DIR + "/M_" + a))


fx()
CL = cloth(); inst("Skin", skin()); inst("Eye", eye()); inst("Hair", hair(), None, {"Tint": (2.0, 1.9, 1.85)})
inst("Top", CL, {"Pattern": 0}, {"ColorA": (.035, .20, .21)}); inst("Top2", CL, {}, {"ColorA": (.70, .69, .66)}); inst("Bottom", CL, {"Pattern": 3}, {"ColorA": (.028, .042, .085)}); inst("Shoe", CL, {"Rough": .5, "Fuzz": .1}, {"ColorA": (.8, .8, .8)}); inst("TrimH", CL, {"Rough": .5, "Fuzz": .2}, {"ColorA": (.85, .85, .85)})

S_, G_, A_, W_, L_, N_, P_ = surface(), ground(), asphalt(), window(), leaf(), neon(), paint()
WA = water()
SO = simple("M_Simple")
inst("Water", WA); inst("Ground", G_); inst("Asphalt", A_)
def surf(name, tint, tex=None, tiling=.5, mean=.4, **k):
    t = {"Albedo": SC + tex + "_D", "Normal": SC + tex + "_N"} if tex else None
    d = {"Tiling": tiling, "Mean": mean}; d.update(k); inst(name, S_, d, {"Tint": tint}, t)
surf("Sidewalk", (.235, .225, .21), "T_Concrete_Tiles", .33, .16, VCAmt=0, Grime=.8, RoughA=.6, RoughB=.9)
surf("Median", (.055, .085, .028), "T_Ground_Grass", .4, .12, Sat=.5, Grime=.6, VCAmt=0)
surf("Curb", (.33, .32, .30), "T_Concrete_Poured", .5, .45, Grime=.9, VCAmt=0)
surf("Quay", (.30, .28, .25), "T_Brick_Cut_Stone", .22, .35, Grime=1.0, VCAmt=0)
surf("QuayCap", (.50, .48, .44), "T_Concrete_Poured", .4, .45, Grime=.7, VCAmt=0)
surf("PaintWhite", (.42, .42, .405), "T_Concrete_Grime" if False else "T_Concrete_Poured", 1.1, .45, Grime=.9, RoughA=.5, RoughB=.8, VCAmt=0)
surf("PaintYellow", (.62, .40, .05), "T_Concrete_Poured", 1.1, .45, Grime=.9, RoughA=.5, RoughB=.8, VCAmt=0)
surf("BridgeSteel", (.055, .20, .22), "T_Concrete_Poured", .3, .45, Grime=.7, RoughA=.35, RoughB=.6, TexAmt=.25, VCAmt=0)
surf("Concrete", (.44, .43, .41), "T_Concrete_Poured", .3, .45, Grime=.8)
surf("Wall", (.80, .78, .74), "T_Concrete_Poured", .35, .45, Grime=.55, TexAmt=.35, InstAmt=1, NormalAmt=.5)
surf("Brick", (.42, .22, .16), "T_Brick_Clay_New", .55, .3, Grime=.6, Sat=.4, InstAmt=.35)
surf("Stone", (.52, .46, .38), "T_Brick_Hewn_Stone", .35, .35, Grime=.6)
surf("Trim", (.78, .77, .74), "T_Concrete_Poured", .5, .45, Grime=.45, TexAmt=.3)
surf("Frame", (.10, .10, .11), None, .5, .45, Grime=.2, TexAmt=.1, RoughA=.3, RoughB=.5)
surf("RoofTile", (.50, .20, .11), "T_Brick_Clay_Old", .8, .3, Grime=.7, Sat=.3)
surf("RoofFlat", (.30, .29, .28), "T_Ground_Gravel", .4, .4, Grime=.8)
surf("Metal", (.55, .56, .58), None, .5, .45, Grime=.4, TexAmt=.15, RoughA=.28, RoughB=.5, MetallicOut=.9, Metallic=1)
surf("MetalDark", (.07, .072, .08), None, .5, .45, Grime=.3, TexAmt=.2, RoughA=.35, RoughB=.6, MetallicOut=.4)
surf("MetalPaint", (.9, .9, .9), None, .5, .45, Grime=.5, TexAmt=.2, RoughA=.35, RoughB=.6)
surf("Container", (1, 1, 1), "T_Metal_Rust", .35, .3, Grime=.8, TexAmt=.25, InstAmt=1, RoughA=.45, RoughB=.75)
surf("Awning", (1, 1, 1), None, .5, .45, Grime=.4, TexAmt=.15, RoughA=.8, RoughB=.95)
surf("Wood", (.40, .27, .17), "T_Wood_Walnut", .5, .2, Grime=.5, Sat=.5)
surf("Deck", (.50, .40, .30), "T_Wood_Pine", .5, .4, Grime=.7, Sat=.3)
surf("Bark", (.24, .18, .13), "T_Rock_Slate", .9, .3, Grime=.4)
surf("PalmBark", (.36, .29, .22), "T_Wood_Oak", .8, .3, Grime=.5)
surf("Rock", (.30, .26, .22), "T_Rock_Basalt", .25, .25, Grime=.7)
surf("Tile", (.75, .78, .78), "T_Ceramic_Tile" if False else "T_Concrete_Tiles", .5, .45, Grime=.3, RoughA=.2, RoughB=.4)
surf("Boat", (.86, .87, .88), None, .5, .45, Grime=.15, TexAmt=.05, RoughA=.12, RoughB=.25)
surf("Rubber", (.018, .018, .02), None, .5, .45, Grime=.3, TexAmt=.2, RoughA=.7, RoughB=.9)
inst("Glass", W_, {"Aspect": 1.0, "Bright": .42}); inst("GlassTower", W_, {"Aspect": 1.0, "Office": 1, "Bright": .13, "Metal": .72, "Wobble": .016}, {"GlassTint": (.05, .085, .10)})
inst("GlassWarm", W_, {"Aspect": 1.0, "Office": 1, "Bright": .13, "Metal": .78, "Wobble": .014}, {"GlassTint": (.13, .095, .065)}); inst("GlassShop", W_, {"Aspect": 1.4, "Office": 1, "Bright": .55, "Metal": .15, "Wobble": .004})
inst("Leaf", L_); inst("LeafDark", L_, {"WindAmt": 16}, {"ColorA": (.018, .05, .014), "ColorB": (.055, .10, .025)}); inst("Palm", L_, {"WindAmt": 34, "Rough": .42}, {"ColorA": (.045, .10, .022), "ColorB": (.14, .19, .045)})
inst("Grass", L_, {"WindAmt": 7}, {"ColorA": (.07, .10, .02), "ColorB": (.24, .22, .07)}); inst("Bloom", L_, {"WindAmt": 10}, {"ColorA": (.45, .02, .16), "ColorB": (.75, .12, .32)})
inst("Neon", N_); inst("SignalLens", N_, {"Intensity": 9, "Day": 1.0}); inst("LampGlow", N_, {"Intensity": 22, "Day": 0.02}, {"Tint": (1, .72, .42)}); inst("Beacon", N_, {"Intensity": 60, "Day": .2}, {"Tint": (1, .05, .03)})
inst("CarPaint", P_)
inst("CarGlass", SO, {"Roughness": .03, "Specular": 1.0, "Metallic": .2}, {"Tint": (.012, .015, .017)}); inst("CarTrim", SO, {"Roughness": .45}, {"Tint": (.015, .015, .017)})
inst("CarChrome", SO, {"Roughness": .12, "Metallic": 1}, {"Tint": (.75, .75, .77)}); inst("CarRim", SO, {"Roughness": .25, "Metallic": .9}, {"Tint": (.42, .43, .46)})
inst("GunMetal", SO, {"Roughness": .34, "Metallic": .85}, {"Tint": (.045, .046, .05)}); inst("CarTire", SO, {"Roughness": .85}, {"Tint": (.02, .02, .021)}); inst("CarInterior", SO, {"Roughness": .7}, {"Tint": (.035, .03, .028)})
inst("HeadLight", SO, {"Roughness": .05, "Emissive": 1.0}, {"Tint": (.8, .82, .85), "EmissiveTint": (1, .95, .85)}); inst("TailLight", SO, {"Roughness": .08, "Emissive": .6}, {"Tint": (.35, .005, .008), "EmissiveTint": (1, .02, .015)})
inst("SirenRed", SO, {"Roughness": .1, "Emissive": 0}, {"Tint": (.5, .01, .01), "EmissiveTint": (1, .03, .02)}); inst("SirenBlue", SO, {"Roughness": .1, "Emissive": 0}, {"Tint": (.01, .05, .5), "EmissiveTint": (.03, .15, 1)})
inst("Teeth", SO, {"Roughness": .25}, {"Tint": (.62, .58, .50)}); inst("Plate", SO, {"Roughness": .4}, {"Tint": (.7, .7, .66)})
unreal.log("MIRAGE materials done")
