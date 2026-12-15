// Peint les fonds de dist/walls (images originales, calculées).
// swiftc -O -wmo tools/fonds.swift -o /tmp/fonds && /tmp/fonds 2560 1600 dist/walls

import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
import simd

typealias V = SIMD3<Float>
func rgb(_ h: UInt32) -> V { V(Float((h>>16)&255), Float((h>>8)&255), Float(h&255))/255 }
func lin(_ h: UInt32) -> V { let c = rgb(h); return c*c }
func mix(_ a: V,_ b: V,_ t: Float) -> V { a + (b-a)*t }
func clamp01(_ x: Float) -> Float { min(max(x,0),1) }
func sstep(_ a: Float,_ b: Float,_ x: Float) -> Float { let t = clamp01((x-a)/(b-a)); return t*t*(3-2*t) }
func hash(_ x: Int32,_ y: Int32) -> Float {
  var h = UInt32(bitPattern: x &* 374761393 &+ y &* 668265263); h = (h ^ (h >> 13)) &* 1274126177
  return Float((h ^ (h >> 16)) & 0xffffff)/Float(0xffffff)
}
func noise(_ x: Float,_ y: Float) -> Float {
  let ix = floor(x), iy = floor(y); var fx = x-ix, fy = y-iy
  fx = fx*fx*(3-2*fx); fy = fy*fy*(3-2*fy)
  let a = Int32(ix), b = Int32(iy)
  let u = hash(a,b) + (hash(a+1,b)-hash(a,b))*fx, v = hash(a,b+1) + (hash(a+1,b+1)-hash(a,b+1))*fx
  return u + (v-u)*fy
}
func fbm(_ x: Float,_ y: Float,_ o: Int) -> Float {
  var s: Float = 0, a: Float = 0.5, px = x, py = y
  for _ in 0..<o { s += a*noise(px,py); let nx = 1.6*px - 1.2*py, ny = 1.2*px + 1.6*py; px = nx+1.7; py = ny+9.2; a *= 0.5 }
  return s
}
func ridged(_ x: Float,_ y: Float,_ o: Int) -> Float {
  var s: Float = 0, a: Float = 0.5, px = x, py = y, w: Float = 1
  for _ in 0..<o { var n = 1 - abs(noise(px,py)*2-1); n *= n; s += a*n*w; w = clamp01(n*1.8); let nx = 1.6*px - 1.2*py, ny = 1.2*px + 1.6*py; px = nx+3.1; py = ny+1.3; a *= 0.52 }
  return s
}

struct Sky { var zenith: V; var mid: V; var horizon: V; var sun: V; var sunCol: V; var clouds: Float; var cloudLit: V; var cloudDark: V; var disc: Float }
func sky(_ d: V,_ k: Sky) -> V {
  let y = max(d.y, 0)
  var c = mix(k.horizon, k.mid, sstep(0.0, 0.16, y)); c = mix(c, k.zenith, sstep(0.12, 0.62, y))
  let s = max(dot(d, k.sun), 0)
  c += k.sunCol * (0.22*pow(s,6) + 0.5*pow(s,48) + 1.2*pow(s,600))
  if s > 0.99955 { c = mix(c, k.sunCol*6, k.disc) }
  if k.clouds > 0 && d.y > 0.004 {
    let px = d.x/(d.y+0.07), pz = d.z/(d.y+0.07)
    let warp = fbm(px*0.35, pz*0.35, 4)
    let n = fbm(px*0.55 + warp*2.2, pz*1.5 + warp, 7)
    let cov = sstep(1.0-k.clouds, 1.0-k.clouds+0.28, n) * sstep(0.004, 0.07, d.y)
    if cov > 0 {
      let n2 = fbm(px*0.55 + warp*2.2 + k.sun.x*0.12, pz*1.5 + warp + 0.16, 6)
      let lit = clamp01((n - n2)*5 + 0.45 + pow(s,8)*0.6)
      c = mix(c, mix(k.cloudDark, k.cloudLit + k.sunCol*pow(s,10)*0.8, lit), cov*0.92)
    }
  }
  return c
}

enum Kind { case alps, hills, dunes, sea, aurora, forest, snow, silk }
struct Scene { var name: String; var kind: Kind; var sky: Sky; var cam: V; var pitch: Float; var fov: Float; var fog: V; var fogDensity: Float; var exposure: Float }

func height(_ kind: Kind,_ x: Float,_ z: Float,_ o: Int) -> Float {
  switch kind {
  case .alps:
    let open = sstep(0.35, 4.2, abs(x + 1.0*sin(z*0.23))) + sstep(9.5, 19, z)
    let h = ridged(x*0.21+11.3, z*0.21+3.7, o)
    return (h*4.9 - 1.0) * min(open,1) - 0.22
  case .snow:
    let open = sstep(0.5, 5.2, abs(x - 0.9*sin(z*0.19 + 1.3))) + sstep(11, 24, z)
    let h = ridged(x*0.19+27.1, z*0.19+14.9, o)
    return (h*5.2 - 1.15) * min(open,1) - 0.24
  case .aurora:
    let open = sstep(0.6, 7.0, abs(x + 1.4*sin(z*0.17))) + sstep(14, 30, z)
    let h = ridged(x*0.16+11.3, z*0.16+3.7, o)
    return (h*4.6 - 1.05) * min(open,1) - 0.25
  case .hills:
    let a = fbm(x*0.11+4.1, z*0.11+8.3, min(o,5))
    return (a-0.46)*4.2 + (o > 5 ? fbm(x*2.3, z*2.3, 3)*0.04 : 0)
  case .dunes:
    let w = fbm(x*0.07+2, z*0.07+5, 4)*3.4
    let u = x*0.13 + z*0.085 + w
    let s = u - floor(u)
    let d = s < 0.72 ? pow(s/0.72, 1.35) : 1 - sstep(0.72, 1.0, s)
    let amp = 0.35 + 1.5*fbm(x*0.05+9, z*0.05+1, 3)
    return d*amp*1.15 - 0.55
  default: return -10
  }
}
func march(_ kind: Kind,_ ro: V,_ rd: V,_ far: Float,_ o: Int) -> Float {
  var t: Float = 0.05, last: Float = 0.05
  let top: Float = 4.6
  while t < far {
    let p = ro + rd*t
    if p.y > top && rd.y > 0 { break }
    let d = p.y - height(kind, p.x, p.z, o)
    if d < 0.0015*t {
      var a = last, b = t
      for _ in 0..<5 { let m = (a+b)/2; let q = ro + rd*m; if q.y < height(kind,q.x,q.z,o) { b = m } else { a = m } }
      return b
    }
    last = t
    t += max(d*0.34, 0.008 + t*0.0022)
  }
  return -1
}
func normal(_ kind: Kind,_ p: V,_ t: Float) -> V {
  let e = max(0.003, t*0.0012)
  return normalize(V(height(kind,p.x-e,p.z,9) - height(kind,p.x+e,p.z,9), 2*e, height(kind,p.x,p.z-e,9) - height(kind,p.x,p.z+e,9)))
}
func shadow(_ kind: Kind,_ p: V,_ l: V) -> Float {
  var res: Float = 1, t: Float = 0.06
  for _ in 0..<60 {
    let q = p + l*t; let d = q.y - height(kind,q.x,q.z,5)
    res = min(res, 9*d/t); if res < 0.001 || q.y > 4.6 { break }
    t += max(0.05, d*0.45)
  }
  return clamp01(res)
}
func aurora(_ d: V) -> V {
  if d.y <= 0.02 { return V(0,0,0) }
  var acc = V(0,0,0)
  for i in 0..<56 {
    let f = Float(i)/56
    let h = 1.0 + f*1.1
    let px = d.x/d.y*h, pz = d.z/d.y*h
    let w = fbm(px*0.22, pz*0.22, 3)*3.6
    let band = 1 - abs(noise(px*0.34 + w, pz*0.16 + w*0.5)*2-1)
    let rays = 0.55 + 0.9*noise(px*5.5 + w*4, pz*0.7)
    let k = pow(band, 14) * rays * (1-f)*(1-f)
    let col = mix(mix(lin(0x3dffa8), lin(0x39a8ff), sstep(0.15,0.55,f)), lin(0xc04dff), sstep(0.45,0.95,f))
    acc += col*k
  }
  return acc * 0.19 * sstep(0.02, 0.16, d.y)
}
func stars(_ d: V) -> V {
  let u = atan2(d.x, d.z)*520, v = d.y*520
  let ix = Int32(floor(u)), iy = Int32(floor(v))
  let r = hash(ix &+ 91, iy &+ 17)
  if r < 0.988 { return V(0,0,0) }
  let cx = hash(ix, iy &+ 5), cy = hash(ix &+ 7, iy)
  let dx = u - Float(ix) - (0.2+0.6*cx), dy = v - Float(iy) - (0.2+0.6*cy)
  let b = pow((r-0.988)/0.012, 5)*1.4 + 0.05
  return mix(lin(0xbfd4ff), lin(0xffe6c4), cx) * b * max(0, 1 - sqrt(dx*dx+dy*dy)*2.6) * sstep(0.02,0.2,d.y)
}
func background(_ sc: Scene,_ d: V) -> V {
  var c = sky(d, sc.sky)
  if sc.name == "nuit" { c += stars(d)*1.3 }
  if sc.kind == .aurora {
    let band = exp(-pow((d.y - 0.55 - d.x*0.35)*4.2, 2))
    c += lin(0x8d93c9)*0.09*band*sstep(0.35,0.75,fbm(d.x*7+3, d.y*9, 6))
    c += stars(d)*(1 + band*1.5) + aurora(d)
  }
  return c
}
func terrainColor(_ sc: Scene,_ p: V,_ t: Float,_ rd: V) -> V {
  let k = sc.kind
  var n = normal(k, p, t)
  var alb = V(0,0,0)
  if k == .alps || k == .aurora || k == .snow {
    let strata = fbm(p.x*1.7, p.y*7 + p.z*0.4, 5)
    alb = mix(lin(0x4a3f42), lin(0x7d6a62), strata)
    let snow = sstep(0.55, 0.85, p.y + (k == .snow ? 0.75 : 0) + fbm(p.x*3,p.z*3,4)*0.9 - 0.45) * sstep(0.45, 0.72, n.y + fbm(p.x*9,p.z*9,3)*0.25 - 0.1)
    let wood = sstep(0.55, 0.15, p.y + fbm(p.x*5,p.z*5,3)*0.3) * sstep(0.5,0.8,n.y)
    alb = mix(alb, lin(0x1f2f24), wood)
    alb = mix(alb, lin(0xe9eef6), snow)
  } else if k == .hills {
    let patch = fbm(p.x*0.9, p.z*0.9, 4)
    alb = mix(lin(0x3f6b2a), lin(0x8da83f), sstep(0.3,0.65,patch))
    alb *= 0.82 + 0.36*noise(p.x*38, p.z*38)
    let woods = sstep(0.5, 0.6, fbm(p.x*0.55+20, p.z*0.55, 5))
    if woods > 0 {
      let crown = noise(p.x*13, p.z*13)
      alb = mix(alb, lin(0x1d3a22)*(0.5+crown*1.1), woods)
      n = normalize(n + V(noise(p.x*13+0.3,p.z*13)-crown, 0, noise(p.x*13,p.z*13+0.3)-crown)*2.2*woods)
    }
    let bloom = sstep(0.62,0.7,fbm(p.x*1.6+40,p.z*1.6,4)) * sstep(0.72,0.9,noise(p.x*55,p.z*55)) * (1-woods)
    alb = mix(alb, lin(0xf4d35e), bloom)
  } else {
    alb = mix(lin(0xc4713f), lin(0xe3a263), fbm(p.x*0.6, p.z*0.6, 4))
    let w = fbm(p.x*0.9, p.z*0.9, 3)*5
    let fade = clamp01(1 - t/16)
    let rip = cos((p.x*0.8 + p.z*1.0)*26 + w*3)
    n = normalize(n + V(0.8,0,1.0)*rip*0.11*fade*sstep(0.6,0.9,n.y))
    alb *= 0.95 + 0.1*noise(p.x*90,p.z*90)*fade
  }
  let l = sc.sky.sun
  let dif = clamp01(dot(n,l))
  let sh = dif > 0 ? shadow(k, p + n*0.01, l) : 0
  let amb = 0.5 + 0.5*n.y
  var c = alb * (sc.sky.sunCol*dif*sh*2.5 + sc.sky.mid*amb*0.75 + sc.sky.horizon*clamp01(-dot(n, V(l.x,0,l.z)))*0.18)
  if k == .dunes { c += sc.sky.sunCol * pow(clamp01(1 + dot(rd,n)), 4) * sh * 0.12 }
  return c
}
func fogged(_ sc: Scene,_ c: V,_ ro: V,_ rd: V,_ t: Float) -> V {
  let fall: Float = sc.kind == .hills ? 2.6 : 1.3
  let k = fall*rd.y
  let dist = abs(k) < 1e-4 ? t : (1 - exp(-k*t))/k
  let low = 1 - exp(-sc.fogDensity * exp(-fall*max(ro.y,0)) * dist)
  let air = 1 - exp(-t*(sc.kind == .alps || sc.kind == .snow ? 0.011 : sc.kind == .hills ? 0.012 : 0.018))
  let s = max(dot(rd, sc.sky.sun), 0)
  let col = sc.fog + sc.sky.sunCol*pow(s,6)*0.35
  return mix(mix(c, sky(normalize(V(rd.x, 0.02, rd.z)), sc.sky), air), col, clamp01(low))
}
func solid(_ sc: Scene,_ ro: V,_ rd: V,_ o: Int) -> V {
  if sc.kind != .sea {
    let t = march(sc.kind, ro, rd, 46, o)
    if t > 0 { return fogged(sc, terrainColor(sc, ro+rd*t, t, rd), ro, rd, t) }
  }
  return background(sc, rd)
}
func waves(_ x: Float,_ z: Float,_ rough: Float) -> Float {
  var h = fbm(x*0.7, z*1.7, 4)*0.5 + fbm(x*2.6+5, z*4.1, 4)*0.16 + noise(x*11, z*15)*0.022
  if rough > 0.5 { h += (1 - abs(noise(x*0.9+2, z*2.3)*2-1))*0.22 }
  return h*rough*0.22
}
func shade(_ sc: Scene,_ rd: V) -> V {
  let ro = sc.cam
  if sc.kind == .forest { return forestShade(sc, rd) }
  if sc.kind == .silk { return silkShade(sc, rd) }
  let water = sc.kind == .sea || sc.kind == .alps || sc.kind == .aurora || sc.kind == .snow
  if water && rd.y < 0 {
    let tw = ro.y / -rd.y
    var hit = false
    if sc.kind != .sea { let tt = march(sc.kind, ro, rd, min(tw,46), 9); hit = tt > 0 && tt < tw }
    if !hit {
      let p = ro + rd*tw
      let rough: Float = sc.kind == .sea ? 1.0 : 0.11 + 0.2*sstep(0.55,0.7,fbm(p.x*0.4, p.z*1.4, 4))
      let e: Float = 0.012 + tw*0.0015
      let h0 = waves(p.x,p.z,rough)
      let calm = 1/(1+tw*0.035)
      let n = normalize(V(-(waves(p.x+e,p.z,rough)-h0)/e*calm, 1, -(waves(p.x,p.z+e,rough)-h0)/e*calm))
      var r = reflect(rd, n: n); r.y = abs(r.y)
      let fres = 0.04 + 0.96*pow(clamp01(1 - dot(-rd, n)), 5)
      let refl = solid(sc, p, r, 6)
      let deep = sc.kind == .sea ? lin(0x0a2b3c) : sc.kind == .aurora ? lin(0x020a12) : lin(0x0d2a33)
      var c = mix(deep, refl*0.93, sc.kind == .sea ? fres : max(fres, 0.55))
      let glint: Float = pow(max(dot(r, sc.sky.sun), Float(0)), Float(260))
      let gain: Float = sc.kind == .sea ? 3.5 : 1.0
      c += sc.sky.sunCol * (glint * gain)
      return fogged(sc, c, ro, rd, min(tw, 60))
    }
  }
  return solid(sc, ro, rd, 9)
}
// Voiles superposés : rubans de couleur, ombre portée et liseré lumineux.
func silkShade(_ sc: Scene,_ rd: V) -> V {
  let x = rd.x/rd.z, y = rd.y/rd.z
  let light = sc.name == "nacre"
  let cols: [V] = light
    ? [lin(0xdfe9ff), lin(0xc9d8ff), lin(0xe6d4f7), lin(0xfbd3e0), lin(0xffe0cc), lin(0xfff0dc), lin(0xf6f4ff)]
    : [lin(0x101a5c), lin(0x2a2f9e), lin(0x5b3bd1), lin(0xb23fc0), lin(0xf0507a), lin(0xff8a4c), lin(0xffc35e)]
  var c = mix(sc.sky.horizon, sc.sky.zenith, sstep(-0.45, 0.45, y + x*0.25))
  for i in 0..<cols.count {
    let fi = Float(i)
    let u = x*0.92 - y*0.38, v = x*0.38 + y*0.92
    let edge = 0.40 - fi*0.135 + 0.13*sin(u*(2.1 + fi*0.23) + fi*1.7) + 0.06*sin(u*5.3 - fi*2.9) + (fbm(u*1.1 + fi*4.2, fi*1.9, 3) - 0.5)*0.16
    let d = edge - v
    c *= 1 - (light ? 0.11 : 0.38)*exp(-pow(max(-d,0)*26, 2))*(d < 0 ? 1 : 0)
    let cover = sstep(-0.0012, 0.0012, d)
    if cover > 0 {
      let next = cols[min(i+1, cols.count-1)]
      var col = mix(cols[i], next, sstep(-0.5, 0.75, u + 0.2*sin(fi*2.2)))
      col *= (light ? 0.93 : 0.62) + (light ? 0.12 : 0.62)*exp(-d*7)
      col *= 1 + (light ? 0.02 : 0.1)*sin(d*90 + u*9 + fi)*exp(-d*14)
      col += mix(cols[min(i+2, cols.count-1)], V(1,1,1), 0.4) * (light ? 0.25 : 0.55) * exp(-d*130)
      c = mix(c, col, cover)
    }
  }
  return c
}
func forestShade(_ sc: Scene,_ rd: V) -> V {
  let x = rd.x/rd.z, y = rd.y/rd.z + sc.pitch
  var c = background(sc, rd)
  let sx = sc.sky.sun.x/sc.sky.sun.z
  for (i, mb) in [(0, Float(0.085)), (1, Float(0.028))] {
    let fi = Float(i)
    let h = mb + (ridged(x*(1.25+fi*0.5)+fi*5+0.4, 2.2+fi, 8) - 0.42)*(0.2 - fi*0.05)
    let cover = sstep(h+0.001, h-0.001, y)
    if cover > 0 {
      let rock = fi == 0 ? lin(0x8d86a8) : lin(0x5f6488)
      var col = rock*(0.9 + 0.25*fbm(x*9, y*22 + x*6, 5))
      col = mix(col, sc.fog, sstep(0.0, 0.13, h-y)*0.85 + 0.12)
      col += sc.sky.sunCol*sstep(0.02, 0.0, h-y)*exp(-pow((x-sx)*2.2,2))*0.35
      c = mix(c, col, cover)
    }
  }
  let layers = 6
  for i in 0..<layers {
    let f = Float(i)/Float(layers-1)
    let depth = 1 - f
    let fi = Float(i)
    let base = -0.028 - 0.36*pow(f, 1.25) + (fbm(x*(1.1+f*0.8) + fi*7.7, fi*3.1, 4) - 0.48)*(0.2 + 0.05*f)
    var top = base - 0.004
    let w = 0.0065 + 0.052*pow(f, 1.6)
    let wob = x/w
    let cell = floor(wob)
    for d in -2...2 {
      let id = Int32(cell) &+ Int32(d)
      if hash(id &+ 101, Int32(i)*7) < 0.14 { continue }
      let cx = cell + Float(d) + 0.5 + (hash(id, Int32(i)) - 0.5)*0.9
      let r = hash(id &+ 31, Int32(i)*13)
      let th = w*(1.6 + 4.2*r*r)
      let ground = base - w*0.5*hash(id &+ 9, Int32(i))
      let q = (y - ground)/th
      if q >= 1 { continue }
      let dx = (wob - cx)*w
      let taper = clamp01(1 - max(q,0))
      let tier = max(q,0)*9 + hash(id, Int32(i) &+ 5)
      let branch = 0.62 + 0.55*(1 - (tier - floor(tier)))
      let rough = (noise(x*1300 + fi, y*700) - 0.5)*w*0.22
      let half = w*(0.16 + 0.62*(0.6+0.4*hash(id, Int32(i) &+ 50))*taper*branch) * sstep(0.0, 0.08, taper)
      if abs(dx) + rough < half { top = max(top, y + 0.002) }
    }
    let cover = sstep(top + 0.0006, top - 0.0006, y)
    if cover > 0 {
      let glow = exp(-pow((x - sx)*1.7, 2))
      let near = mix(lin(0x06161c), lin(0x35586a), pow(depth,1.3))
      var col = mix(near, sc.fog, pow(depth,2.2)*0.7)
      col *= 0.86 + 0.3*noise(x*420 + fi*9, y*260)
      let mist = sstep(0.01, 0.13 + 0.05*f, base - y + 0.035) * (0.2 + 0.95*fbm(x*2.6 + fi*3, y*11, 5)) * (1 - f*0.82)
      col = mix(col, sc.fog + sc.sky.sunCol*glow*0.28, clamp01(mist))
      col += sc.sky.sunCol*glow*depth*0.09
      c = mix(c, col, cover)
    }
  }
  return c
}

let scenes: [Scene] = [
  Scene(name:"dunes", kind:.dunes, sky:Sky(zenith:lin(0x2f4d8f), mid:lin(0x8a86b8), horizon:lin(0xf6b48a), sun:normalize(V(0.75,0.24,0.55)), sunCol:lin(0xffc98a)*1.25, clouds:0.42, cloudLit:lin(0xffc3a0), cloudDark:lin(0x7a6c99), disc:1), cam:V(0,1.45,0), pitch: -0.07, fov:0.62, fog:lin(0xe7a98c), fogDensity:0.025, exposure:1.05),
  Scene(name:"montagnes", kind:.alps, sky:Sky(zenith:lin(0x1f3a75), mid:lin(0x7b8cc4), horizon:lin(0xffc1a0), sun:normalize(V(-0.82,0.2,0.42)), sunCol:lin(0xffb27a)*1.35, clouds:0.46, cloudLit:lin(0xffb9a0), cloudDark:lin(0x5d6399), disc:0), cam:V(0,0.5,0), pitch:0.17, fov:0.66, fog:lin(0x9aa6d0), fogDensity:0.022, exposure:1.08),
  Scene(name:"collines", kind:.hills, sky:Sky(zenith:lin(0x2b6cc4), mid:lin(0x7db9ea), horizon:lin(0xf3ead4), sun:normalize(V(-0.7,0.34,0.5)), sunCol:lin(0xffe6b8)*1.15, clouds:0.47, cloudLit:lin(0xffffff), cloudDark:lin(0x93abc9), disc:0), cam:V(0,1.7,0), pitch: -0.05, fov:0.66, fog:lin(0xd6e6ea), fogDensity:0.024, exposure:1.05),
  Scene(name:"ocean", kind:.sea, sky:Sky(zenith:lin(0x173a6e), mid:lin(0x6b7fb0), horizon:lin(0xffb27d), sun:normalize(V(-0.2,0.085,0.97)), sunCol:lin(0xffc07a)*1.2, clouds:0.52, cloudLit:lin(0xffa585), cloudDark:lin(0x433f6e), disc:1), cam:V(0,0.75,0), pitch:0.07, fov:0.66, fog:lin(0xc99a96), fogDensity:0.006, exposure:1.08),
  Scene(name:"aurore", kind:.aurora, sky:Sky(zenith:lin(0x040817), mid:lin(0x0b1736), horizon:lin(0x1d3a55), sun:normalize(V(0.5,0.55,0.35)), sunCol:lin(0x6f8fd0)*0.22, clouds:0, cloudLit:V(0,0,0), cloudDark:V(0,0,0), disc:0), cam:V(0,0.55,0), pitch:0.2, fov:0.74, fog:lin(0x122a40), fogDensity:0.04, exposure:1.25),
  Scene(name:"foret", kind:.forest, sky:Sky(zenith:lin(0x2d4c7c), mid:lin(0x8d93b8), horizon:lin(0xffc79a), sun:normalize(V(0.24,0.075,0.97)), sunCol:lin(0xffc686)*1.05, clouds:0.44, cloudLit:lin(0xffcdb0), cloudDark:lin(0x6d6a92), disc:1), cam:V(0,0,0), pitch: -0.05, fov:0.62, fog:lin(0xb9a9b4), fogDensity:0, exposure:1.02),
  Scene(name:"neige", kind:.snow, sky:Sky(zenith:lin(0x2160b8), mid:lin(0x6fa8e6), horizon:lin(0xdcebf7), sun:normalize(V(-0.75,0.42,0.3)), sunCol:lin(0xfff0d8)*1.15, clouds:0.34, cloudLit:lin(0xffffff), cloudDark:lin(0x9db4d2), disc:0), cam:V(0,0.5,0), pitch:0.17, fov:0.66, fog:lin(0xc3d8ee), fogDensity:0.016, exposure:1.0),
  Scene(name:"nuit", kind:.dunes, sky:Sky(zenith:lin(0x070b22), mid:lin(0x151c45), horizon:lin(0x39446f), sun:normalize(V(0.42,0.2,0.88)), sunCol:lin(0xc4d4ff)*0.34, clouds:0.3, cloudLit:lin(0x47527f), cloudDark:lin(0x121738), disc:1), cam:V(0,1.45,0), pitch: -0.02, fov:0.62, fog:lin(0x27305a), fogDensity:0.025, exposure:1.45),
  Scene(name:"soie", kind:.silk, sky:Sky(zenith:lin(0x070a2a), mid:lin(0x1a1f6a), horizon:lin(0x140c3a), sun:V(0,1,0), sunCol:V(1,1,1), clouds:0, cloudLit:V(0,0,0), cloudDark:V(0,0,0), disc:0), cam:V(0,0,0), pitch:0, fov:0.66, fog:V(0,0,0), fogDensity:0, exposure:1.05),
  Scene(name:"nacre", kind:.silk, sky:Sky(zenith:lin(0xeef2ff), mid:lin(0xe8e4fb), horizon:lin(0xdbe6ff), sun:V(0,1,0), sunCol:V(1,1,1), clouds:0, cloudLit:V(0,0,0), cloudDark:V(0,0,0), disc:0), cam:V(0,0,0), pitch:0, fov:0.66, fog:V(0,0,0), fogDensity:0, exposure:1.0)
]

let args = CommandLine.arguments
let W = Int(args[1])!, H = Int(args[2])!, out = args[3]
let only = Array(args.dropFirst(4))
let SS = 2
for sc in scenes where only.isEmpty || only.contains(sc.name) {
  var buf = [UInt8](repeating: 255, count: W*H*4)
  let started = Date()
  buf.withUnsafeMutableBufferPointer { ptr in
    let p = ptr.baseAddress!
    DispatchQueue.concurrentPerform(iterations: H) { y in
      for x in 0..<W {
        var acc = V(0,0,0)
        for s in 0..<SS {
          let ox = (Float(s)+0.5)/Float(SS), oy = (Float((s*1+1)%SS)+0.5)/Float(SS)
          let u = ((Float(x)+ox)/Float(W)*2-1) * sc.fov
          let v = (1-(Float(y)+oy)/Float(H)*2) * sc.fov*Float(H)/Float(W)
          let pit: Float = sc.kind == .forest ? 0 : sc.pitch
          acc += shade(sc, normalize(V(u, v + pit, 1)))
        }
        var c = acc/Float(SS) * sc.exposure
        c = c*(1 + c*0.22)/(1 + c*0.62)*1.12
        c = V(sqrt(clamp01(c.x)), sqrt(clamp01(c.y)), sqrt(clamp01(c.z)))
        c = mix(c, c*c*(V(3,3,3)-2*c), 0.22)
        let qx = Float(x)/Float(W)-0.5, qy = Float(y)/Float(H)-0.5
        c *= 1 - (sc.name == "nacre" ? 0.08 : 0.34)*(qx*qx+qy*qy)
        let g = (hash(Int32(x), Int32(y)) - 0.5)/150
        let i = (y*W+x)*4
        p[i] = UInt8(clamp01(c.x+g)*255); p[i+1] = UInt8(clamp01(c.y+g)*255); p[i+2] = UInt8(clamp01(c.z+g)*255)
      }
    }
  }
  let ctx = CGContext(data: &buf, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W*4, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  let url = URL(fileURLWithPath: "\(out)/\(sc.name).jpg")
  let dst = CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(dst, ctx.makeImage()!, [kCGImageDestinationLossyCompressionQuality: 0.86] as CFDictionary)
  CGImageDestinationFinalize(dst)
  print(sc.name, String(format: "%.0fs", Date().timeIntervalSince(started)))
}
