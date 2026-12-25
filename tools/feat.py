import subprocess,numpy as np,glob,sys,scipy.signal as sg
from concurrent.futures import ThreadPoolExecutor
def load(f,sr=32000):
    b=subprocess.run(['ffmpeg','-v','error','-i',f,'-ac','1','-ar',str(sr),'-f','f32le','-'],capture_output=True).stdout
    return np.frombuffer(b,np.float32).copy()
def feat(f):
    x=load(f); pk=abs(x).max()+1e-9; x=x/pk
    e=np.sqrt(np.convolve(x**2,np.ones(320)/320,'same')); ip=e.argmax()/32000
    on=np.argmax(abs(x)>.1)/32000; tail=np.argmax(e[::-1]>.05*e.max()); L=len(x)/32000
    X=abs(np.fft.rfft(x))**2; fr=np.fft.rfftfreq(len(x),1/32000); c=(X*fr).sum()/X.sum()
    flat=np.exp(np.mean(np.log(X+1e-12)))/X.mean()
    lo=X[fr<200].sum()/X.sum(); hi=X[fr>3000].sum()/X.sum()
    return f"{f[4:]:62s} L{L:.2f} on{on:.3f} pk{ip:.3f} end{L-tail/32000:.2f} c{c:5.0f} flat{flat:.3f} lo{lo:.2f} hi{hi:.2f}"
if __name__=='__main__':
    fs=sorted(sum([glob.glob(g) for g in sys.argv[1:]],[]))
    with ThreadPoolExecutor(8) as ex: print('\n'.join(ex.map(feat,fs)))
