# Run inside GIMP 3: Filters > Development > Python-Fu > Python Console
#   exec(open(r"C:/workspace/LeadGen/public/brand/source/build_xcf.py").read())
import gi
gi.require_version('Gimp','3.0'); gi.require_version('Gegl','0.4')
from gi.repository import Gimp, Gio, Gegl
B="C:/workspace/LeadGen/public/brand/"; S=B+"source/"
NI=Gimp.RunMode.NONINTERACTIVE
F=lambda p: Gio.File.new_for_path(p)
def save(img,path): Gimp.file_save(NI,img,F(path),None)
def layered(out,w,h,parts,bg):
    img=Gimp.Image.new(w,h,Gimp.ImageBaseType.RGB)
    if bg:
        l=Gimp.Layer.new(img,"Background (preview only)",w,h,Gimp.ImageType.RGBA_IMAGE,100,Gimp.LayerMode.NORMAL)
        img.insert_layer(l,None,0); Gimp.context_set_foreground(Gegl.Color.new(bg)); l.fill(Gimp.FillType.FOREGROUND); l.set_visible(False)
    for name,src in parts:
        l=Gimp.file_load_layer(NI,img,F(S+src)); l.set_name(name); img.insert_layer(l,None,0)
    save(img,B+out); img.delete()
BG={"dark":"#141415","light":"#ffffff"}
for cw in ["dark","light"]:
    layered(f"leadhunter-lockup-{cw}.xcf",4180,1024,[("Ring",f"lockup-{cw}-ring.svg"),("Hot lead",f"lockup-{cw}-hot.svg"),("Sweep",f"lockup-{cw}-sweep.svg"),("Wordmark",f"lockup-{cw}-wordmark.svg")],BG[cw])
    layered(f"leadhunter-icon-{cw}.xcf",1024,1024,[("Ring",f"icon-{cw}-ring.svg"),("Hot lead",f"icon-{cw}-hot.svg"),("Sweep",f"icon-{cw}-sweep.svg")],BG[cw])
Gimp.message("LeadHunter .xcf files saved in public/brand")
print("DONE")
