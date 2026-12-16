//! Rendu 3D temps réel (wgpu) de la scène de l'installateur : le même logo que l'animation pré-calculée,
//! mais dessiné en pleine résolution. Si la carte graphique n'est pas disponible ou trop lente à démarrer,
//! l'installateur reste sur les images pré-calculées (voir main.rs).

use bytemuck::{Pod, Zeroable};
use glam::{Mat4, Vec3};
use std::f32::consts::PI;
use wgpu::util::DeviceExt;

pub const LARGEUR: u32 = 480;
pub const HAUTEUR: u32 = 472;
const SS: u32 = 2; // sur-échantillonnage (puis réduit : bords lisses)
const ZT: f32 = 0.12;
const TAU: f32 = PI * 2.0;
const PSI0: f32 = -TAU - 0.5;
const LEAD: f32 = 0.45;
const DUREE: f32 = 8.5;
const INTRO: f32 = 4.2;
pub const T0: f32 = 2.0;
pub const FIN_INTRO: f32 = T0 + DUREE + 1.0;

fn cl(x: f32) -> f32 { x.clamp(0.0, 1.0) }
fn lp(a: f32, b: f32, t: f32) -> f32 { a + (b - a) * t }
fn eio(x: f32) -> f32 { if x < 0.5 { 4.0 * x * x * x } else { 1.0 - (-2.0 * x + 2.0).powi(3) / 2.0 } }
fn eob(x: f32) -> f32 { let c1 = 1.70158; let c3 = c1 + 1.0; 1.0 + c3 * (x - 1.0).powi(3) + c1 * (x - 1.0).powi(2) }
fn lin(c: u32) -> [f32; 3] {
    let f = |v: u32| { let x = v as f32 / 255.0; if x <= 0.04045 { x / 12.92 } else { ((x + 0.055) / 1.055).powf(2.4) } };
    [f((c >> 16) & 255), f((c >> 8) & 255), f(c & 255)]
}

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
struct Vtx { p: [f32; 3], n: [f32; 3], c: [f32; 3], w: f32 }

struct Maille { vb: wgpu::Buffer, ib: wgpu::Buffer, n: u32 }

fn cree_maille(dev: &wgpu::Device, v: &[Vtx], i: &[u32]) -> Maille {
    Maille {
        vb: dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: None, contents: bytemuck::cast_slice(v), usage: wgpu::BufferUsages::VERTEX }),
        ib: dev.create_buffer_init(&wgpu::util::BufferInitDescriptor { label: None, contents: bytemuck::cast_slice(i), usage: wgpu::BufferUsages::INDEX }),
        n: i.len() as u32,
    }
}

// ---------- Géométries ----------

/// Contour du carré arrondi (4,84 de côté, rayon 1,12), orienté dans le sens trigonométrique, avec normales 2D.
fn contour_rr(w: f32, r: f32, seg: usize) -> Vec<([f32; 2], [f32; 2])> {
    let h = w / 2.0;
    let mut out = Vec::new();
    let coins = [(h - r, h - r, 0.0), (-h + r, h - r, PI / 2.0), (-h + r, -h + r, PI), (h - r, -h + r, PI * 1.5)];
    for (cx, cy, a0) in coins {
        for s in 0..=seg {
            let a = a0 + (PI / 2.0) * s as f32 / seg as f32;
            let (sn, cs) = a.sin_cos();
            out.push(([cx + r * cs, cy + r * sn], [cs, sn]));
        }
    }
    out
}

fn maille_extrusion(dev: &wgpu::Device, w: f32, r: f32, depth: f32, bsize: f32, bthick: f32, bseg: usize) -> Maille {
    let c = contour_rr(w, r, 32);
    // Profil (décalage vers l'extérieur, z) : biseau avant, côté, biseau arrière.
    let mut prof: Vec<(f32, f32)> = Vec::new();
    for b in 0..=bseg { let t = b as f32 / bseg as f32 * PI / 2.0; prof.push((bsize * t.sin(), -bthick * t.cos())); }
    for b in (0..=bseg).rev() { let t = b as f32 / bseg as f32 * PI / 2.0; prof.push((bsize * t.sin(), depth + bthick * t.cos())); }
    let mut v = Vec::new();
    let mut idx = Vec::new();
    let nprof = prof.len();
    let nc = c.len();
    for (k, &(bs, z)) in prof.iter().enumerate() {
        // normale du profil : moyenne des segments voisins, (composante extérieure, composante z)
        let seg_n = |a: usize, b: usize| { let (o0, z0) = prof[a]; let (o1, z1) = prof[b]; let dz = z1 - z0; let dob = o1 - o0; let l = (dz * dz + dob * dob).sqrt().max(1e-9); (dz / l, -dob / l) };
        let (mut no, mut nz) = (0.0, 0.0);
        if k > 0 { let s = seg_n(k - 1, k); no += s.0; nz += s.1; }
        if k + 1 < nprof { let s = seg_n(k, k + 1); no += s.0; nz += s.1; }
        let l = (no * no + nz * nz).sqrt().max(1e-9);
        let (no, nz) = (no / l, nz / l);
        for (p, n) in &c {
            v.push(Vtx { p: [p[0] + n[0] * bs, p[1] + n[1] * bs, z], n: [n[0] * no, n[1] * no, nz], c: [1.0; 3], w: 0.0 });
        }
    }
    for k in 0..nprof - 1 {
        for i in 0..nc {
            let j = (i + 1) % nc;
            let a = (k * nc + i) as u32; let b = (k * nc + j) as u32; let cc = ((k + 1) * nc + i) as u32; let d = ((k + 1) * nc + j) as u32;
            idx.extend_from_slice(&[a, b, cc, b, d, cc]);
        }
    }
    // Faces avant et arrière (éventail depuis le centre).
    for (face, kk, nz) in [(0usize, 0usize, -1.0f32), (1, nprof - 1, 1.0)] {
        let base = v.len() as u32;
        let z = prof[kk].1;
        v.push(Vtx { p: [0.0, 0.0, z], n: [0.0, 0.0, nz], c: [1.0; 3], w: 0.0 });
        for (p, n) in &c { let bs = prof[kk].0; v.push(Vtx { p: [p[0] + n[0] * bs, p[1] + n[1] * bs, z], n: [0.0, 0.0, nz], c: [1.0; 3], w: 0.0 }); }
        for i in 0..nc {
            let j = (i + 1) % nc;
            if face == 0 { idx.extend_from_slice(&[base, base + 1 + j as u32, base + 1 + i as u32]); } else { idx.extend_from_slice(&[base, base + 1 + i as u32, base + 1 + j as u32]); }
        }
    }
    cree_maille(dev, &v, &idx)
}

/// Cylindre posé sur l'axe Z (de z = 0 à z = h), parois et deux faces.
fn maille_cylindre(dev: &wgpu::Device, r: f32, h: f32, seg: usize, ferme: bool) -> Maille {
    let mut v = Vec::new();
    let mut idx = Vec::new();
    for i in 0..=seg {
        let a = TAU * i as f32 / seg as f32; let (s, c) = a.sin_cos();
        v.push(Vtx { p: [r * c, r * s, 0.0], n: [c, s, 0.0], c: [1.0; 3], w: 0.0 });
        v.push(Vtx { p: [r * c, r * s, h], n: [c, s, 0.0], c: [1.0; 3], w: 0.0 });
    }
    for i in 0..seg as u32 { let a = i * 2; idx.extend_from_slice(&[a, a + 2, a + 1, a + 1, a + 2, a + 3]); }
    if ferme {
        for (z, nz) in [(0.0f32, -1.0f32), (h, 1.0)] {
            let base = v.len() as u32;
            v.push(Vtx { p: [0.0, 0.0, z], n: [0.0, 0.0, nz], c: [1.0; 3], w: 0.0 });
            for i in 0..=seg { let a = TAU * i as f32 / seg as f32; v.push(Vtx { p: [r * a.cos(), r * a.sin(), z], n: [0.0, 0.0, nz], c: [1.0; 3], w: 0.0 }); }
            for i in 0..seg as u32 { if nz > 0.0 { idx.extend_from_slice(&[base, base + 1 + i, base + 2 + i]); } else { idx.extend_from_slice(&[base, base + 2 + i, base + 1 + i]); } }
        }
    }
    cree_maille(dev, &v, &idx)
}

/// Disque dégradé (couleurs par sommet : bleu foncé en bas, clair en haut).
fn maille_disque(dev: &wgpu::Device, r: f32, seg: usize, c_bas: [f32; 3], c_haut: [f32; 3]) -> Maille {
    let col = |y: f32| { let t = (y / r + 1.0) / 2.0; [c_bas[0] + (c_haut[0] - c_bas[0]) * t, c_bas[1] + (c_haut[1] - c_bas[1]) * t, c_bas[2] + (c_haut[2] - c_bas[2]) * t] };
    let mut v = vec![Vtx { p: [0.0, 0.0, 0.0], n: [0.0, 0.0, 1.0], c: col(0.0), w: 0.0 }];
    let mut idx = Vec::new();
    for i in 0..=seg { let a = TAU * i as f32 / seg as f32; let (s, c) = a.sin_cos(); v.push(Vtx { p: [r * c, r * s, 0.0], n: [0.0, 0.0, 1.0], c: col(r * s), w: 0.0 }); }
    for i in 0..seg as u32 { idx.extend_from_slice(&[0, 1 + i, 2 + i]); }
    cree_maille(dev, &v, &idx)
}

/// Anneau plat entre deux rayons (reflets de l'intro).
fn maille_anneau(dev: &wgpu::Device, r0: f32, r1: f32, seg: usize) -> Maille {
    let mut v = Vec::new();
    let mut idx = Vec::new();
    for i in 0..=seg { let a = TAU * i as f32 / seg as f32; let (s, c) = a.sin_cos(); v.push(Vtx { p: [r0 * c, r0 * s, 0.0], n: [0.0, 0.0, 1.0], c: [1.0; 3], w: 0.0 }); v.push(Vtx { p: [r1 * c, r1 * s, 0.0], n: [0.0, 0.0, 1.0], c: [1.0; 3], w: 0.0 }); }
    for i in 0..seg as u32 { let a = i * 2; idx.extend_from_slice(&[a, a + 1, a + 2, a + 1, a + 3, a + 2]); }
    cree_maille(dev, &v, &idx)
}

/// Capsule unité : la forme est calculée dans le shader (rayon, demi-longueur, aplatissement en z).
fn maille_capsule(dev: &wgpu::Device) -> Maille {
    let radial = 32usize; let caps = 12usize;
    let mut v = Vec::new();
    let mut idx = Vec::new();
    let mut anneaux = 0u32;
    for (w, t0) in [(1.0f32, 0.0f32), (-1.0, PI / 2.0)] {
        for i in 0..=caps {
            let th = t0 + (PI / 2.0) * i as f32 / caps as f32;
            for j in 0..=radial {
                let ph = TAU * j as f32 / radial as f32;
                let d = [th.sin() * ph.cos(), th.cos(), th.sin() * ph.sin()];
                v.push(Vtx { p: d, n: d, c: [1.0; 3], w });
            }
            anneaux += 1;
        }
    }
    let row = (radial + 1) as u32;
    for k in 0..anneaux - 1 {
        for j in 0..radial as u32 {
            let a = k * row + j; let b = a + 1; let c = a + row; let d = c + 1;
            idx.extend_from_slice(&[a, c, b, b, c, d]);
        }
    }
    cree_maille(dev, &v, &idx)
}

// ---------- Uniformes ----------

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
struct Global { vp: [[f32; 4]; 4], eye: [f32; 4], key: [f32; 4], keyc: [f32; 4], fill: [f32; 4], fillc: [f32; 4], sky: [f32; 4], ground: [f32; 4], misc: [f32; 4] }

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
struct Obj { model: [[f32; 4]; 4], color: [f32; 4], emis: [f32; 4], p: [f32; 4], q: [f32; 4], _pad: [[f32; 4]; 6] }

const SLOT: u64 = 256;

const WGSL: &str = r#"
struct Global { vp: mat4x4<f32>, eye: vec4<f32>, key: vec4<f32>, keyc: vec4<f32>, fill: vec4<f32>, fillc: vec4<f32>, sky: vec4<f32>, ground: vec4<f32>, misc: vec4<f32> };
struct Obj { model: mat4x4<f32>, color: vec4<f32>, emis: vec4<f32>, p: vec4<f32>, q: vec4<f32> };
@group(0) @binding(0) var<uniform> G: Global;
@group(1) @binding(0) var<uniform> O: Obj;

struct VIn { @location(0) p: vec3<f32>, @location(1) n: vec3<f32>, @location(2) c: vec3<f32>, @location(3) w: f32 };
struct VOut { @builtin(position) pos: vec4<f32>, @location(0) wp: vec3<f32>, @location(1) n: vec3<f32>, @location(2) c: vec3<f32>, @location(3) lp: vec3<f32> };

@vertex fn vs(v: VIn) -> VOut {
  var lpos = v.p;
  var nrm = v.n;
  if (O.p.w > 0.5) {
    lpos = vec3<f32>(v.p.x * O.p.x, v.w * O.p.y + v.p.y * O.p.x, v.p.z * O.p.x * O.p.z);
    nrm = normalize(vec3<f32>(v.n.x, v.n.y, v.n.z / O.p.z));
  }
  let wp = O.model * vec4<f32>(lpos, 1.0);
  var o: VOut;
  o.pos = G.vp * wp;
  o.wp = wp.xyz;
  o.n = normalize((O.model * vec4<f32>(nrm, 0.0)).xyz);
  o.c = v.c;
  o.lp = v.p;
  return o;
}

const PI: f32 = 3.14159265;

@fragment fn fs(i: VOut) -> @location(0) vec4<f32> {
  if (O.q.x > 0.5) {            // matière « basic » : couleur par sommet, sans éclairage ni exposition
    return vec4<f32>(i.c * O.color.rgb, 1.0);
  }
  var N = normalize(i.n);
  let V = normalize(G.eye.xyz - i.wp);
  if (dot(N, V) < 0.0 && O.q.w > 0.5) { N = -N; }
  let alb = O.color.rgb;
  let hemi = mix(G.ground.rgb, G.sky.rgb, 0.5 * N.y + 0.5);
  let k = max(dot(N, G.key.xyz), 0.0);
  let f = max(dot(N, G.fill.xyz), 0.0);
  let env = vec3<f32>(0.62 + 0.22 * N.y);
  var col = alb * ((hemi + G.keyc.rgb * k + G.fillc.rgb * f) / PI + env * O.q.z);
  let rough = O.q.y;
  let H1 = normalize(G.key.xyz + V);
  let shin = 2.0 / max(rough * rough, 0.02) - 2.0;
  col = col + vec3<f32>(0.04) * G.keyc.rgb * pow(max(dot(N, H1), 0.0), shin) * k * (shin + 8.0) / (8.0 * PI);
  col = col + O.emis.rgb;
  return vec4<f32>(col * G.misc.x, 1.0);
}

fn streak(ang: f32, head: f32) -> f32 {
  let d = (head - ang + PI) - floor((head - ang + PI) / (2.0 * PI)) * (2.0 * PI) - PI;
  if (d >= 0.0) { return exp(-d * 1.7) * (1.0 - exp(-d * 60.0)); }
  return exp(d * 48.0);
}

@fragment fn fs_reflet(i: VOut) -> @location(0) vec4<f32> {
  let p = i.lp;
  let h1 = G.misc.y; let h2 = G.misc.z; let amp = G.misc.w;
  let mode = O.q.y;
  let ang = atan2(p.y, p.x);
  let r = length(p.xy);
  let I = streak(ang, h1) + streak(ang, h2);
  let core = pow(I, 4.0);
  let tint = mix(vec3<f32>(0.38, 0.66, 1.0), vec3<f32>(1.0), clamp(core, 0.0, 1.0));
  var E = 0.0;
  if (mode > 0.5) {
    let z = clamp(p.z / 0.12, 0.0, 1.0);
    E = (I * 0.55 + core * 1.5) * (0.35 + 0.65 * pow(z, 1.6));
  } else if (mode > -0.5) {
    let edge = smoothstep(2.06, 2.0, r) * smoothstep(1.95, 2.02, r);
    let fall = smoothstep(1.62, 2.05, r);
    E = I * (0.10 * fall + 0.9 * edge) + core * 1.4 * edge;
  } else {
    E = I * 0.22 * smoothstep(2.62, 2.07, r) * smoothstep(2.05, 2.09, r) + core * 0.25 * smoothstep(2.4, 2.07, r);
  }
  let c = tint * E * amp;
  return vec4<f32>(c, clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0));
}
"#;

// ---------- Rendu ----------

#[derive(Clone, Copy, PartialEq)]
pub enum Mat { Rim, Tuile, Cadran, Dessus, Blanc, Doux, Rouge }

struct Dessin { maille: usize, modele: Mat4, mat: Option<Mat>, capsule: Option<(f32, f32, f32)>, couleur_basic: f32, reflet: Option<f32> }

pub struct Live {
    dev: wgpu::Device,
    queue: wgpu::Queue,
    pipe: wgpu::RenderPipeline,
    pipe_reflet: wgpu::RenderPipeline,
    mailles: Vec<Maille>, // 0 rim, 1 tuile, 2 cadran, 3 dessus, 4 capsule, 5 paroi, 6 anneau, 7 halo
    ug: wgpu::Buffer,
    bg_g: wgpu::BindGroup,
    uo: wgpu::Buffer,
    bg_o: wgpu::BindGroup,
    msaa: wgpu::TextureView,
    depth: wgpu::TextureView,
    resolu: wgpu::Texture,
    lecture: wgpu::Buffer,
}

const MAX_OBJ: u64 = 128;

impl Live {
    /// Prépare la carte graphique : adaptateur, shaders, géométries. Renvoie None si rien d'utilisable.
    pub fn nouveau() -> Option<Live> {
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle());
        let adapter = pollster::block_on(instance.request_adapter(&wgpu::RequestAdapterOptions { power_preference: wgpu::PowerPreference::HighPerformance, ..Default::default() })).ok()?;
        let (dev, queue) = pollster::block_on(adapter.request_device(&wgpu::DeviceDescriptor::default())).ok()?;
        let (w, h) = (LARGEUR * SS, HAUTEUR * SS);
        let fmt = wgpu::TextureFormat::Rgba8UnormSrgb;
        let tex = |usage, samples, format| dev.create_texture(&wgpu::TextureDescriptor { label: None, size: wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 }, mip_level_count: 1, sample_count: samples, dimension: wgpu::TextureDimension::D2, format, usage, view_formats: &[], texture_binding_view_dimension: None });
        let msaa = tex(wgpu::TextureUsages::RENDER_ATTACHMENT, 4, fmt).create_view(&Default::default());
        let depth = tex(wgpu::TextureUsages::RENDER_ATTACHMENT, 4, wgpu::TextureFormat::Depth32Float).create_view(&Default::default());
        let resolu = tex(wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC, 1, fmt);
        let lecture = dev.create_buffer(&wgpu::BufferDescriptor { label: None, size: (w * h * 4) as u64, usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ, mapped_at_creation: false });

        let shader = dev.create_shader_module(wgpu::ShaderModuleDescriptor { label: None, source: wgpu::ShaderSource::Wgsl(WGSL.into()) });
        let ug = dev.create_buffer(&wgpu::BufferDescriptor { label: None, size: std::mem::size_of::<Global>() as u64, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        let uo = dev.create_buffer(&wgpu::BufferDescriptor { label: None, size: SLOT * MAX_OBJ, usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST, mapped_at_creation: false });
        let bgl_g = dev.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: None, entries: &[wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::VERTEX_FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: false, min_binding_size: None }, count: None }] });
        let bgl_o = dev.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor { label: None, entries: &[wgpu::BindGroupLayoutEntry { binding: 0, visibility: wgpu::ShaderStages::VERTEX_FRAGMENT, ty: wgpu::BindingType::Buffer { ty: wgpu::BufferBindingType::Uniform, has_dynamic_offset: true, min_binding_size: None }, count: None }] });
        let bg_g = dev.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &bgl_g, entries: &[wgpu::BindGroupEntry { binding: 0, resource: ug.as_entire_binding() }] });
        let bg_o = dev.create_bind_group(&wgpu::BindGroupDescriptor { label: None, layout: &bgl_o, entries: &[wgpu::BindGroupEntry { binding: 0, resource: wgpu::BindingResource::Buffer(wgpu::BufferBinding { buffer: &uo, offset: 0, size: wgpu::BufferSize::new(std::mem::size_of::<Obj>() as u64 - 96) }) }] });
        let pl = dev.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor { label: None, bind_group_layouts: &[Some(&bgl_g), Some(&bgl_o)], immediate_size: 0 });
        let attrs = wgpu::vertex_attr_array![0 => Float32x3, 1 => Float32x3, 2 => Float32x3, 3 => Float32];
        let vlay = wgpu::VertexBufferLayout { array_stride: std::mem::size_of::<Vtx>() as u64, step_mode: wgpu::VertexStepMode::Vertex, attributes: &attrs };
        let mk = |entry: &str, additif: bool| {
            let blend = if additif { Some(wgpu::BlendState { color: wgpu::BlendComponent { src_factor: wgpu::BlendFactor::One, dst_factor: wgpu::BlendFactor::One, operation: wgpu::BlendOperation::Add }, alpha: wgpu::BlendComponent { src_factor: wgpu::BlendFactor::One, dst_factor: wgpu::BlendFactor::One, operation: wgpu::BlendOperation::Add } }) } else { None };
            dev.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: None, layout: Some(&pl),
                vertex: wgpu::VertexState { module: &shader, entry_point: Some("vs"), buffers: &[Some(vlay.clone())], compilation_options: Default::default() },
                fragment: Some(wgpu::FragmentState { module: &shader, entry_point: Some(entry), targets: &[Some(wgpu::ColorTargetState { format: fmt, blend, write_mask: wgpu::ColorWrites::ALL })], compilation_options: Default::default() }),
                primitive: wgpu::PrimitiveState { cull_mode: None, ..Default::default() },
                depth_stencil: Some(wgpu::DepthStencilState { format: wgpu::TextureFormat::Depth32Float, depth_write_enabled: Some(!additif), depth_compare: Some(if additif { wgpu::CompareFunction::Always } else { wgpu::CompareFunction::LessEqual }), stencil: Default::default(), bias: Default::default() }),
                multisample: wgpu::MultisampleState { count: 4, mask: !0, alpha_to_coverage_enabled: false },
                multiview_mask: None, cache: None,
            })
        };
        let pipe = mk("fs", false);
        let pipe_reflet = mk("fs_reflet", true);

        let mut paroi_h = ZT;
        paroi_h += 0.0;
        let mailles = vec![
            maille_extrusion(&dev, 4.84, 1.12, 0.22, 0.11, 0.05, 6),
            maille_extrusion(&dev, 4.84, 1.12, 0.22, 0.05, 0.05, 6),
            maille_cylindre(&dev, 2.05, ZT, 128, true),
            maille_disque(&dev, 2.05, 128, lin(0x0a84ee), lin(0x6fd0ff)),
            maille_capsule(&dev),
            maille_cylindre(&dev, 2.056, paroi_h, 192, false),
            maille_anneau(&dev, 1.7, 2.06, 192),
            maille_anneau(&dev, 2.0, 2.7, 192),
        ];
        Some(Live { dev, queue, pipe, pipe_reflet, mailles, ug, bg_g, uo, bg_o, msaa, depth, resolu, lecture })
    }

    fn matiere(m: Mat) -> ([f32; 3], [f32; 3], f32, f32) {
        // (albédo, émission, rugosité, intensité d'environnement)
        let sc = |c: [f32; 3], k: f32| [c[0] * k, c[1] * k, c[2] * k];
        match m {
            Mat::Rim => (lin(0xdde1ea), [0.0; 3], 0.6, 1.0),
            Mat::Tuile => (lin(0xf5f6fa), sc(lin(0xf5f6fa), 0.18), 0.6, 0.3),
            Mat::Cadran => (lin(0x1c8ae8), [0.0; 3], 0.4, 1.0),
            Mat::Dessus => ([1.0; 3], [0.0; 3], 1.0, 0.0),
            Mat::Blanc => (lin(0xffffff), sc(lin(0xffffff), 0.6), 0.8, 0.3),
            Mat::Doux => (lin(0xd6ecff), sc(lin(0xd6ecff), 0.7), 0.8, 0.3),
            Mat::Rouge => (lin(0xb02a1c), sc(lin(0xff4c3c), 0.8), 0.8, 0.3),
        }
    }

    /// Image « installation » à l'instant `tt` (secondes depuis le début, plafonné à FIN_INTRO) ;
    /// `el` : secondes écoulées depuis le clic sur Télécharger (None avant). Renvoie du RGBA prémultiplié 480×472.
    pub fn image_install(&mut self, tt: f32, el: Option<f32>) -> Option<Vec<u8>> {
        let tt = tt.min(FIN_INTRO);
        let t = (tt - T0).max(0.0);
        let k = cl(t / DUREE);
        let (cam_p, cam_u, cam_t, trav) = pose(k);
        let intro = tt < INTRO;
        let lo = Vec3::Y;
        let (eye, up, cible, expo, dessus_k, reflets) = if intro {
            let sw = cl((tt - 0.5) / 3.0);
            let sw2 = 1.0 - (1.0 - sw).powf(2.0);
            let amp = cl((tt - 0.5) / 0.9).min(1.0 - eio(cl((tt - 2.6) / 1.0)));
            let m = eio(cl((tt - 1.0) / 1.8));
            let cam_a = Vec3::new(0.6, 4.3, 7.4);
            let ex = eio(cl((tt - 2.1) / 1.3));
            (cam_a.lerp(cam_p, m), lo.lerp(cam_u, m).normalize(), Vec3::ZERO.lerp(cam_t, m), 1.05 * ex, ex, Some((0.5 + sw2 * TAU, 0.5 + PI + sw2 * TAU, amp)))
        } else {
            (cam_p, cam_u, cam_t, 1.05, 1.0, None)
        };
        let vue = regarde(eye, cible, up);
        let proj = perspective(30f32.to_radians(), LARGEUR as f32 / HAUTEUR as f32, 0.1, 60.0);
        let vp = proj * vue;

        let mut lift = 0.0f32;
        let mut m_morph = 0.0f32;
        let mut bob = 0.0f32;
        if let Some(e) = el {
            m_morph = eio(cl((e - 0.3) / 2.4));
            lift = eio(cl(e / 1.8)) * 0.22;
            bob = if e > 2.7 { ((e - 2.7) * 2.6).sin() * 0.045 * cl((e - 2.7) / 1.2) } else { 0.0 };
        }
        let monde = Mat4::from_translation(Vec3::new(0.0, lift, 0.0)) * Mat4::from_rotation_x(-PI / 2.0);

        let mut d: Vec<Dessin> = Vec::new();
        let basic = |m: Mat4, maille: usize| Dessin { maille, modele: m, mat: None, capsule: None, couleur_basic: 1.0, reflet: None };
        d.push(Dessin { maille: 0, modele: monde * Mat4::from_translation(Vec3::new(0.0, 0.0, -0.285)), mat: Some(Mat::Rim), capsule: None, couleur_basic: 0.0, reflet: None });
        d.push(Dessin { maille: 1, modele: monde * Mat4::from_translation(Vec3::new(0.0, 0.0, -0.27)), mat: Some(Mat::Tuile), capsule: None, couleur_basic: 0.0, reflet: None });
        d.push(Dessin { maille: 2, modele: monde, mat: Some(Mat::Cadran), capsule: None, couleur_basic: 0.0, reflet: None });
        let mut dessus = basic(monde * Mat4::from_translation(Vec3::new(0.0, 0.0, ZT + 0.001)), 3);
        dessus.couleur_basic = dessus_k;
        d.push(dessus);

        // Capsule posée dans le plan du logo : (point P, point Q, rayon, matière, z, longueur = distance des centres ?, échelle, décalage)
        let capsule = |p: [f32; 2], q: [f32; 2], r: f32, mat: Mat, z: f32, centres: bool, echelle: f32, dy: f32| -> Dessin {
            let dx = q[0] - p[0]; let dyy = q[1] - p[1];
            let len = (dx * dx + dyy * dyy).sqrt();
            let cyl = if centres { len } else { (len - 2.0 * r).max(0.001) };
            let ang = dyy.atan2(dx) - PI / 2.0;
            let g = Mat4::from_translation(Vec3::new((p[0] + q[0]) / 2.0, (p[1] + q[1]) / 2.0 + dy, z)) * Mat4::from_scale(Vec3::splat(echelle.max(0.001))) * Mat4::from_rotation_z(ang);
            Dessin { maille: 4, modele: monde * g, mat: Some(mat), capsule: Some((r, cyl / 2.0, 0.5)), couleur_basic: 0.0, reflet: None }
        };
        // Graduations
        for i in 0..60 {
            let th = i as f32 * PI / 30.0;
            let mj = i % 5 == 0;
            let r = if mj { 0.06 } else { 0.036 };
            let l = if mj { 0.27 } else { 0.13 };
            let rc = if mj { 1.78 } else { 1.85 };
            let (s, c) = th.sin_cos();
            let phi = (((PI - PSI0) - th) % TAU + TAU) % TAU;
            let p = cl((trav + LEAD - phi) / 0.3);
            if p <= 0.0 { continue; }
            d.push(capsule([(rc - l / 2.0) * s, (rc - l / 2.0) * c], [(rc + l / 2.0) * s, (rc + l / 2.0) * c], r, if mj { Mat::Blanc } else { Mat::Doux }, ZT + r * 0.35, false, eob(p), 0.0));
        }
        // Le W (et sa transformation en flèche)
        let pt = |x: f32, y: f32| [(x - 256.0) / 100.0, (256.0 - y) / 100.0];
        let mix2 = |a: [f32; 2], b: [f32; 2], m: f32| [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m];
        let morph: [([f32; 2], [f32; 2], f32, [f32; 2], [f32; 2], f32, Mat, f32, f32); 4] = [
            (pt(141.0, 194.0), pt(196.0, 336.0), 0.21, [0.0, 0.99], [0.0, -0.6], 0.2, Mat::Blanc, 0.70, ZT + 0.09),
            (pt(371.0, 194.0), pt(317.0, 336.0), 0.21, [0.0, 0.99], [0.0, -0.6], 0.2, Mat::Blanc, 0.74, ZT + 0.09),
            (pt(256.0, 195.0), pt(196.0, 338.0), 0.22, [0.0, -0.97], [-0.79, -0.093], 0.205, Mat::Rouge, 0.80, ZT + 0.17),
            (pt(256.0, 195.0), pt(316.0, 338.0), 0.22, [0.0, -0.97], [0.79, -0.093], 0.205, Mat::Rouge, 0.84, ZT + 0.17),
        ];
        for (p0, q0, r0, p1, q1, r1, mat, s, z) in morph {
            let p = cl((k - s) / 0.11);
            if p <= 0.0 { continue; }
            d.push(capsule(mix2(p0, p1, m_morph), mix2(q0, q1, m_morph), r0 + (r1 - r0) * m_morph, mat, z + (1.0 - p) * 0.7, true, eob(p), bob * m_morph));
        }
        let pd = cl((k - 0.9) / 0.08);
        if pd > 0.0 {
            let e = eob(pd).max(0.001);
            let y = 0.62 + (-0.893 - 0.62) * m_morph + bob * m_morph;
            let z = ZT + 0.20 + 0.14 * m_morph;
            let xy = 1.0 + 0.13 * m_morph;
            let g = Mat4::from_translation(Vec3::new(0.0, y, z)) * Mat4::from_scale(Vec3::splat(e));
            // Sphère de rayon 0,13 aplatie à 0,9 en z : une capsule de longueur nulle.
            d.push(Dessin { maille: 4, modele: monde * g * Mat4::from_scale(Vec3::new(xy, xy, 1.0)), mat: Some(Mat::Blanc), capsule: Some((0.13, 0.0, 0.9)), couleur_basic: 0.0, reflet: None });
        }
        // Reflets de l'intro (additifs, par-dessus)
        let mut r_obj: Vec<Dessin> = Vec::new();
        if let Some((_, _, amp)) = reflets {
            if amp > 0.001 {
                r_obj.push(Dessin { maille: 5, modele: monde, mat: None, capsule: None, couleur_basic: 0.0, reflet: Some(1.0) });
                r_obj.push(Dessin { maille: 6, modele: monde * Mat4::from_translation(Vec3::new(0.0, 0.0, ZT + 0.004)), mat: None, capsule: None, couleur_basic: 0.0, reflet: Some(0.0) });
                r_obj.push(Dessin { maille: 7, modele: monde * Mat4::from_translation(Vec3::new(0.0, 0.0, ZT + 0.002)), mat: None, capsule: None, couleur_basic: 0.0, reflet: Some(-1.0) });
            }
        }

        // --- Uniformes ---
        let (h1, h2, amp) = reflets.unwrap_or((0.0, 0.0, 0.0));
        let key = Vec3::new(-3.0, 8.0, -3.0).normalize();
        let fill = Vec3::new(5.0, 3.0, 5.0).normalize();
        let kc = lin(0xffffff); let fc = lin(0x8ec5ff); let sk = lin(0xdfeaff); let gr = lin(0x303040);
        let g = Global {
            vp: vp.to_cols_array_2d(), eye: [eye.x, eye.y, eye.z, 0.0], key: [key.x, key.y, key.z, 0.0], keyc: [kc[0] * 2.4, kc[1] * 2.4, kc[2] * 2.4, 0.0],
            fill: [fill.x, fill.y, fill.z, 0.0], fillc: [fc[0] * 0.9, fc[1] * 0.9, fc[2] * 0.9, 0.0],
            sky: [sk[0] * 0.9, sk[1] * 0.9, sk[2] * 0.9, 0.0], ground: [gr[0] * 0.9, gr[1] * 0.9, gr[2] * 0.9, 0.0], misc: [expo, h1, h2, amp],
        };
        self.queue.write_buffer(&self.ug, 0, bytemuck::bytes_of(&g));
        let tous: Vec<&Dessin> = d.iter().chain(r_obj.iter()).collect();
        let mut octets = vec![0u8; SLOT as usize * tous.len()];
        for (i, o) in tous.iter().enumerate() {
            let (alb, em, ro, env) = o.mat.map(Self::matiere).unwrap_or(([1.0; 3], [0.0; 3], 1.0, 0.0));
            let (cr, ch, cz) = o.capsule.unwrap_or((0.0, 0.0, 1.0));
            let (kind, qy) = if o.reflet.is_some() { (2.0, o.reflet.unwrap()) } else if o.couleur_basic > 0.0 || matches!(o.mat, None) { (1.0, ro) } else { (0.0, ro) };
            let col = if kind == 1.0 { [o.couleur_basic; 3] } else { alb };
            let ob = Obj { model: o.modele.to_cols_array_2d(), color: [col[0], col[1], col[2], 1.0], emis: [em[0], em[1], em[2], 0.0], p: [cr, ch, cz, if o.capsule.is_some() { 1.0 } else { 0.0 }], q: [if kind == 1.0 { 1.0 } else { 0.0 }, if kind == 2.0 { qy } else { ro }, env, if o.capsule.is_some() { 1.0 } else { 0.0 }], _pad: [[0.0; 4]; 6] };
            octets[i * SLOT as usize..i * SLOT as usize + std::mem::size_of::<Obj>()].copy_from_slice(bytemuck::bytes_of(&ob));
        }
        self.queue.write_buffer(&self.uo, 0, &octets);

        let (w, h) = (LARGEUR * SS, HAUTEUR * SS);
        let vue_res = self.resolu.create_view(&Default::default());
        let mut enc = self.dev.create_command_encoder(&Default::default());
        {
            let mut rp = enc.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: None,
                color_attachments: &[Some(wgpu::RenderPassColorAttachment { view: &self.msaa, depth_slice: None, resolve_target: Some(&vue_res), ops: wgpu::Operations { load: wgpu::LoadOp::Clear(wgpu::Color::TRANSPARENT), store: wgpu::StoreOp::Discard } })],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment { view: &self.depth, depth_ops: Some(wgpu::Operations { load: wgpu::LoadOp::Clear(1.0), store: wgpu::StoreOp::Discard }), stencil_ops: None }),
                timestamp_writes: None, occlusion_query_set: None, multiview_mask: None,
            });
            rp.set_bind_group(0, &self.bg_g, &[]);
            for (i, o) in tous.iter().enumerate() {
                rp.set_pipeline(if o.reflet.is_some() { &self.pipe_reflet } else { &self.pipe });
                rp.set_bind_group(1, &self.bg_o, &[(i as u64 * SLOT) as u32]);
                let m = &self.mailles[o.maille];
                rp.set_vertex_buffer(0, m.vb.slice(..));
                rp.set_index_buffer(m.ib.slice(..), wgpu::IndexFormat::Uint32);
                rp.draw_indexed(0..m.n, 0, 0..1);
            }
        }
        enc.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo { texture: &self.resolu, mip_level: 0, origin: wgpu::Origin3d::ZERO, aspect: wgpu::TextureAspect::All },
            wgpu::TexelCopyBufferInfo { buffer: &self.lecture, layout: wgpu::TexelCopyBufferLayout { offset: 0, bytes_per_row: Some(w * 4), rows_per_image: Some(h) } },
            wgpu::Extent3d { width: w, height: h, depth_or_array_layers: 1 },
        );
        self.queue.submit([enc.finish()]);
        let tranche = self.lecture.slice(..);
        let (tx, rx) = std::sync::mpsc::channel();
        tranche.map_async(wgpu::MapMode::Read, move |r| { let _ = tx.send(r); });
        self.dev.poll(wgpu::PollType::wait_indefinitely()).ok()?;
        rx.recv().ok()?.ok()?;
        let brut = tranche.get_mapped_range().ok()?;
        // Réduction 2×2 (moyenne des pixels prémultipliés).
        let mut out = vec![0u8; (LARGEUR * HAUTEUR * 4) as usize];
        for y in 0..HAUTEUR as usize {
            for x in 0..LARGEUR as usize {
                let mut s = [0u32; 4];
                for dy in 0..SS as usize { for dx in 0..SS as usize {
                    let o = (((y * SS as usize + dy) * w as usize) + x * SS as usize + dx) * 4;
                    for c in 0..4 { s[c] += brut[o + c] as u32; }
                } }
                let o = (y * LARGEUR as usize + x) * 4;
                for c in 0..4 { out[o + c] = (s[c] / (SS * SS)) as u8; }
            }
        }
        drop(brut);
        self.lecture.unmap();
        Some(out)
    }
}

/// Trajectoire de la caméra (port de pose() de l'animation).
fn pose(k: f32) -> (Vec3, Vec3, Vec3, f32) {
    let x0 = cl(k / 0.93);
    let trav = (TAU + 0.5) * (0.3 * x0 + 0.7 * eio(x0));
    let psi = PSI0 + trav;
    let pull = eio(cl((k - 0.45) / 0.55));
    let turn = eio(cl((k - 0.5) / 0.42));
    let psic = psi - (PI / 2.0) * (1.0 - turn);
    let ep = lp(0.16, PI / 2.0, eio(cl((k - 0.55) / 0.45)));
    let d = lp(2.4, 10.4, pull);
    let rho = lp(1.8, 0.0, pull);
    let out = 0.7 * (1.0 - pull);
    let t = Vec3::new(rho * psi.sin(), 0.1, rho * psi.cos());
    let p = Vec3::new(t.x + d * ep.cos() * psic.sin() + out * psi.sin(), t.y + d * ep.sin(), t.z + d * ep.cos() * psic.cos() + out * psi.cos());
    let hi = Vec3::new(-psic.sin(), 0.0, -psic.cos());
    let u = Vec3::Y.lerp(hi, cl((ep - 0.9) / (PI / 2.0 - 0.9))).normalize();
    (p, u, t, trav)
}

/// Matrice de vue (main droite, comme three.js lookAt).
fn regarde(eye: Vec3, cible: Vec3, up: Vec3) -> Mat4 {
    let z = (eye - cible).normalize();
    let x = up.cross(z).normalize();
    let y = z.cross(x);
    Mat4::from_cols_array(&[x.x, y.x, z.x, 0.0, x.y, y.y, z.y, 0.0, x.z, y.z, z.z, 0.0, -x.dot(eye), -y.dot(eye), -z.dot(eye), 1.0])
}

/// Projection en perspective, profondeur 0..1 (wgpu).
fn perspective(fov: f32, aspect: f32, near: f32, far: f32) -> Mat4 {
    let f = 1.0 / (fov / 2.0).tan();
    Mat4::from_cols_array(&[f / aspect, 0.0, 0.0, 0.0, 0.0, f, 0.0, 0.0, 0.0, 0.0, far / (near - far), -1.0, 0.0, 0.0, near * far / (near - far), 0.0])
}
