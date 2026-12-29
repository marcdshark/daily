import subprocess,tempfile,os,numpy as np,zxingcpp
from PIL import Image
W1906=[2,1,1,2,3,2,2,2,1,1,3,2,1,2,2,2,1,3,1,1,1,3,2,3,2,3,3,1,1,1,2]
def read(a): return [(str(b.format),b.text,str(b.position)) for b in zxingcpp.read_barcodes(Image.fromarray(a))]
def harsh(a,crf=32,w=720):
    """one second of the still as H.264, 720 wide, CRF 32, middle frame decoded"""
    with tempfile.TemporaryDirectory() as t:
        Image.fromarray(a).save(t+'/i.png')
        subprocess.run(['ffmpeg','-v','error','-y','-loop','1','-i',t+'/i.png','-t','1','-r','30','-vf',f'scale={w}:-2','-c:v','libx264','-pix_fmt','yuv420p','-crf',str(crf),t+'/o.mp4'],check=True)
        subprocess.run(['ffmpeg','-v','error','-y','-ss','0.5','-i',t+'/o.mp4','-frames:v','1',t+'/f.png'],check=True)
        return np.array(Image.open(t+'/f.png').convert('RGB'))
