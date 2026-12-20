"""Pack the original ISS model without changing any geometry or RGBA pixels.

Run with Python 3 and Pillow from the repository root after changing station.glb.
"""
import gzip
import io
import json
import struct
from pathlib import Path

from PIL import Image


def unpack(data):
    magic, version, length, size, kind = struct.unpack_from('<4sIII4s', data)
    assert (magic, version, length, kind) == (b'glTF', 2, len(data), b'JSON')
    model = json.loads(data[20:20 + size])
    payload = data[28 + size:]
    views = []
    for view in model['bufferViews']:
        start = view.get('byteOffset', 0)
        views.append(payload[start:start + view['byteLength']])
    return model, views


def chunk(kind, data, padding):
    data += padding * (-len(data) % 4)
    return struct.pack('<I4s', len(data), kind) + data


def pack(original):
    model, views = unpack(original)
    # Keep every texture and material binding, sharing only identical image bytes.
    images = {image['bufferView'] for image in model['images']}
    for image in model['images']:
        image['mimeType'] = 'image/webp'
    for texture in model['textures']:
        texture['extensions'] = {'EXT_texture_webp': {'source': texture.pop('source')}}
    model['extensionsUsed'] = model['extensionsRequired'] = ['EXT_texture_webp']
    payload = bytearray()
    offsets = {}
    for i, (view, data) in enumerate(zip(model['bufferViews'], views)):
        if i in images and data in offsets:
            view['byteOffset'], view['byteLength'] = offsets[data]
            continue
        if i in images:
            buf = io.BytesIO()
            Image.open(io.BytesIO(data)).save(buf, 'WEBP', lossless=True, exact=True, method=6)
            offsets[data] = (len(payload), buf.tell())
            data = buf.getvalue()
        view.update(byteOffset=len(payload), byteLength=len(data))
        payload.extend(data)
        payload.extend(bytes(-len(payload) % 4))
    model['buffers'][0]['byteLength'] = len(payload)
    body = chunk(b'JSON', json.dumps(model, separators=(',', ':')).encode(), b' ')
    body += chunk(b'BIN\0', bytes(payload), b'\0')
    return gzip.compress(struct.pack('<4sII', b'glTF', 2, len(body) + 12) + body, mtime=0)


def verify(original, packed):
    before, src = unpack(original)
    after, dst = unpack(gzip.decompress(packed))
    for key in ('nodes', 'meshes', 'accessors', 'materials', 'scenes', 'samplers'):
        assert before.get(key) == after.get(key), key
    assert len(src) == len(dst)
    images = {image['bufferView'] for image in before['images']}
    for i, (a, b) in enumerate(zip(src, dst)):
        if i in images:
            x, y = [Image.open(io.BytesIO(data)).convert('RGBA') for data in (a, b)]
            assert x.size == y.size and x.tobytes() == y.tobytes(), i
        else:
            assert a == b, i
    print(f'{len(images)} identical RGBA images, {len(src)-len(images)} unchanged binary views.')
    print(f'{len(original)} -> {len(packed)} bytes.')


if __name__ == '__main__':
    source = Path('public/station.glb').read_bytes()
    result = pack(source)
    verify(source, result)
    Path('src/station.bin').write_bytes(result)
