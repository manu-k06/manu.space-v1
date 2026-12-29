// Offline deep-space environment. From the repository root:
// g++ -std=c++17 -O3 -fopenmp scripts/sky.cpp -o /tmp/sky
// /tmp/sky | ffmpeg -y -loglevel error -f image2pipe -i - -q:v 2 -pix_fmt yuvj444p public/deep-space.jpg
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <random>
#include <vector>
using std::abs;
using std::exp;
using std::pow;

constexpr int width = 4096, height = 2304;
struct Color {
    float r, g, b;
    Color operator*(float a) const { return {r*a, g*a, b*a}; }
    Color operator+(Color c) const { return {r+c.r, g+c.g, b+c.b}; }
    void operator+=(Color c) { *this = *this + c; }
};
std::vector<Color> light(width*height);
std::vector<float> density(width*height);

float gaussian(float x) { return exp(-x*x); }
float mix(float a, float b, float t) { return a + t*(b-a); }
float smooth(float x) { return x*x*(3-2*x); }

float hash(int x, int y) {
    uint32_t q = uint32_t(x)*0xd135f99b + uint32_t(y)*0x9e3779b9;
    q ^= q >> 16;
    q *= 0x7feb352d;
    q ^= q >> 15;
    q *= 0x846ca68b;
    q ^= q >> 16;
    return q*(2.f/4294967296.f)-1;
}
// Simplex gradient noise, resampled at a different angle at each octave.
float corner(int x, int y, float dx, float dy) {
    float k = .5f-dx*dx-dy*dy;
    if (k<=0) return 0;
    float a = hash(x,y);
    float b = hash(y+813,x);
    return k*k*k*k*(a*dx+b*dy);
}
float noise(float x, float y) {
    constexpr float F=.3660254038f,G=.2113248654f;
    float skew=(x+y)*F;
    int i=floor(x+skew), j=floor(y+skew);
    float dx=x-i+(i+j)*G, dy=y-j+(i+j)*G;
    int ix=dx>dy, iy=1-ix;
    return 93*(corner(i,j,dx,dy) + corner(i+ix,j+iy,dx-ix+G,dy-iy+G)
            + corner(i+1,j+1,dx-1+2*G,dy-1+2*G));
}
float clouds(float x, float y,int octaves,float falloff=.59f) {
    float sum=0, amplitude=1;
    for(int i=0;i<octaves;i++) {
        sum+=amplitude*noise(x,y);
        amplitude*=falloff;
        float u=x*1.63f+y*1.23f;
        y=y*1.63f-x*1.23f;
        x=u;
    }
    return sum;
}

void nebula(int px,int py) {
    float x=(px-width*.5f)/height, y=(py-height*.5f)/height;
    // A broad stellar disk with separate foreground extinction layers.
    float q=y+.435f*x;
    float u=x-.435f*y;
    float v=q+.04f*clouds(u*1.8f,q*2,6);
    float bent=u+.024f*clouds(4*u,4*v+93,6);
    float warped=v+.027f*clouds(3*u,4*v-120,6);
    float wisps=clouds(4*bent+22,8*warped,9,.66f);
    float turbulence=clouds(6*bent-90,10*warped,8,.61f);
    float coarse=clouds(2.8f*u-31,4*v+15,8,.6f);
    float fine=clouds(51*u-222,90*v,5,.7f);
    float dustLane=v+.037f*turbulence+.014f*wisps;
    float extinction=exp(-2.2f*gaussian(dustLane/.05f)-.56f*exp(.94f*wisps));
    float field=gaussian(v/.175f)+.24f*gaussian(v/.35f);
    float rim=gaussian((abs(dustLane)-.085f)/.05f);
    float gap=1-.8f*gaussian(x/.33f)*gaussian(y/.36f);
    float knot=gaussian((u+.56f)/.22f)+1.3f*gaussian((u-.59f)/.25f);
    float disk=field*exp(.75f*coarse+.62f*turbulence+.28f*fine)*extinction*(.27f+knot)*gap;
    float threads=gaussian((wisps+.37f*turbulence-.22f)/.32f);
    float hydrogen=exp(.84f*wisps+.26f*fine)*rim*field*gap*(.16f+knot);
    float strength=(.3f+threads)*exp(.56f*turbulence);
    float blue=.5f+.5f*std::tanh(1.9f*u+.7f*coarse);
    Color stellar=Color{.25,.23,.22}*(1-blue)+Color{.12,.193,.32}*blue;
    Color tint=Color{.064,.086,.15}*(1-blue)+Color{.15,.063,.055}*blue;
    Color result={.005,.007,.013};
    result+=stellar*(disk*(.65f+.33f*rim));
    result+=tint*(.20f*hydrogen*strength);
    result+=Color{.018,.025,.044}*(gap*field*exp(.56f*coarse+.34f*wisps));
    result+=Color{.01,.015,.027}*(gap*gaussian(v/.52f)*exp(.68f*wisps+.37f*turbulence));
    int p=py*width+px;
    light[p]=result;
    density[p]=disk;
}

std::mt19937 rng(78841);
float random01() {return std::generate_canonical<float,24>(rng);}
void star(float x,float y,float flux) {
    float temp=random01();
    Color color = temp<.16f ? Color{1,.72,.51} :
                  temp<.29f ? Color{1,.93,.8} :
                  temp<.56f ? Color{.91,.96,1} : Color{.69,.818,1};
    float sigma=.4f+.33f*std::sqrt(flux)+.21f*random01();
    int radius=flux>2.5f ? 90 : flux>.8f ? 26 : flux>.25f ? 8 : 3;
    for(int j=std::max(0,int(y)-radius);j<=std::min(height-1,int(y)+radius);j++)
        for(int i=std::max(0,int(x)-radius);i<=std::min(width-1,int(x)+radius);i++) {
            float a=i-x,b=j-y;
            float d=(a*a+b*b)/(sigma*sigma);
            float core=1/(1+d*.26f);
            float bloom=1/(1+d*.017f);
            float intensity=core*core*core + .029f*bloom*bloom;
            if(flux>2.5f) {
                float dx=.975f*a+.222f*b,dy=.975f*b-.222f*a;
                intensity+=.035f*(gaussian(dx/.94f)+gaussian(dy/.94f))*exp(-std::sqrt(d)*.13f);
                intensity+=.005f*exp(-d*.003f);
            }
            light[j*width+i]+=color*(flux*intensity);
        }
}
int main() {
    #pragma omp parallel for schedule(dynamic,8) num_threads(5)
    for(int j=0;j<height;j++)
        for(int i=0;i<width;i++) nebula(i,j);
    // Field stars, then optical depth-weighted stars and loose associations.
    for(int k=0;k<1150000;k++) {
        float x=random01()*width,y=random01()*height;
        bool background=k>81000;
        float densityHere=density[int(y)*width+int(x)];
        if(background && random01()>densityHere*.68f) continue;
        float brightness=std::min(6.f,.012f*pow(.0005f+random01(),-.88f));
        star(x,y,brightness*(background?.41f:1.f));
    }
    std::normal_distribution<float> normal;
    for(int k=0;k<100;k++) {
        float x=random01()*width,y=random01()*height;
        if(k>20 && density[int(y)*width+int(x)]<.32f) continue;
        float size=7+random01()*54;
        for(int i=0;i<270;i++) {
            float scale=size*pow(.15f+random01(),2.f);
            star(x+normal(rng)*scale,y+normal(rng)*scale,.012f+.24f*pow(random01(),8.f));
        }
    }
    printf("P6\n%d %d\n255\n",width,height);
    for(auto c:light) {
        float grain=normal(rng)*1.8f;
        for(float channel:{c.r,c.g,c.b}) {
            float value=255*(1-exp(-channel*1.4f))+grain;
            putchar(std::clamp(int(value+.5f),0,255));
        }
    }
}
