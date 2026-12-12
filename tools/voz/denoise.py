import numpy as np,subprocess,sys
from numpy.lib.stride_tricks import sliding_window_view
SR=44100;N=2048;H=512
def read(p):
    raw=subprocess.check_output(["ffmpeg","-v","error","-i",p,"-ac","1","-ar",str(SR),"-f","f32le","-"])
    return np.frombuffer(raw,dtype=np.float32).astype(np.float64)
def write(p,x):
    subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(SR),"-ac","1","-i","-",p],input=x.astype(np.float32).tobytes(),check=True)
def denoise(x,alpha=2.2,beta=0.06,**k):
    w=np.hanning(N); pad=np.concatenate([np.zeros(N),x,np.zeros(N)])
    fr=sliding_window_view(pad,N)[::H]*w
    S=np.fft.rfft(fr,axis=1); M=np.abs(S); E=(M**2).sum(1)
    k=max(5,int(len(E)*0.12)); idx=np.argsort(E)[:k]
    Nz=np.sqrt((M[idx]**2).mean(0))            # perfil de ruído (quadros mais quietos)
    G=np.maximum(1-alpha*Nz/(M+1e-9),beta)
    # suavização no tempo e na frequência (evita "ruído musical")
    from numpy import convolve
    G=np.apply_along_axis(lambda c:np.convolve(c,np.ones(3)/3,mode="same"),0,G)
    G=np.apply_along_axis(lambda r:np.convolve(r,np.ones(5)/5,mode="same"),1,G)
    Y=np.fft.irfft(S*G,n=N,axis=1)*w
    out=np.zeros(len(pad)); norm=np.zeros(len(pad))
    for i in range(len(Y)):
        out[i*H:i*H+N]+=Y[i]; norm[i*H:i*H+N]+=w**2
    out=out/np.maximum(norm,1e-6)
    return out[N:N+len(x)],Nz
if __name__=="__main__":
    x=read(sys.argv[1]); y,Nz=denoise(x); write(sys.argv[2],y)
