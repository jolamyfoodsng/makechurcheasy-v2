import re
INK="#151515"
def m(x,y,w,expr="happy",flip=False):
    h=w*420/300
    face={
     "happy":'<path d="M118 268 Q150 306 182 268" stroke="#fff" stroke-width="11" fill="none" stroke-linecap="round"/>',
     "worried":'<path d="M122 288 Q150 258 178 288" stroke="#fff" stroke-width="11" fill="none" stroke-linecap="round"/><path d="M236 150 q-16 26 0 36 q16 -10 0 -36z" fill="#9AD8FF" stroke="#151515" stroke-width="5"/>',
     "cool":'<path d="M118 268 Q150 300 182 268" stroke="#fff" stroke-width="11" fill="none" stroke-linecap="round"/>'}[expr]
    eyes=('<rect x="78" y="212" width="66" height="40" rx="10" fill="#151515"/><rect x="156" y="212" width="66" height="40" rx="10" fill="#151515"/><rect x="140" y="222" width="20" height="8" fill="#151515"/>'
          if expr=="cool" else
          '<circle cx="110" cy="232" r="23" fill="#fff"/><circle cx="190" cy="232" r="23" fill="#fff"/><circle cx="113" cy="235" r="11" fill="#151515"/><circle cx="193" cy="235" r="11" fill="#151515"/><circle cx="117" cy="230" r="4" fill="#fff"/><circle cx="197" cy="230" r="4" fill="#fff"/>')
    t='transform="translate(300 0) scale(-1 1)"' if flip else ''
    return f'''<div class="ill" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px"><svg viewBox="0 0 300 420"><g {t}>
<g stroke="#151515" stroke-width="12" stroke-linecap="round" fill="none"><path d="M112 330 V388"/><path d="M188 330 V388"/><path d="M52 250 Q8 262 6 205"/><path d="M248 250 Q292 262 294 205"/></g>
<ellipse cx="100" cy="396" rx="30" ry="14" fill="#151515"/><ellipse cx="200" cy="396" rx="30" ry="14" fill="#151515"/>
<circle cx="6" cy="198" r="17" fill="#fff" stroke="#151515" stroke-width="8"/><circle cx="294" cy="198" r="17" fill="#fff" stroke="#151515" stroke-width="8"/>
<path d="M50 332 V172 L150 94 L250 172 V332 Z" fill="#0040E8" stroke="#151515" stroke-width="10" stroke-linejoin="round"/>
<path d="M142 22 H158 V44 H182 V60 H158 V102 H142 V60 H118 V44 H142 Z" fill="#fff" stroke="#151515" stroke-width="7" stroke-linejoin="round"/>
{eyes}<circle cx="78" cy="268" r="15" fill="#FF9EB5"/><circle cx="222" cy="268" r="15" fill="#FF9EB5"/>{face}
</g></svg></div>'''
def im(src,x,y,w,ratio):
    return f'<div class="ill" style="left:{x}px;top:{y}px;width:{w}px;height:{int(w*ratio)}px"><img src="art/{src}" alt="" style="width:100%;height:100%;display:block"></div>'
def tick(): return '<svg width="44" height="44" viewBox="0 0 44 44" style="flex:none"><path d="M6 24 L18 35 L38 8" stroke="#fff" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
def xmark(): return '<svg width="44" height="44" viewBox="0 0 44 44" style="flex:none"><path d="M10 10 L34 34 M34 10 L10 34" stroke="#151515" stroke-width="8" stroke-linecap="round"/></svg>'
def head(n,fg):
    return f'<div class="abs" style="left:60px;top:58px;font-size:30px;font-weight:700;color:{fg}">@makechurcheazy</div><div class="abs" style="right:60px;top:58px;font-size:30px;font-weight:700;color:{fg}">{n}/8</div>'
def foot(fg,last=False):
    s='' if last else f'<div class="swipe" style="color:{fg}">Swipe →</div>'
    return f'<div class="foot-logo"><img src="logo.png" alt=""></div><div class="foot-url" style="color:{fg}">makechurcheazy.com</div>{s}'
def slide(n,name,bg,fg,body,last=False,cap=''):
    return f'<figure style="margin:0"><div class="cell"><div class="slide" data-name="{n:02d}-{name}" style="background:{bg}">{head(n,fg)}{body}{foot(fg,last)}</div></div><figcaption class="cap">{n}. {cap}</figcaption></figure>'
def H(txt,x,y,w,size,fg,align='left'): return f'<h2 class="h abs" style="left:{x}px;top:{y}px;width:{w}px;font-size:{size}px;color:{fg};text-align:{align}">{txt}</h2>'
def P(txt,x,y,w,size,fg,wt=500,align='left'): return f'<p class="p abs" style="left:{x}px;top:{y}px;width:{w}px;font-size:{size}px;color:{fg};font-weight:{wt};text-align:{align}">{txt}</p>'
def win(x,y,rot,bar,label,icon):
    return f'<g transform="rotate({rot} {x+150} {y+120})"><rect x="{x}" y="{y}" width="300" height="240" fill="#fff" stroke="{INK}" stroke-width="8"/><rect x="{x}" y="{y}" width="300" height="48" fill="{bar}" stroke="{INK}" stroke-width="8"/><circle cx="{x+26}" cy="{y+24}" r="8" fill="#fff"/><circle cx="{x+52}" cy="{y+24}" r="8" fill="#fff"/>{icon(x,y)}<text x="{x+150}" y="{y+215}" text-anchor="middle" font-family="Bowlby One, Arial Black, sans-serif" font-size="34" fill="{INK}">{label}</text></g>'
note=lambda x,y:f'<g fill="{INK}"><ellipse cx="{x+120}" cy="{y+150}" rx="26" ry="19"/><ellipse cx="{x+190}" cy="{y+130}" rx="26" ry="19"/><rect x="{x+137}" y="{y+80}" width="9" height="70"/><rect x="{x+207}" y="{y+60}" width="9" height="70"/><rect x="{x+137}" y="{y+76}" width="79" height="14"/></g>'
book=lambda x,y:f'<g><rect x="{x+90}" y="{y+70}" width="120" height="90" fill="#FFD7A0" stroke="{INK}" stroke-width="7"/><path d="M{x+150} {y+70} V{y+160}" stroke="{INK}" stroke-width="7"/><path d="M{x+150} {y+88} h-0 v0" /></g>'
timer=lambda x,y:f'<g><circle cx="{x+150}" cy="{y+120}" r="52" fill="#fff" stroke="{INK}" stroke-width="8"/><path d="M{x+150} {y+120} V{y+88} M{x+150} {y+120} L{x+172} {y+134}" stroke="{INK}" stroke-width="8" stroke-linecap="round"/></g>'
from PIL import Image
R=lambda f:(lambda i:i[1]/i[0])(Image.open('art/'+f).size)
PANIC_R=R('eazy-panic.png');WAVE_R=R('eazy-wave.png');HAPPY_R=R('eazy-happy.png')
S=[]
# 1 hook
clock=f'''<div class="ill" style="left:520px;top:150px;width:500px;height:500px"><svg viewBox="0 0 500 500">
<g stroke="{INK}" stroke-width="12" stroke-linecap="round"><path d="M150 440 L120 490"/><path d="M350 440 L380 490"/></g>
<circle cx="130" cy="90" r="48" fill="#E63B2E" stroke="{INK}" stroke-width="12"/><circle cx="370" cy="90" r="48" fill="#E63B2E" stroke="{INK}" stroke-width="12"/>
<circle cx="250" cy="270" r="200" fill="#fff" stroke="{INK}" stroke-width="18"/>
<path d="M250 98 V122 M250 418 V442 M78 270 H102 M398 270 H422" stroke="{INK}" stroke-width="14" stroke-linecap="round"/>
<path d="M250 270 L172 224" stroke="{INK}" stroke-width="20" stroke-linecap="round"/><path d="M250 270 L228 150" stroke="{INK}" stroke-width="14" stroke-linecap="round"/><circle cx="250" cy="270" r="16" fill="#E63B2E"/>
<g stroke="{INK}" stroke-width="10" stroke-linecap="round"><path d="M20 120 L-0 100"/><path d="M18 200 L-4 200"/><path d="M480 120 L500 100"/><path d="M482 200 L504 200"/></g></svg></div>'''
wins=f'<div class="ill" style="left:60px;top:800px;width:960px;height:280px"><svg viewBox="0 0 960 300">{win(20,30,-5,"#FF7A1A","Songs",note)}{win(330,10,3,"#0040E8","Verses",book)}{win(640,35,-3,"#00A859","Timer",timer)}</svg></div>'
S.append(slide(1,"hook","#D97706",INK,
  f'<div class="h abs" style="left:46px;top:90px;font-size:470px;line-height:1;color:{INK}">2</div>'+H("minutes",400,170,640,124,INK)+H("to service.",400,320,640,84,INK)+
  im("eazy-panic.png",90,545,880,PANIC_R)+
  P("Your songs, verses and countdown are in 3 different apps.",60,1100,960,44,INK,700),cap="Hook: 2 minutes"))
# 2 meet
S.append(slide(2,"meet-eazy","#6D28D9","#FFFFFF",
  H("Meet Eazy.",60,130,960,128,"#FFFFFF")+
  f'<div class="ill" style="left:60px;top:370px;width:600px;height:220px"><svg viewBox="0 0 600 220"><path d="M20 20 H560 V150 H460 L520 210 L380 150 H20 Z" fill="#fff" stroke="{INK}" stroke-width="8" stroke-linejoin="round"/><text x="50" y="76" font-family="Bowlby One, Arial Black, sans-serif" font-size="52" fill="{INK}">&quot;I don&#39;t do</text><text x="50" y="132" font-family="Bowlby One, Arial Black, sans-serif" font-size="52" fill="{INK}">panic.&quot;</text></svg></div>'+
  H("Your Sunday co-pilot.",60,680,520,60,"#FFFFFF")+
  P("Songs, Bible verses, lower thirds and countdowns. All in one app.",60,880,520,40,"#FFFFFF",500)+im("eazy-wave.png",540,660,500,WAVE_R),cap="Meet Eazy"))
# 3 one app
rows=[("Songs and lyrics",1),("Bible verses",1),("Lower thirds",1),("Countdowns",1),("Extra laptops",0),("Cable maze",0),("Sunday panic",0)]
lst=''.join(f'<div style="display:flex;gap:24px;align-items:center;height:78px;font-size:48px;font-weight:700;color:#fff">{tick() if o else xmark()}<span>{t}</span></div>' for t,o in rows)
lap=f'''<div class="ill" style="left:60px;top:880px;width:420px;height:300px"><svg viewBox="0 0 420 300"><rect x="30" y="10" width="360" height="230" fill="#fff" stroke="{INK}" stroke-width="10"/><rect x="52" y="32" width="316" height="186" fill="#0040E8"/><rect x="52" y="32" width="316" height="34" fill="{INK}"/><rect x="72" y="90" width="130" height="16" fill="#fff"/><rect x="72" y="122" width="190" height="16" fill="#fff"/><rect x="72" y="154" width="100" height="16" fill="#fff"/><rect x="280" y="90" width="68" height="80" fill="#FFD21F"/><path d="M0 240 H420 L400 280 H20 Z" fill="#fff" stroke="{INK}" stroke-width="10" stroke-linejoin="round"/></svg></div>'''
S.append(slide(3,"one-app","#15803D","#FFFFFF",
  H("Just one app.",60,130,960,128,"#FFFFFF")+P("That's the whole setup.",60,420,500,50,"#FFFFFF",700)+
  f'<div class="abs" style="left:520px;top:300px;width:500px">{lst}</div>'+lap+im("eazy-happy.png",660,890,260,HAPPY_R),cap="One app list"))
# 4 OBS
scr=f'''<div class="ill" style="left:60px;top:430px;width:960px;height:640px"><svg viewBox="0 0 960 640">
<rect x="0" y="0" width="960" height="560" fill="#fff" stroke="{INK}" stroke-width="10"/>
<rect x="30" y="30" width="900" height="500" fill="#2F6FE0"/>
<path d="M30 400 L250 230 L470 400 Z M470 400 L660 270 L930 400 Z" fill="#1B3FA8"/><rect x="30" y="400" width="900" height="130" fill="#1B3FA8"/>
<path d="M470 120 V230 M425 160 H515" stroke="#fff" stroke-width="22" stroke-linecap="round"/>
<rect x="30" y="400" width="640" height="130" fill="#fff"/><rect x="30" y="400" width="14" height="130" fill="#FF7A1A"/>
<text x="76" y="454" font-family="Familjen Grotesk, Arial, sans-serif" font-weight="700" font-size="30" fill="{INK}">John 3:16</text>
<text x="76" y="504" font-family="Bowlby One, Arial Black, sans-serif" font-size="40" fill="{INK}">For God so loved the world</text>
<rect x="760" y="52" width="150" height="52" fill="{INK}"/><circle cx="790" cy="78" r="12" fill="#FF3B30"/><text x="812" y="89" font-family="Bowlby One, Arial Black, sans-serif" font-size="30" fill="#fff">LIVE</text>
</svg></div>'''
S.append(slide(4,"obs","#18181B","#FFFFFF",
  H("Live in OBS.",60,130,960,128,"#FFFFFF")+P("Send verses and lyrics straight to your stream.",60,300,900,46,"#FFFFFF",700)+scr+
  P("One click. No second laptop.",60,1110,700,42,"#FFFFFF",500),cap="OBS"))
# 5 maths
card=f'''<div class="abs" style="left:60px;top:300px;width:700px;height:720px;background:#fff;box-sizing:border-box;padding:48px;color:{INK};font-size:50px;font-weight:700;line-height:1.5">
Songs<br>+ Bible verses<br>+ Lower thirds<br>+ Countdowns<div style="border-top:8px solid {INK};margin:24px 0 16px"></div><span class="h" style="font-size:76px">= 1 app</span></div>'''
S.append(slide(5,"the-maths","#0F766E","#FFFFFF",
  H("The maths.",60,130,960,128,"#FFFFFF")+card+im("eazy-happy.png",720,520,340,HAPPY_R)+P("Four jobs. Zero extra laptops.",60,1090,960,52,"#FFFFFF",700),cap="The maths"))
# 6 before after
def pan(x,bg,fg,title,txt,ico): 
    return f'<div class="abs" style="left:{x}px;top:310px;width:460px;height:720px;background:{bg};box-sizing:border-box;padding:36px;color:{fg}">{ico}<div class="h" style="font-size:60px;margin:28px 0 16px">{title}</div><div style="font-size:42px;line-height:1.3;font-weight:500">{txt}</div></div>'
ico_b=f'<svg width="388" height="240" viewBox="0 0 388 240"><g stroke="{INK}" stroke-width="8"><rect x="10" y="40" width="200" height="150" fill="#fff" transform="rotate(-6 110 115)"/><rect x="100" y="20" width="200" height="150" fill="#FFD7A0" transform="rotate(4 200 95)"/><rect x="170" y="70" width="200" height="150" fill="#fff" transform="rotate(-3 270 145)"/></g><circle cx="340" cy="60" r="34" fill="#E63B2E" stroke="{INK}" stroke-width="8"/><text x="340" y="75" text-anchor="middle" font-family="Bowlby One, Arial Black, sans-serif" font-size="44" fill="#fff">!</text></svg>'
ico_a=f'<svg width="388" height="240" viewBox="0 0 388 240"><rect x="40" y="20" width="308" height="200" fill="#fff" stroke="{INK}" stroke-width="8"/><rect x="40" y="20" width="308" height="44" fill="#0040E8" stroke="{INK}" stroke-width="8"/><rect x="70" y="100" width="150" height="16" fill="{INK}"/><rect x="70" y="136" width="200" height="16" fill="{INK}"/><circle cx="318" cy="190" r="34" fill="#00A859" stroke="{INK}" stroke-width="8"/><path d="M302 190 L314 202 L336 176" stroke="#fff" stroke-width="9" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>'
S.append(slide(6,"before-after","#0067C0","#FFFFFF",
  H("Before vs after.",60,130,960,110,"#FFFFFF")+pan(60,"#18181B","#FFFFFF","Before","Three apps. Tab hunting. Sunday panic.",ico_b)+pan(560,"#FFFFFF",INK,"After","One app. Everything ready. Calm.",ico_a)+
  P("Same service. Way less stress.",60,1080,960,46,"#FFFFFF",700),cap="Before / after"))
# 7 steps
steps=[("1","Add your songs"),("2","Connect OBS"),("3","Go live")]
st=''.join(f'<div style="display:flex;gap:36px;align-items:center;height:170px"><span class="h" style="font-size:150px;width:110px;text-align:center">{a}</span><span style="font-size:54px;font-weight:700">{b}</span></div>' for a,b in steps)
S.append(slide(7,"steps","#F3F3F3",INK,
  H("Ready before the first hymn.",60,130,960,100,INK)+f'<div class="abs" style="left:60px;top:430px;width:700px;color:{INK}">{st}</div>'+
  P("Set up once. Ready every Sunday.",60,1000,520,44,INK,700)+im("eazy-wave.png",650,790,380,WAVE_R),cap="Steps"))
# 8 close
S.append(slide(8,"close","#18181B","#FFFFFF",
  H("Make church eazy.",60,130,960,128,"#FFFFFF")+P("Songs, verses, lower thirds and countdowns. One app.",60,470,520,44,"#FFFFFF",500)+
  f'<div class="abs" style="left:60px;top:680px;width:560px;height:100px;background:#0067C0;display:flex;align-items:center;justify-content:center"><span class="h" style="font-size:42px;color:#FFFFFF">makechurcheazy.com</span></div>'+
  f'<div class="abs" style="left:60px;top:900px;width:150px;height:150px"><img src="logo.png" alt="Make Church Eazy logo" style="width:100%;height:100%;display:block"></div>'+
  H("Make Church<br>Eazy",240,918,420,60,"#FFFFFF")+im("eazy-wave.png",650,620,380,WAVE_R),last=True,cap="Close"))
tpl=open('/Users/pc/Desktop/Code/makechurcheasy/desktop/promo/carousel/template.html').read()
open('/Users/pc/Desktop/Code/makechurcheasy/desktop/promo/carousel/carousel.html','w').write(tpl.replace('<!--SLIDES-->','\n'.join(S)))
# contrast
def L(h):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)];c=[x/12.92 if x<=.03928 else((x+.055)/1.055)**2.4 for x in c];return .2126*c[0]+.7152*c[1]+.0722*c[2]
def r(a,b):
    x,y=sorted([L(a),L(b)],reverse=True);return round((x+.05)/(y+.05),1)
for g,t in [("#D97706",INK),("#6D28D9","#FFFFFF"),("#15803D","#FFFFFF"),("#0F766E","#FFFFFF"),("#0067C0","#FFFFFF"),("#F3F3F3",INK),("#0067C0","#FFFFFF")]: print(g,t,r(g,t[:7] if len(t)>4 else "#FFFFFF"))
