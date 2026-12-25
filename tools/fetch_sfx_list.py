import csv,re,urllib.parse,sys
L='sounds/lavender-cc0-sounds/'
W=[]
def add(d,*n):
    for x in n: W.append(d+x)
K=L+'kenney_impactsounds/Audio/'; RP=L+'kenney_rpgaudio/Audio/'; SF=L+'sci-fi-sounds/Audio/'; CR=L+'80-CC0-creature-SFX/'; C2=L+'80-CC0-creature-sfx-2/'; WM=L+'100-CC0-wood-metal-SFX/'; S1=L+'100-CC0-SFX/'; S2=L+'100-cc0-sfx-2/'; SL=L+'40-cc0-water-splash-slime-sfx/'; OW=L+'Micro Pack - Organic Wooshes/'; KN=L+'Micro Pack - Kitchen Knives/'; G=L+'MMRetroArcadeSoundsPack1_0_5/Guns/ogg/'; V=L+'MMRetroArcadeSoundsPack1_0_5/Vocal/ogg/'; MI=L+'metal_interactions/'; EX=L+'MMRetroArcadeSoundsPack1_0_5/Explosions/ogg/'
for s in ['concrete','wood','snow','grass']: add(K,*[f'footstep_{s}_00{i}.ogg' for i in range(5)])
for s in ['Metal_heavy','Metal_light','Metal_medium','Punch_heavy','Punch_medium','Soft_heavy','Soft_medium','Plate_heavy','Plate_light','Glass_heavy','Glass_medium','Wood_heavy','Mining']: add(K,*[f'impact{s}_00{i}.ogg' for i in range(5)])
add(RP,'beltHandle1.ogg','beltHandle2.ogg','cloth1.ogg','cloth2.ogg','cloth3.ogg','cloth4.ogg','drawKnife1.ogg','drawKnife2.ogg','drawKnife3.ogg','knifeSlice.ogg','knifeSlice2.ogg','metalClick.ogg','metalLatch.ogg','chop.ogg','doorClose_1.ogg','doorClose_4.ogg')
add(SF,*[f'explosionCrunch_00{i}.ogg' for i in range(5)],*[f'doorOpen_00{i}.ogg' for i in range(3)],*[f'doorClose_00{i}.ogg' for i in range(3)],*[f'lowFrequency_explosion_00{i}.ogg' for i in range(2)],'slime_000.ogg')
add(CR,*[f'monster_0{i}.ogg' for i in range(1,8)],*[f'grunt_0{i}.ogg' for i in range(1,6)],*[f'troll_0{i}.ogg' for i in range(1,4)],*[f'roar_0{i}.ogg' for i in range(1,4)],*[f'eat_0{i}.ogg' for i in range(1,5)],*[f'spit_0{i}.ogg' for i in range(1,4)],'burble_01.ogg','burble_02.ogg','breath.ogg',*[f'hurt_0{i}.ogg' for i in range(1,6)])
add(C2,*[f'monster_{i:02d}.ogg' for i in range(8,21)],*[f'roar_0{i}.ogg' for i in range(4,7)],*[f'slime_0{i}.ogg' for i in range(1,9)],*[f'die_0{i}.ogg' for i in range(1,5)],*[f'attack_0{i}.ogg' for i in range(1,6)],*[f'grunt_0{i}.ogg' for i in range(6,10)],'stomp_01.ogg')
add(WM,*[f'tools_{i:02d}.ogg' for i in range(1,13)],'metal_slam_01.ogg','metal_spring_01.ogg','metal_spring_02.ogg','lock_open_01.ogg','metal_close_01.ogg','metal_open_01.ogg','wood_breaking_01.ogg','wood_breaking_02.ogg','hammer_01.ogg','hammer_02.ogg',*[f'metal_hit_0{i}.ogg' for i in range(1,6)],*[f'misc_{i:02d}.ogg' for i in range(1,18)])
add(S1,*[f'metal_{i:02d}.ogg' for i in range(1,13)],'door_close_01.ogg','door_close_02.ogg','door_close_03.ogg','door_close_04.ogg','explosion.ogg',*[f'glass_0{i}.ogg' for i in range(1,6)])
add(S2,*[f'sfx100v2_metal_0{i}.ogg' for i in range(1,7)],*[f'sfx100v2_door_0{i}.ogg' for i in range(1,6)])
add(SL,*[f'slime_{i:02d}.ogg' for i in range(1,17)],'splash_06.ogg','splash_10.ogg')
add(OW,'Classic Swish 1.wav','Classic Swish 2.wav','Swish 1.wav','Swish 2.wav','Swish 3.wav','Swish 4.wav','Swish 5.wav','Slash.wav','Gentle Swish.wav')
add(KN,'Big Knife - Tap 3.wav','Big Knife - Unsheath 2.wav','Small Knife - Unsheath 1.wav','Big Knife - Scrape 1.wav')
add(G,'Reload1.ogg','Bomb1.ogg','Bomb2.ogg','Bomb3.ogg','Bomb4.ogg',*[f'Gun{i}.ogg' for i in range(1,24)])
add(EX,*[f'Explosion{i}.ogg' for i in range(1,28)])
add(V,*[f'InhumanGrowl{i}.ogg' for i in (1,2,4,5,6)])
add(MI,'metal_button_press1.wav','metal_interaction1.wav','metal_interaction2.wav')
have={r['path'] for r in csv.DictReader(open('cat.csv'))}
W=[w for w in W if w in have or print('miss',w,file=sys.stderr)]
for w in W: print('url="https://raw.githubusercontent.com/Robj1925/free-sfx-library/HEAD/%s"\noutput="raw/%s"'%(urllib.parse.quote(w), w.split('/')[-3 if '/Audio/' in w or '/ogg/' in w else -2].replace(' ','_')+'__'+w.split('/')[-1].replace(' ','_')))
