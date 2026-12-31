#define NOMINMAX
#include <windows.h>
#include <wrl/client.h>
#include <mfapi.h>
#include <mfidl.h>
#include <mfreadwrite.h>
#include <vector>
#include <string>
#include <cstdio>
#include <stdexcept>
#include <fstream>
#include <algorithm>
#include <cmath>
using namespace std;
using Microsoft::WRL::ComPtr;
#define CK(expr) do { HRESULT hr=(expr); if(FAILED(hr)){fprintf(stderr, "line %d, error %08lx %s\n",__LINE__,hr,#expr);throw runtime_error("Media Foundation");}} while(0)
constexpr int hz=48000, np=4800, ch=2;
struct filter{
 double x1=0,x2=0,y1=0,y2=0;
 double go(double x,double b0,double b1,double b2,double a1,double a2){
   double y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2;
   x2=x1;x1=x;y2=y1;y1=y;return y;
 }
};
struct stats{
 filter f1[ch],f2[ch]; double peak=0, total=0, energy=0; size_t count=0; vector<double> blocks;
 void add(double v,int c){
    peak=max(peak,abs(v));total+=v*v;
    double y=f1[c].go(v,1.53512485958697,-2.69169618940638,1.19839281085285,-1.69065929318241,0.73248077421585);
    y=f2[c].go(y,1,-2,1,-1.99004745483398,0.99007225036621);
    energy+=y*y;
    if(++count%(ch*np)==0){blocks.push_back(energy/np);energy=0;}
 }
 double gated(double minlu)const{
    double s=0; int n=0;
    for(size_t j=3;j<blocks.size();++j){
      double x=(blocks[j]+blocks[j-1]+blocks[j-2]+blocks[j-3])*0.25;
      if(-0.691+10*log10(x)>=minlu){s+=x;++n;}
    }
    return -0.691+10*log10(s/n);
 }
 double lu()const{return gated(max(-70.,gated(-70)-10));}
 double pk()const{return 20*log10(peak);}
 double rms()const{return 10*log10(total/count);}
 double seconds()const{return double(count)/(hz*ch);}
};
vector<short> load(const wchar_t* path){
 ifstream in(path,ios::binary); unsigned int id,n,riff;
 auto get=[&](unsigned int& v){in.read((char*)&v,4); if(!in)throw runtime_error("truncated");};
 get(id);get(riff); if(id!=0x46464952)throw runtime_error("RIFF");
 get(id);if(id!=0x45564157)throw runtime_error("WAVE");
 bool fmt=false;
 while(in.good()){
  get(id);get(n);
  if(id==0x20746d66){
    unsigned int channel,rate,bps,align; get(channel);get(rate);get(bps);get(align);
    if(channel!=0x20001||rate!=hz||bps!=hz*4||align!=0x100004)throw runtime_error("format");
    fmt=true; n-=16;
  }
  if(id==0x61746164&&fmt&&n%4==0&&n<=riff){
    vector<short> data(n/2);in.read((char*)data.data(),n);if(!in)throw runtime_error("samples");
    return data;
  }
  in.seekg(n+(n%2),ios::cur);
 }
 throw runtime_error("no audio");
}
ComPtr<IMFMediaType> audio(bool aac){
 ComPtr<IMFMediaType> mt; CK(MFCreateMediaType(&mt));
 CK(mt->SetGUID(MF_MT_MAJOR_TYPE,MFMediaType_Audio)); CK(mt->SetGUID(MF_MT_SUBTYPE,aac?MFAudioFormat_AAC:MFAudioFormat_PCM));
 CK(mt->SetUINT32(MF_MT_AUDIO_BITS_PER_SAMPLE,16)); CK(mt->SetUINT32(MF_MT_AUDIO_NUM_CHANNELS,ch));
 CK(mt->SetUINT32(MF_MT_AUDIO_SAMPLES_PER_SECOND,hz)); CK(mt->SetUINT32(MF_MT_AUDIO_AVG_BYTES_PER_SECOND,aac?24000:4*hz));
 if(aac){
   CK(mt->SetUINT32(MF_MT_AAC_PAYLOAD_TYPE,0));
   CK(mt->SetUINT32(MF_MT_AAC_AUDIO_PROFILE_LEVEL_INDICATION,0x29));
 }else{
   CK(mt->SetUINT32(MF_MT_AUDIO_BLOCK_ALIGNMENT,4)); CK(mt->SetUINT32(MF_MT_ALL_SAMPLES_INDEPENDENT,TRUE));
 }
 return mt;
}
void encode(const wchar_t* path,const vector<short>& pcm,double db){
 ComPtr<IMFSinkWriter> w; ComPtr<IMFAttributes> attr; CK(MFCreateAttributes(&attr,3));
 CK(attr->SetUINT32(MF_SINK_WRITER_DISABLE_THROTTLING,TRUE));

 CK(MFCreateSinkWriterFromURL(path,nullptr,attr.Get(),&w));
 auto out=audio(true),in=audio(false);
 DWORD ix=0; CK(w->AddStream(out.Get(),&ix)); CK(w->SetInputMediaType(ix,in.Get(),nullptr));
 CK(w->BeginWriting());
 double scale=pow(10.0,db/20);
 auto ticks=[](size_t frames){return (frames*10000000LL+hz/2)/hz;};
 for(size_t offset=0;offset<pcm.size();){
   DWORD n=(DWORD)min<size_t>(pcm.size()-offset,2048*8);
   ComPtr<IMFMediaBuffer> b; CK(MFCreateMemoryBuffer(n*2,&b)); BYTE* bytes=nullptr;
   CK(b->Lock(&bytes,nullptr,nullptr)); auto p=(short*)bytes;
   for(DWORD k=0;k<n;++k)p[k]=(short)round(pcm[offset+k]*scale);
   CK(b->Unlock()); CK(b->SetCurrentLength(n*2));
   ComPtr<IMFSample> s; CK(MFCreateSample(&s));CK(s->AddBuffer(b.Get()));
   auto t=ticks(offset/2); CK(s->SetSampleTime(t)); CK(s->SetSampleDuration(ticks((offset+n)/2)-t));
   CK(w->WriteSample(ix,s.Get()));
   offset+=n;
 }
 CK(w->Finalize());
}
stats decode(const wchar_t* path,const vector<short>& pcm){
 ComPtr<IMFSourceReader> r; CK(MFCreateSourceReaderFromURL(path,nullptr,&r)); const DWORD st=MF_SOURCE_READER_FIRST_AUDIO_STREAM;
 ComPtr<IMFMediaType> src;CK(r->GetNativeMediaType(st,0,&src)); GUID codec{}; CK(src->GetGUID(MF_MT_SUBTYPE,&codec));
 if(codec!=MFAudioFormat_AAC||MFGetAttributeUINT32(src.Get(),MF_MT_AUDIO_SAMPLES_PER_SECOND,0)!=hz||MFGetAttributeUINT32(src.Get(),MF_MT_AUDIO_NUM_CHANNELS,0)!=ch)throw runtime_error("bad output format");
 auto in=audio(false);CK(r->SetCurrentMediaType(st,nullptr,in.Get())); stats s;
 vector<short> decoded;
 for(;;){
    DWORD flags=0; ComPtr<IMFSample> sample; LONGLONG t;
    CK(r->ReadSample(st,0,nullptr,&flags,&t,&sample));
    if(flags&MF_SOURCE_READERF_ERROR)throw runtime_error("decode");
    if(sample){
      ComPtr<IMFMediaBuffer> b;CK(sample->ConvertToContiguousBuffer(&b));DWORD len;BYTE* bytes;
      CK(b->Lock(&bytes,nullptr,&len));auto p=(short*)bytes;
      for(size_t k=0;k<len/2;++k)s.add(p[k]/32768.,k%2);
      decoded.insert(decoded.end(),p,p+len/2); CK(b->Unlock());
    }
    if(flags&MF_SOURCE_READERF_ENDOFSTREAM)break;
 }
 if(abs(s.seconds()-pcm.size()/(2.*hz))>0.2||s.peak<0.02)throw runtime_error("bad output duration or level");
 double best=-1; int lag=0;
 for(int shift=-8192;shift<=8192;shift+=2){
   double xx=0,yy=0,xy=0;
   for(size_t j=120000;j<pcm.size()-120000;j+=6302){
      double a=pcm[j],b=decoded[j+shift]; xx+=a*a;yy+=b*b;xy+=a*b;
   }
   double corr=xy/sqrt(xx*yy);
   if(corr>best){best=corr;lag=shift/2;}
 }
 printf(" corr=%.4f lag=%d ",best,lag);
 if(best<0.90)throw runtime_error("low correlation");
 return s;
}
int wmain(int argc,wchar_t** argv){
 try{
   CK(CoInitializeEx(nullptr,COINIT_MULTITHREADED));CK(MFStartup(MF_VERSION));
   auto pcm=load(argv[1]); stats a;
   for(size_t j=0;j<pcm.size();++j)a.add(pcm[j]/32768.0,j%2);
   double db=min(-16.-a.lu(),-2.-a.pk());
   printf("source %.4fs %.2fLUFS %.2fpeak %.2frms gain=%.2fdB ",a.seconds(),a.lu(),a.pk(),a.rms(),db); fflush(stdout);
   if(argc>=3){if(argc==3)encode(argv[2],pcm,db);auto b=decode(argv[2],pcm);printf("decoded %.4fs %.2fLUFS %.2fpeak %.2frms",b.seconds(),b.lu(),b.pk(),b.rms());}
   puts("");CK(MFShutdown());CoUninitialize();return 0;
 }catch(exception& e){fprintf(stderr,"%s\n",e.what());return 1;}
}
