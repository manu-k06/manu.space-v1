"""Render the scroll film from the repository root with Blender 4.3.

blender -b --factory-startup --python-exit-code 1 --python scripts/render_flight.py -- /tmp/flight 0 179
ffmpeg -framerate 30 -i /tmp/flight/%04d.png -an -pix_fmt yuv420p -c:v libx264 -preset fast -crf 21 -g 5 -bf 0 -tune fastdecode -movflags +faststart public/flight.mp4
"""
from pathlib import Path
import math
import sys

import bpy
import numpy as np

folder, first, last = sys.argv[sys.argv.index('--') + 1:]
folder = Path(folder).resolve()
folder.mkdir(exist_ok=True, parents=True)
TOTAL = 180
TAU = math.tau
RINGS, SEGMENTS = 96, 512
critical = math.sqrt(27) / 2
radii = np.geomspace(2.24, 24, RINGS)
rng = np.random.default_rng(41)


def transfer():
    """Integrate light paths in Schwarzschild units, then invert for mesh radii."""
    impact = np.linspace(.001, 26, 16384)
    u = np.zeros_like(impact)
    velocity = 1 / impact
    step = math.pi / 512
    result = []
    for _ in range(1537):
        result.append(np.interp(-1/radii, -u, impact))
        u += step * velocity
        captured = u >= 1
        velocity += step * u * (1.5*u - 1)
        velocity[captured] = 0
        u[captured] = 1
        u[u < -1] = -1
        velocity[u <= -1] = 0
    return np.array(result)


def noise(x, y, nx, ny):
    lattice = rng.standard_normal((ny, nx)).astype('f')
    x, y = x * nx, y * ny
    i, j = np.floor(x).astype(int), np.floor(y).astype(int)
    a, b = x - i, y - j
    a, b = a*a*(3-2*a), b*b*(3-2*b)
    lo = (1-a)*lattice[j % ny, i % nx] + a*lattice[j % ny, (i+1) % nx]
    hi = (1-a)*lattice[(j+1) % ny, i % nx] + a*lattice[(j+1) % ny, (i+1) % nx]
    return lo*(1-b)+hi*b


def gas_map():
    width, height = 2048, 1024
    x = np.arange(width, dtype='f')[None,:]/width
    y = (np.arange(height, dtype='f')[:,None]+.5)/height
    radius = 2.24 * (24/2.24)**y
    x = x + y*.83
    cloud = noise(x,y,9,21)
    warp = y + .009*cloud + .003*noise(x,y,18,62)
    lanes = .27*cloud + .3*noise(x,warp,23,115) + .27*noise(x,warp,47,310)
    lanes += .21*noise(x,warp,103,740) + .15*noise(x,warp,270,1010)
    lanes += .23*noise(x,y,2,240) + .13*noise(x,y,5,720)
    heat = np.clip((radius-2.24)/.65,0,1) * np.clip((24-radius)/10,0,1)
    flux = 2.1*heat*(3.5/radius)**1.95 * np.exp(lanes)
    pixels = np.ones((height,width,4),dtype='f')
    pixels[:,:,0] = flux*(.52+.53*np.exp(-.15*(radius-3)))
    pixels[:,:,1] = flux*(.69+.31*np.exp(-.16*(radius-3)))
    pixels[:,:,2] = flux*(1.1-.18*np.exp(-.21*(radius-3)))
    image = bpy.data.images.new('Sheared plasma',width,height,float_buffer=True)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    return image


def material(image, power):
    mat = bpy.data.materials.new('Ionized gas')
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    nodes.clear()
    link = mat.node_tree.links.new
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    emission = nodes.new('ShaderNodeEmission')
    emission.inputs['Strength'].default_value = power
    link(tex.outputs[0],emission.inputs[0])
    transparent = nodes.new('ShaderNodeBsdfTransparent')
    add = nodes.new('ShaderNodeAddShader')
    link(emission.outputs[0],add.inputs[0])
    link(transparent.outputs[0],add.inputs[1])
    link(add.outputs[0],nodes.new('ShaderNodeOutputMaterial').inputs[0])
    return mat


def make_disk(layer, image):
    mesh = bpy.data.meshes.new('Lensed disk')
    base = np.arange((RINGS-1)*(SEGMENTS+1)).reshape(RINGS-1,-1)[:,:-1].ravel()
    faces = np.stack([base,base+1,base+SEGMENTS+2,base+SEGMENTS+1],axis=1)
    mesh.from_pydata([(0,0,0)]*(RINGS*(SEGMENTS+1)),[],faces.tolist())
    mesh.uv_layers.new()
    obj = bpy.data.objects.new(['Primary disk','Secondary image','Photon ring'][layer],mesh)
    scene.collection.objects.link(obj)
    mesh.materials.append(material(image,[1,.67,.55][layer]))
    return mesh, faces.ravel()


def update_disk(layer, mesh, corners, tilt, t):
    # Sample more densely near the two optical axes, where lensing is strongest.
    a = np.linspace(0,TAU,SEGMENTS+1)
    beta = a - .415*np.sin(2*a)
    x = np.sin(beta)
    y = -np.cos(beta)*math.sin(tilt)
    z = np.cos(beta)*math.cos(tilt)
    angle = np.arccos(z)
    phi = [angle,TAU-angle,TAU+angle][layer]*512/math.pi
    row = phi.astype(int)
    b = (table[row] + (table[row+1]-table[row])*(phi-row)[:,None]).T
    projection = b / np.hypot(x,y) * (-1)**layer
    coords = np.stack([projection*x, projection*y, radii[:,None]*z-layer*50],axis=-1)
    mesh.vertices.foreach_set('co',coords.astype('f').ravel())
    turn = (3/radii[:,None])**1.5 * t * 1.2
    longitude = beta/TAU + turn
    latitude = np.broadcast_to(np.linspace(.0005,.9995,RINGS)[:,None],longitude.shape)
    uv = np.stack([longitude,latitude],axis=-1).reshape(-1,2)
    mesh.uv_layers.active.data.foreach_set('uv',uv[corners].astype('f').ravel())
    mesh.update()


def smooth(x):
    x = min(1,max(0,x))
    return x*x*(3-2*x)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 1
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 0
scene.cycles.transparent_max_bounces = 8
scene.render.use_persistent_data = True
scene.render.dither_intensity = 0
scene.cycles.filter_width = .75
scene.render.resolution_x = 1440
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.compression = 8
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.world = bpy.data.worlds.new('Vacuum')
scene.world.color = (0,0,0)
camera = bpy.data.objects.new('Dive',bpy.data.cameras.new('Lens'))
scene.collection.objects.link(camera)
scene.camera = camera
camera.data.type = 'ORTHO'
camera.location.z = 100
camera.data.clip_end = 300
scene.use_nodes = True
nodes = scene.node_tree.nodes
nodes.clear()
render = nodes.new('CompositorNodeRLayers')
glare = nodes.new('CompositorNodeGlare')
glare.glare_type = 'FOG_GLOW'
glare.quality = 'MEDIUM'
glare.size = 8
glare.threshold = .7
scene.node_tree.links.new(render.outputs[0],glare.inputs[0])
scene.node_tree.links.new(glare.outputs[0],nodes.new('CompositorNodeComposite').inputs[0])

table = transfer()
texture = gas_map()
disks = [make_disk(layer,texture) for layer in range(3)]
for index in range(int(first),int(last)+1):
    t = index / (TOTAL-1)
    bank = smooth((t-.24)/.52)
    approach = smooth(t/.84)
    plunge = max(0,(t-.65)/.35)
    arc = math.sin(math.pi*approach)
    tilt = .026 + .062*arc + .009*bank
    for layer,(mesh,corners) in enumerate(disks):
        update_disk(layer,mesh,corners,tilt,t)
    size = (.031+.207*approach)*math.exp(2.85*plunge**2.4)
    camera.data.ortho_scale = critical*1.6/size
    camera.rotation_euler.z = -.14-.22*arc+.27*bank+1.07*plunge**3
    camera.location.y = critical*.49*plunge**2
    camera.data.shift_x = -.075*arc+.035*math.sin(math.pi*bank)
    camera.data.shift_y = .07*arc
    scene.render.filepath = str(folder / f'{index:04}.png')
    bpy.ops.render.render(write_still=True)
