"""Read the supported ASAR format and repack an independent copy."""

import hashlib
import json
import shutil
import struct


def digest(b):return hashlib.sha256(b).hexdigest()
def require(ok,reason):
 if not ok:raise RuntimeError(reason)
def flatten(tree,prefix=''):
    for key,v in tree['files'].items():
        if 'files' in v:yield from flatten(v,prefix+key+'/')
        else:yield prefix+key,v
def archive(p):
    with p.open('rb') as f:
        a,b,c,n=struct.unpack('<4I',f.read(16))
        require(a==4 and b==c+4 and 0<=b-8-n<=3 and n<16000000,'header')
        tree=json.loads(f.read(n))
    return tree,b+8,dict(flatten(tree))
def integrity(data,bs):
    return dict(algorithm='SHA256',hash=digest(data),blockSize=bs,blocks=[digest(data[i:i+bs]) for i in range(0,len(data),bs)] or [digest(b'')])
def read(p,start,v):
    with p.open('rb') as f:
        f.seek(start+int(v['offset']))
        b=f.read(v['size'])
    require(len(b)==v['size'] and integrity(b,v['integrity']['blockSize'])==v['integrity'],'integrity')
    return b
def pack(p,out,changed):
    tree,start,paths=archive(p)
    pos=p.stat().st_size-start
    for k,v in changed.items():
        n=paths[k]
        n.update(size=len(v),offset=str(pos),integrity=integrity(v,n['integrity']['blockSize']))
        pos+=len(v)
    data=json.dumps(tree,separators=(',',':'),ensure_ascii=False).encode()
    pad=(-len(data))%4
    with out.open('xb') as f,p.open('rb') as org:
        f.write(struct.pack('<4I',4,len(data)+pad+8,len(data)+pad+4,len(data))+data+bytes(pad))
        org.seek(start)
        shutil.copyfileobj(org,f)
        for v in changed.values():f.write(v)
    t,off,after=archive(out)
    _,_,before=archive(p)
    require(t==tree and after.keys()==before.keys() and {k for k in before if before[k]!=after[k]}==set(changed),'unexpected changes')
    with out.open('rb') as f,p.open('rb') as org:
        f.seek(off);org.seek(start)
        while buf:=org.read(1024*1024):require(f.read(len(buf))==buf,'payload mismatch')
    for k,v in changed.items():require(read(out,off,after[k])==v,'readback '+k)
