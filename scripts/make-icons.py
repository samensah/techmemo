"""Render the native techBible book mark as PNG for phone install icons (stdlib only)."""
import math
from pathlib import Path
import struct
import zlib

ROOT = Path(__file__).resolve().parent.parent / 'assets'
BOOK = [(43,49),(62,46),(80,50),(96,59),(112,50),(130,46),(149,49),(149,140),(130,138),(112,142),(96,150),(80,142),(62,138),(43,140),(43,49)]
LINES = list(zip(BOOK, BOOK[1:])) + [((96,59),(96,150)),((120,71),(120,102)),((108,83),(132,83))]


def distance(x, y, a, b):
    dx, dy = b[0]-a[0], b[1]-a[1]
    t = max(0, min(1, ((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)))
    return math.hypot(x-a[0]-t*dx, y-a[1]-t*dy)


def chunk(kind, data):
    return struct.pack('!I', len(data))+kind+data+struct.pack('!I', zlib.crc32(kind+data)&0xffffffff)


def render(size):
    pixels=bytearray()
    for row in range(size):
        pixels.append(0)
        for col in range(size):
            x,y=(col+.5)*192/size,(row+.5)*192/size
            dx,dy=max(44-x,0,x-148),max(44-y,0,y-148)
            alpha=255 if dx*dx+dy*dy<=44*44 else 0
            gold=any(distance(x,y,a,b)<4 for a,b in LINES)
            pixels.extend((228,189,120,alpha) if gold else (22,45,41,alpha))
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',size,size,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(pixels,9))+chunk(b'IEND',b'')


if __name__=='__main__':
    for size in [180,192,512]:
        (ROOT/f'icon-{size}.png').write_bytes(render(size))
