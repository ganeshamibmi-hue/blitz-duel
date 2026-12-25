# Bakes js/sfx.js: real CC0 recordings (Kenney, rubberduck, BrainBlast ...) trimmed, layered and mastered.
import numpy as np, scipy.signal as sg, subprocess, json, base64, sys, glob
from feat import load
SR=32000; rng=np.random.default_rng(7)
C={}
def R(n):
    if n not in C:
        f=glob.glob('raw/'+n+'.*'); assert f,n
        x=load(f[0],SR); on=np.argmax(abs(x)>.06*abs(x).max()); x=x[max(0,on-32):]; C[n]=x/(abs(x).max()+1e-9)
    return C[n].copy()
def pitch(x,r): n=int(len(x)/r); return np.interp(np.arange(n)*r,np.arange(len(x)),x).astype(np.float32)
def filt(x,kind,f,o=2):
    return sg.sosfilt(sg.butter(o,np.clip(np.array(f)/(SR/2),1e-4,.99),kind,output='sos'),x)
def lp(x,f,o=2): return filt(x,'low',f,o)
def hp(x,f,o=2): return filt(x,'high',f,o)
def bp(x,a,b,o=2): return filt(x,'band',(a,b),o)
def ex(n,tau): return np.exp(-np.arange(n)/SR/tau)
def noise(n): return rng.standard_normal(n)
def norm(x,p=.95): return x/(abs(x).max()+1e-9)*p
def mix(L,*ls):
    y=np.zeros(int(L*SR))
    for x,g,d in ls:
        i=int(d*SR); m=min(len(x),len(y)-i)
        if m>0: y[i:i+m]+=x[:m]*g
    return y
def fade(x,out=.03,inn=0):
    n=min(len(x),int(out*SR)); x=x.copy(); x[-n:]*=np.linspace(1,0,n)
    if inn: k=int(inn*SR); x[:k]*=np.linspace(0,1,k)
    return x
def cut(n,L,r=1,d=0): x=pitch(R(n),r); return fade(x[int(d*SR):int((d+L)*SR)])
def j(a): return 1+rng.uniform(-a,a)
CR=['sci-fi-sounds__explosionCrunch_000','sci-fi-sounds__explosionCrunch_001','sci-fi-sounds__explosionCrunch_003','sci-fi-sounds__explosionCrunch_002']
EX=['Explosions__Explosion10','Explosions__Explosion12','Explosions__Explosion9','Explosions__Explosion3','Explosions__Explosion8']
MECH=['100-CC0-wood-metal-SFX__metal_close_01','100-CC0-wood-metal-SFX__tools_05','100-CC0-SFX__metal_06','100-CC0-wood-metal-SFX__tools_08']
def gun(L,bright,body,btau,sub,subf,crunch,crp,tail,ttau,mech=0,mechd=.045,drive=2.2):
    """muzzle blast from filtered noise + real explosion/crunch recordings, then air tail with ground / wall reflections"""
    n=int(L*SR)
    # shock front: a few-sample N wave, then a very short broadband burst
    k=int(.0011*SR); nw=np.linspace(1,-1,k)
    crack=hp(noise(int(.03*SR)),900)*ex(int(.03*SR),.0035*j(.15)); crack=norm(crack)
    bl=noise(n); bl=lp(bl,bright*j(.08),1); bl=hp(bl,140)*ex(n,btau*j(.1)); bl=norm(bl)
    gas=bp(noise(n),220,1100)*ex(n,btau*2.1); gas=norm(gas)
    t=np.arange(int(.16*SR))/SR; f=subf*(1+2.2*np.exp(-t/.012)); th=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-t/.045)
    c1=cut(CR[rng.integers(len(CR))],min(L,.6),crp*j(.06)); c1=c1*ex(len(c1),btau*2.6)
    e1=cut(EX[rng.integers(len(EX))],min(L,.5),1.5*crp*j(.06)); e1=e1*ex(len(e1),btau*2.2)
    dry=mix(L,(nw,.9,0),(crack,1.0*bright/6000,.0003),(bl,body,.0008),(gas,body*.7,.0015),(th,sub,.001),(norm(c1),crunch,.0008),(norm(e1),crunch*.8,.0008))
    drive*=.42; dry=np.tanh(dry*drive)/np.tanh(drive)
    dry*=.5+.5*ex(n,.011)  # transient shaper: the crack stands clear of the body
    dry=dry+mix(L,(nw,.35,0),(crack,.4*bright/6000,.0003))
    # air: discrete slaps, then a darkening diffuse tail
    wet=np.zeros(n); src=lp(dry,2600)
    for d,g in [(.021,.3),(.037,.24),(.058,.2),(.083,.16),(.121,.13),(.17,.1),(.24,.075),(.33,.05)]:
        i=int(d*j(.12)*SR)
        if i<n: wet[i:]+=src[:n-i]*g*rng.choice([-1,1])
    a=lp(noise(n),1900,1); b=lp(noise(n),650,1); w=np.arange(n)/n; diff=(a*(1-w)+b*w*1.7)*ex(n,ttau); diff[:int(.012*SR)]*=np.linspace(0,1,int(.012*SR))
    diff=norm(diff)
    y=dry+tail*(wet*1.1+diff*.34)
    if mech: m=cut(MECH[rng.integers(len(MECH))],.12,1.5*j(.08)); y=y+mix(L,(norm(hp(m,1200)),mech,mechd*j(.15)))
    y=hp(y,34); return norm(fade(y,.08*min(1,L/.6)))
O={}
def put(k,*v): O.setdefault(k,[]).extend(v)
G=dict( # L bright body btau sub subf crunch crp tail ttau mech mechd drive
 ar=(.62,6200,.85,.034,.75,72,.7,1.7,.5,.16,.2,.05,2.6), br=(.55,7600,.85,.026,.65,84,.55,2.0,.45,.14,.2,.04,2.6), mg=(.34,5600,.8,.022,.6,80,.55,2.1,.32,.08,.12,.03,2.6),
 uzi=(.4,6800,.8,.018,.5,100,.4,2.4,.34,.1,.22,.035,2.4), pistol=(.5,6400,.85,.022,.6,95,.5,2.1,.42,.13,.22,.045,2.4), revolver=(.85,5200,.95,.045,.95,62,.85,1.35,.6,.22,0,0,2.9),
 sg=(1.0,4300,1.0,.062,1.0,52,1.0,1.1,.62,.27,0,0,3.1), shorty=(.85,4700,1.0,.055,.95,56,.95,1.2,.6,.22,0,0,3.1), sn=(1.7,5600,1.0,.075,1.1,46,1.1,.95,.85,.46,0,0,3.3), gb=(.6,5600,.9,.032,.8,70,.7,1.6,.5,.16,.25,.05,2.6))
for k,a in G.items():
    for i in range(4 if k in('ar','mg','uzi','pistol') else 3): put('gun_'+k,gun(*a))
def tr(n,L=.6,r=1,f=None,g=.9,d=0):
    x=cut(n,L,r,d)
    if f: x=f(x)
    return norm(x,g)
W='100-CC0-wood-metal-SFX__'; M='100-CC0-SFX__'; K='kenney_impactsounds__'; P='kenney_rpgaudio__'; S2='100-cc0-sfx-2__sfx100v2_'; A='80-CC0-creature-SFX__'; B='80-CC0-creature-sfx-2__'; SL='40-cc0-water-splash-slime-sfx__'; SW='Micro_Pack_-_Organic_Wooshes__'; KN='Micro_Pack_-_Kitchen_Knives__'
def lay(L,*q): return norm(fade(mix(L,*q)),.9)
# weapon handling
for r in (1,.94):
    put('magOut',lay(.32,(tr(W+'tools_08',.25,1.15*r),.7,0),(tr(P+'metalLatch',.15,.9*r),.6,.03),(tr(P+'cloth4',.3,1.2),.35,.05)))
    put('magIn',lay(.34,(tr(P+'cloth3',.2,1.4),.2,0),(tr(W+'metal_close_01',.28,1.25*r),.9,.03),(tr(M+'metal_01',.2,1.3*r),.6,.035),(tr(P+'metalLatch',.12,.8*r),.5,.075)))
    put('boltBack',lay(.26,(tr(W+'tools_05',.24,1.2*r),.8,0),(tr(W+'metal_spring_01',.15,1.4*r),.25,.02)))
    put('boltFwd',lay(.28,(tr(W+'metal_close_01',.25,1.5*r),.95,0),(tr(K+'impactMetal_medium_003',.1,1.4*r),.5,.004)))
    put('pumpA',lay(.24,(tr(M+'metal_06',.22,1.15*r),.9,0),(tr(W+'tools_08',.2,.95*r),.6,.02)))
    put('click',lay(.12,(tr(P+'metalLatch',.1,1.1*r),1,0)))
    put('latch',lay(.16,(tr('metal_interactions__metal_button_press1',.15,1.2*r),.9,0),(tr(P+'metalLatch',.1,.9*r),.5,.01)))
    put('shellIn',lay(.22,(tr(W+'tools_11',.2,1.05*r),.75,0),(tr(P+'metalLatch',.1,.7*r),.6,.05),(tr(K+'impactPlate_light_000',.12,1.1),.4,.06)))
    put('cloth',tr(P+('cloth4' if r==1 else 'cloth2'),.4,1.1,lambda x:hp(x,200)))
    put('equip',lay(.36,(tr(P+'cloth1',.3,1.3*r),.6,0),(tr(P+'metalLatch',.12,.8*r),.6,.11),(tr(W+'tools_08',.2,1.2*r),.45,.13)))
    put('drawKnife',tr(P+('drawKnife1' if r==1 else 'drawKnife2'),.42,1.05))
    put('unsheath',tr(KN+('Small_Knife_-_Unsheath_1' if r==1 else 'Big_Knife_-_Unsheath_2'),.7,1.1))
put('empty',tr(P+'metalLatch',.1,1.35),tr('metal_interactions__metal_button_press1',.09,1.6))
for i in (0,1,2,3): put('casing',lay(.3,(tr(K+f'impactMetal_light_00{i}',.18,2.1),.7,0),(tr(K+f'impactMetal_light_00{(i+1)%5}',.14,2.4),.4,.075),(tr(K+f'impactMetal_light_00{(i+2)%5}',.1,2.6),.2,.13)))
# footsteps
for s in ('concrete','wood','snow','grass'):
    for i in range(5):
        x=pitch(R(K+f'footstep_{s}_00{i}'),1 if s in('snow','grass') else .92)[:int(.34*SR)]
        if s=='concrete': x=mix(.2,(norm(x),.9,0),(norm(lp(R(K+f'impactSoft_medium_00{i}'),900)),.1,0)); x=hp(x,110,1)
        put('step_'+s,norm(fade(x,.05),.8))
put('land',lay(.35,(tr(K+'impactSoft_heavy_000',.3,.9),.9,0),(tr(K+'footstep_concrete_001',.12,.8),.6,0),(tr(P+'cloth3',.3,1.1),.3,.02)),lay(.35,(tr(K+'impactSoft_heavy_002',.3,.95),.9,0),(tr(K+'footstep_concrete_003',.12,.8),.6,0)))
# impacts
for i in range(3):
    put('flesh',lay(.24,(tr(K+f'impactPunch_medium_00{i}',.2,1.2),.7,0),(tr(SL+f'slime_{i+5:02d}',.16,1.5),.5,0),(tr(K+f'impactSoft_medium_00{i}',.12,1.5),.4,0)))
    put('punch',lay(.34,(tr(K+f'impactPunch_heavy_00{i}',.32,1.1),1,0),(tr(K+f'impactPunch_medium_00{i}',.2,1.5),.6,0)))
    put('smash',lay(.6,(tr(K+f'impactPunch_heavy_00{i}',.4,.8),.9,0),(tr(W+'wood_breaking_0'+str(i%2+1),.4,1.1),.4,.01),(tr(CR[i],.5,1.4),.5,0)))
    put('stab',lay(.36,(tr(P+('knifeSlice2'),.25,1.2+.1*i),.6,0),(tr(SL+f'slime_{i+1:02d}',.3,1.1),.8,.03),(tr(K+f'impactPunch_medium_00{i}',.15,1.2),.5,.02)))
    put('clang',lay(.7,(tr(M+f'metal_0{4+i}',.6,1.3),.7,0),(tr(K+f'impactMetal_heavy_00{i}',.2,1.5),.7,0)))
    put('ricochet',lay(.3,(tr(K+f'impactMetal_light_00{i}',.25,1.5),.7,0),(tr(K+f'impactMining_00{i}',.14,1.5),.5,0)))
    put('swing',tr(SW+['Swish_1','Swish_5','Classic_Swish_1'][i],.36,1.15)); put('swingH',tr(SW+['Swish_2','Swish_3','Classic_Swish_3' if 0 else 'Swish_3'][i],.6,.75+.06*i))
    put('door_open',lay(.6,(tr(f'sci-fi-sounds__doorOpen_00{i}',.5,.8,lambda x:lp(x,5200)),.4,0),(tr(W+'metal_open_01',.35,.75),.6,0),(tr(M+'metal_08',.5,.8),.5,.02)))
    put('door_shut',lay(.7,(tr(f'sci-fi-sounds__doorClose_00{i}',.4,.8,lambda x:lp(x,5200)),.35,0),(tr(W+'metal_slam_01',.4,.85),.9,.2),(tr(M+'door_close_03',.3,.7),.6,.2)))
    put('boom',lay(1.9,(norm(gun(1.9,3000,1,.13,1.2,38,1.2,.75,.9,.5,0,0,3.4)),1,0),(tr(['Explosions__Explosion1','Explosions__Explosion3','Explosions__Explosion6'][i],1.6,.8),.8,0),(tr('sci-fi-sounds__lowFrequency_explosion_00'+str(i%2),1.4,1.1),.6,0)))
    put('glass',lay(.6,(tr(K+f'impactGlass_heavy_00{i}',.4),.9,0),(tr(M+f'glass_0{i+1}',.4,1.1),.6,.03)))
    put('wood',lay(.5,(tr(K+f'impactWood_heavy_00{i}',.3),.9,0),(tr(W+f'wood_breaking_0{i%2+1}',.4),.5,.01)))
    put('bang',lay(.6,(tr(K+f'impactPlate_heavy_00{i}',.4,.8),.9,0),(tr(W+'metal_slam_01',.4,.8+.05*i),.8,0),(tr(M+'door_close_04',.3,.8),.6,0)))
    put('tinkle',tr(K+f'impactPlate_light_00{i}',.2,1.3))
# creatures: pitched down and darkened so they read as people-sized dead things
def dead(n,r=.8,f=2600,L=1.6): 
    x=pitch(R(n),r); x=lp(x,f); w=bp(noise(len(x)),300,1500)*np.convolve(abs(x),np.ones(900)/900,'same'); x=x+.6*norm(w,.35); return norm(fade(x[:int(L*SR)],.1,.03),.85)
for n,r in [(A+'monster_01',.72),(A+'monster_03',.75),(A+'monster_06',.8),(A+'grunt_01',.62),(A+'troll_02',.7),(B+'monster_13',.72),(B+'monster_17',.75),(B+'grunt_07',.62),(A+'monster_07',.8)]: put('zgroan',dead(n,r))
for n,r in [(A+'roar_02',.75),(B+'roar_04',.8),(B+'roar_06',.8),(B+'monster_19',.85),(A+'monster_04',.85)]: put('zscream',dead(n,r,4200))
for n,r in [(B+'roar_05',.5),(B+'monster_20',.55),(A+'roar_02',.45)]:
    x=dead(n,r,3000,2.4); put('bossroar',lay(len(x)/SR,(x,1,0),(dead(n,r*.7,1200,2.4),.8,0)))
for i in range(1,4): put('zbite',lay(.42,(tr(A+f'eat_0{i}',.4,.85),.8,0),(tr(SL+f'slime_{i+6:02d}',.3,1),.6,.02)))
for i in range(1,5): put('zdie',dead(B+f'die_0{i}',.75,3200))
for i in range(1,4): put('hurt',norm(lp(cut(A+f'hurt_0{i}',.45,.9),3800),.8))
for i in range(4): put('squelch',lay(.6,(tr(SL+f'slime_{[3,9,10,13][i]:02d}',.55,.85),1,0),(tr(B+f'slime_0{[4,5,8,2][i]}',.5,.8),.7,.03)))
# the rot weapon: wet burst + bubbling gas + a strangled breath, over a dull blast
for i in range(4):
    base=lp(gun(.7,2100,.8,.05,1.1,48,.9,1.0,.4,.16,0,0,2.8),1700)
    put('rot',lay(.8,(base,.62,0),(tr(SL+f'slime_{[1,4,8,10][i]:02d}',.5,.72),1,.0),(tr(A+['spit_01','spit_02','burble_01','spit_03'][i],.6,.7),.75,.015),(dead([A+'monster_02',B+'monster_08',B+'monster_11',A+'monster_05'][i],.55,1800,.7),.55,.04),(tr(B+f'slime_0{i+1}',.45,.7),.55,.16)))
    put('rotReload',lay(.5,(tr(SL+f'slime_{[2,5,6,14][i]:02d}',.45,.8),1,0),(tr(A+f'eat_0{i+1}',.35,.7),.5,.08)))
put('rotIdle',dead(A+'breath',.55,1500,1.3),dead(A+'burble_02',.6,1500,1.5))
tot=0; blob=b''; idx={}
for k,v in O.items():
    idx[k]=[]
    for x in v:
        x=np.clip(np.nan_to_num(x),-1,1); e=np.nonzero(abs(x)>.0012)[0]; x=fade(x[:min(len(x),e[-1]+200)],.012)
        f=subprocess.run(['ffmpeg','-v','error','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-c:a','libmp3lame','-b:a','96k','-f','mp3','-'],input=x.astype(np.float32).tobytes(),capture_output=True); assert f.stdout,f.stderr
        idx[k].append([len(blob),len(f.stdout)]); blob+=f.stdout; tot+=len(x)/SR
print(len(O),'names',sum(map(len,O.values())),'samples',round(tot,1),'s',len(blob)//1024,'KB')
out=sys.argv[1]
open(out,'w').write('// Baked from CC0 recordings (Kenney.nl, rubberduck, BrainBlast and others via free-sfx-library); see README\nexport const IDX = '+json.dumps(idx,separators=(',',':'))+";\nexport const DATA = '"+base64.b64encode(blob).decode()+"';\n")
import pickle; pickle.dump(O,open('O.pkl','wb'))
