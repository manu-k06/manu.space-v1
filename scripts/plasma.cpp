// From the repo root, compile with g++ -O3 -std=c++17 -fopenmp scripts/plasma.cpp -o /tmp/plasma
// /tmp/plasma | ffmpeg -y -f image2pipe -vcodec pgm -i - -frames:v 1 -pix_fmt yuvj444p -q:v 1 public/plasma.jpg
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>

namespace {
constexpr int width = 4096, height = 1024;
constexpr double tau = 6.283185307179586;

double randomValue(int column, int row, int period, int seed) {
    unsigned n = ((column % period + period) % period) * 0x9e3779b1u
        ^ unsigned(row) * 0x85ebca77u ^ unsigned(seed) * 0x27d4eb2du;
    n ^= n >> 16;
    n *= 0x7feb352du;
    n ^= n >> 15;
    n *= 0x846ca68bu;
    return double(n ^ (n >> 16)) / 4294967296.;
}

double blend(double a, double b, double t) {
    return a + (b - a) * t * t * t * (10 + t * (6 * t - 15));
}

// Signed gradient noise. Only longitude repeats, allowing distinct inner and outer gas.
double field(double x, double y, int columns, int rows, int seed) {
    x *= columns;
    y *= rows;
    const int ix = std::floor(x), iy = std::floor(y);
    const auto corner = [&](int i, int j) {
        static const double axis[] = {1,.7071,0,-.7071,-1,-.7071,0,.7071};
        const int n = int(randomValue(i,j,columns,seed) * 8);
        return axis[n] * (x-i) + axis[(n+2)%8] * (y-j);
    };
    return 2 * blend(blend(corner(ix,iy), corner(ix+1,iy), x-ix),
                     blend(corner(ix,iy+1), corner(ix+1,iy+1), x-ix), y-iy);
}

// Rotate the local flow around irregular vortex centers in stretched coordinates.
void eddy(double& x, double& y, int columns, int rows, int seed) {
    const int column = std::floor(x * columns), row = std::floor(y * rows);
    const double dx = x * columns - column - .35 - .3 * randomValue(column,row,columns,seed);
    const double dy = y * rows - row - .35 - .3 * randomValue(column,row,columns,seed+1);
    const double falloff = 1 - 8.25 * (dx*dx + dy*dy);
    if (falloff <= 0) return;
    const double spin = (randomValue(column,row,columns,seed+2)-.48)*tau*falloff*falloff;
    const double s = std::sin(spin), c = std::cos(spin);
    x += ((c-1)*dx-s*dy)/columns;
    y += ((c-1)*dy+s*dx)/rows;
}

double density(double x, double y) {
    const double broad = field(x,y,7,11,2);
    const double hot = field(x+.03*broad,y,14,39,12);
    x += .024*broad + .008*hot;
    y += .015*broad + .006*hot;

    eddy(x,y,35,29,92);
    eddy(x,y,17,13,75);
    eddy(x,y,8,7,34);

    // Differential shear, with successively finer filaments carried by the same flow.
    x += .58*y;
    y += .004*field(x,y,25,66,6) + .0016*field(x,y,51,122,23);
    const double lanes = field(x,y,16,87,8);
    const double curls = field(x,y,52,201,9);
    y += .0016*lanes + .0007*curls;
    const double wisps = field(x,y,88,376,11);
    const double strands = field(x,y,202,688,33);
    const double ridge = 1 - std::abs(2.6*field(x,y,27,154,19));
    const double heat = .42*broad + .52*hot + .49*lanes + .38*curls;
    const double detail = .25*wisps + .16*strands + .28*ridge;
    return heat + detail*(1+.28*heat) + .056*field(x,y,810,949,37);
}
}

int main() {
    std::vector<double> pixels(width*height);
    #pragma omp parallel for num_threads(3)
    for (int row=0; row<height; ++row)
        for (int col=0; col<width; ++col)
            pixels[row*width+col] = density((col+.5)/width,(row+.5)/height);

    double sum=0, sumSquares=0;
    for (double p : pixels) {
        sum += p;
        sumSquares += p*p;
    }
    const double mean = sum / pixels.size();
    const double scale = .184/std::sqrt(sumSquares/pixels.size() - mean*mean);
    std::printf("P5\n%d %d\n255\n",width,height);
    for (double p : pixels)
        std::putchar(std::lround(255*std::clamp(.5 + (p-mean)*scale,0.,1.)));
}
