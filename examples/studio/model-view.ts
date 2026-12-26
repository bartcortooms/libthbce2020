// The scale model under the sun: white card, thin ink lines and one light, as an architect sets it on a turntable to see
// where the shadows fall. The light comes from where the sun stands. A lit face shows exactly the colour it was given, so
// that the key beside the picture can be read on it; in the shade the same colour is cooler and darker.
//
// One drawing context serves every model of the page: each view is copied to a canvas of its own.
import { cardOf } from './colours.ts'
import {
  type BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  LinearSRGBColorSpace,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShaderMaterial,
  ShapeUtils,
  UniformsLib,
  UniformsUtils,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer
} from 'three'
import { palette } from './color.ts'
import { h } from './dom.ts'
import { PLINTH_DEPTH } from './house-measures.ts'
import { facing, modelOf } from './model-parts.ts'
import type { Rgb } from './color.ts'
import type { Massing } from './model.ts'
import type { Model, Piece, Vec, Veil } from './model-parts.ts'

const rad = Math.PI / 180
/** Where the sun stands, in degrees: its height, its direction from the south, positive to the west, and at which hour of the year. */
export type Sun = readonly [height: number, from: number, hour?: number]
/** What the model shows at one moment. */
export interface Sight {
  /** How the model is turned, in degrees: at 0 one looks to the north. */
  azimuth: number
  /** How high one stands above it. */
  tilt?: number
  sun: Sun
  /** The part of the windows behind a closed shutter, from 0 to 1. */
  shut?: number
  /** How far the windows are open, from 0 to 1. */
  ajar?: number
  colour: (id: string) => string
  /** The part that is pointed at. */
  on?: ((id: string) => boolean) | undefined
}
/** Where the house has to fit within the canvas, in pixels. */
export interface Box {
  x: number
  y: number
  width: number
  height: number
}

let renderer: WebGLRenderer | null | undefined
/** The one drawing context, or nothing where the browser has none: the page then draws the house in lines. */
function context() {
  if (renderer !== undefined) return renderer
  try {
    renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFShadowMap
    // The colours are those of the palette, as they are.
    renderer.outputColorSpace = LinearSRGBColorSpace
    renderer.setClearColor(0, 0)
    renderer.domElement.addEventListener('webglcontextlost', event => event.preventDefault())
  } catch {
    renderer = null
  }
  return renderer
}
export const hasModel = () => !globalThis.location?.search.includes('traits') && Boolean(context())

const numbers = (colour: string): Rgb =>
  colour.startsWith('#')
    ? [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16) / 255)
    : colour
        .match(/[\d.]+/g)!
        .slice(0, 3)
        .map(value => Number(value) / 255)
const triple = (colour: string) => new Vector3(...(numbers(colour) as [number, number, number]))

const vertex = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
varying vec3 vWay;
varying vec3 vSpot;
void main() {
  #include <beginnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <project_vertex>
  #include <worldpos_vertex>
  #include <shadowmap_vertex>
  vWay = normalize(mat3(modelMatrix) * normal);
  vSpot = (modelMatrix * vec4(transformed, 1.)).xyz;
}`
const shadows = /* glsl */ `
#include <common>
#include <packing>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>`
/** The most screens that the ground can be in the shade of. */
const most = 8
/** Whether the sun of a place is behind a wall without end: its direction out, how far it stands and how high it is. */
const veiled = /* glsl */ `
float veiled(vec4 veil, vec3 spot, vec3 sun) {
  float across = dot(veil.xy, sun.xy), before = veil.z - dot(veil.xy, spot.xy);
  if (veil.w <= 0. || across < 1e-4 || before <= 0.) return 0.;
  return smoothstep(-.04, .04, veil.w - spot.z - sun.z * before / across);
}`
const card = /* glsl */ `
uniform vec4 veil;
uniform vec3 colour;
uniform vec3 shade;
uniform vec3 sun;
uniform float day;
uniform float foot;
varying vec3 vWay;
varying vec3 vSpot;
${shadows}
${veiled}
void main() {
  vec3 way = normalize(vWay) * (gl_FrontFacing ? 1. : -1.);
  float towards = dot(way, sun);
  float lit = day * smoothstep(0., .12, towards) * getShadowMask() * (1. - veiled(veil, vSpot, sun));
  // In the shade the sky still gives more to what looks up.
  vec3 dim = shade * mix(.9, 1.04, way.z * .5 + .5);
  float ground = mix(.93, 1., smoothstep(foot - .1, foot + .9, vSpot.z));
  gl_FragColor = vec4(colour * mix(dim * ground, vec3(mix(.955, 1., clamp(towards * 1.4, 0., 1.))), lit), 1.);
}`
const table = /* glsl */ `
uniform vec4 veils[${most}];
uniform float sides[${most}];
uniform float around;
uniform vec3 sun;
uniform vec3 colour;
uniform float day;
uniform float reach;
uniform vec2 rim;
uniform vec2 plan[24];
uniform int corners;
varying vec3 vWay;
varying vec3 vSpot;
${shadows}
${veiled}
float apart(vec2 p) {
  float d = dot(p - plan[0], p - plan[0]), s = 1.;
  for (int i = 0; i < 24; i++) {
    if (i >= corners) break;
    int j = i == 0 ? corners - 1 : i - 1;
    vec2 e = plan[j] - plan[i], w = p - plan[i];
    vec2 b = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= plan[i].y, p.y < plan[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}
void main() {
  float far = length(vSpot.xy) / reach;
  float taken = 1. - getShadowMask();
  // Only before the side that it stands in front of, where its shade is counted, and where the horizon shows what it is.
  for (int i = 0; i < ${most}; i++)
    if (around > 0. && dot(veils[i].xy, vSpot.xy) > sides[i]) taken = max(taken, veiled(veils[i], vSpot, sun));
  float fallen = day * taken * .3 * (1. - smoothstep(rim.x, rim.y, far));
  // Close to the house the table sees less sky.
  float close = .2 * exp(-max(0., apart(vSpot.xy)) * 1.9);
  float dark = 1. - (1. - fallen) * (1. - close);
  gl_FragColor = vec4(colour * dark, dark);
}`

const lights = () => UniformsUtils.clone(UniformsLib.lights) as Record<string, { value: unknown }>
const stuffs: Partial<Record<Piece['stuff'], keyof typeof palette>> = {
  trim: 'card',
  reveal: 'card-deep',
  frame: 'card',
  shutter: 'card-shutter',
  door: 'card-shutter',
  neutral: 'card-plain',
  soil: 'card-soil'
}

/** Two triangles or more for a flat outline with holes, all on the plane of the first. */
function fillOf({ points, holes = [] }: Piece) {
  const n = facing(points),
    [ax, ay, az] = n.map(Math.abs),
    // The plane it is seen best on.
    [u, v] = az >= ax && az >= ay ? [0, 1] : ax >= ay ? [1, 2] : [0, 2],
    flat = (ring: Vec[]) => ring.map(p => new Vector2(p[u], p[v])),
    outline = flat(points),
    rings = holes.map(flat),
    turned = ShapeUtils.isClockWise(outline),
    order = <Item>(ring: Item[], clockwise: boolean, wanted: boolean) =>
      clockwise === wanted ? ring : ring.toReversed(),
    all = [
      order(points, turned, false),
      ...holes.map((hole, i) => order(hole, ShapeUtils.isClockWise(rings[i]), true))
    ],
    faces = ShapeUtils.triangulateShape(
      order(outline, turned, false),
      rings.map(ring => order(ring, ShapeUtils.isClockWise(ring), true))
    ),
    spots = all.flat(),
    at = faces.flatMap(([a, b, c]) => (turned ? [a, c, b] : [a, b, c]).flatMap(i => spots[i])),
    geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(at, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(Array.from({ length: at.length / 3 }, () => n).flat(), 3))
  return geometry
}
const loop = (points: readonly Vec[]) => points.flatMap((p, i) => [...p, ...points[(i + 1) % points.length]])
function linesOf(spots: number[], material: LineBasicMaterial) {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(spots, 3))
  return new LineSegments(geometry, material)
}
const flatOf = ([x, y]: Vec) => new Vector2(x, y)
const inked = (colour: keyof typeof palette, opacity: number) =>
  new LineBasicMaterial({ color: new Color(...numbers(palette[colour])), transparent: opacity < 1, opacity })

interface Part {
  piece: Piece
  mesh: Mesh<BufferGeometry, ShaderMaterial>
}
/** The three-dimensional scene of one house. */
function build(model: Model, rotation: number) {
  /** Where a long shadow fades out, in times the radius of the house: at the horizon when that is drawn. */
  const rim = new Vector2(1.25, 1.85)
  const scene = new Scene(),
    plot = new Group(),
    house = new Group(),
    sun = new DirectionalLight(0xffffff, 1),
    shared = {
      shade: { value: triple(palette.shade) },
      sun: { value: new Vector3(0, 0, 1) },
      day: { value: 1 },
      around: { value: 0 },
      foot: { value: -PLINTH_DEPTH }
    },
    parts: Part[] = [],
    ink: number[] = [],
    pale: number[] = []
  house.position.set(-model.centre[0], -model.centre[1], 0)
  plot.rotation.z = -rotation * rad
  plot.add(house)
  scene.add(plot)
  // The screens in the measures of the scene, where the house is turned.
  const turned = model.veils.map(({ out }) => new Vector2(...out).rotateAround(new Vector2(), -rotation * rad)),
    moved = model.veils.map(({ out }) => out[0] * model.centre[0] + out[1] * model.centre[1]),
    veils = model.veils.map(({ limit, height }, i) => new Vector4(turned[i].x, turned[i].y, limit - moved[i], height)),
    none = new Vector4()
  for (const piece of model.pieces) {
    const material = new ShaderMaterial({
        uniforms: {
          ...lights(),
          ...shared,
          veil: { value: piece.veil === undefined ? none : veils[piece.veil] },
          colour: { value: triple(palette[stuffs[piece.stuff] ?? cardOf(piece.id, model)]) }
        },
        vertexShader: vertex,
        fragmentShader: card,
        lights: true,
        side: DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1
      }),
      mesh = new Mesh(fillOf(piece), material)
    mesh.castShadow = mesh.receiveShadow = true
    house.add(mesh)
    parts.push({ piece, mesh })
    if (piece.falls) {
      // Its own line has to fall with it.
      mesh.add(linesOf(loop(piece.points), inked('ink', 0.55)))
    } else if (!piece.plain)
      (piece.guess ? pale : ink).push(...loop(piece.points), ...(piece.holes ?? []).flatMap(loop))
  }
  house.add(linesOf(ink, inked('ink', 0.62)), linesOf(pale, inked('mark', 0.9)))
  house.add(
    linesOf(
      model.courses.flatMap(({ points }) => points.flat()),
      inked('ink', 0.16)
    )
  )
  // A joined house is there by its edges and by its shadow.
  const unseen = new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide })
  for (const piece of model.beside) {
    const mesh = new Mesh(fillOf(piece), unseen)
    mesh.castShadow = true
    house.add(mesh)
  }
  house.add(linesOf(model.stubs.flat(2), inked('mark', 0.9)))
  // The table, which only shows what falls on it.
  const outline = model.pieces.filter(({ id, stuff }) => id === 'floor' && stuff === 'face').at(-1)!.points,
    plan = Array.from({ length: 24 }, (_, i) => flatOf(outline[i] ?? outline[0]))
  for (const spot of plan) spot.sub(new Vector2(...model.centre)).rotateAround(new Vector2(), -rotation * rad)
  const ground = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      uniforms: {
        ...lights(),
        ...shared,
        veils: { value: Array.from({ length: most }, (_, i) => veils[i] ?? none) },
        sides: { value: Array.from({ length: most }, (_, i) => (veils[i] ? model.veils[i].side - moved[i] : 0)) },
        colour: { value: triple(palette.cast) },
        reach: { value: model.radius },
        rim: { value: rim },
        plan: { value: plan },
        corners: { value: Math.min(24, outline.length) }
      },
      vertexShader: vertex,
      fragmentShader: table,
      lights: true,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false
    })
  )
  ground.scale.setScalar(model.radius * 8)
  ground.position.z = -PLINTH_DEPTH - 0.01
  ground.receiveShadow = true
  ground.renderOrder = -1
  scene.add(ground)

  // Always, also when it is down and `day` takes its shadows away: without them the shaders are other ones.
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0008
  sun.shadow.normalBias = 0.025
  sun.shadow.radius = 2.2
  const reach = Math.max(
      0,
      ...model.beside.flatMap(({ points }) =>
        points.map(([x, y]) => Math.hypot(x - model.centre[0], y - model.centre[1]))
      )
    ),
    span = Math.max(model.radius, model.top, reach) * 1.12,
    { camera } = sun.shadow
  Object.assign(camera, { left: -span, right: span, top: span, bottom: -span, near: 0.1, far: model.radius * 24 })
  camera.updateProjectionMatrix()
  scene.add(sun, sun.target)
  sun.target.position.set(0, 0, model.top / 2)
  return { scene, house, plot, sun, shared, parts, rim, veils, turned }
}
/** Towards the sun, with x to the east and y to the north. */
export const wayTo = ([height, from]: Sun) =>
  new Vector3(
    -Math.sin(from * rad) * Math.cos(height * rad),
    -Math.cos(from * rad) * Math.cos(height * rad),
    Math.sin(height * rad)
  )

/** Trees without leaves give no shade. Where no hour is given they have them. */
export const shades = ({ leaves }: Pick<Veil, 'leaves'>, hour?: number) =>
  !leaves || hour === undefined || (hour > leaves.fromHour && hour < leaves.toHour)

const shut = 0.13
export type ModelView = ReturnType<typeof modelView>
export function modelView(massing: Massing) {
  const model = modelOf(massing),
    made = build(model, massing.rotation ?? 0),
    camera = new PerspectiveCamera(20, 1, 1, 4000),
    canvas = h('canvas.model'),
    paper = canvas.getContext('2d')!,
    ray = new Raycaster()
  camera.up.set(0, 0, 1)
  let width = 0,
    height = 0,
    box: Box = { x: 0, y: 0, width: 0, height: 0 },
    /** What the camera has to keep in: the house, and a dome of so many times its radius where the sun goes round it. */
    dome = 0
  /** Stands where the whole house fits its box however it is turned, and puts it in the middle of it. */
  function aim(azimuth: number, tilt: number) {
    const look = new Vector3(0, 0, model.top / 2),
      turn = azimuth * rad,
      way = new Vector3(
        -Math.sin(turn) * Math.cos(tilt * rad),
        -Math.cos(turn) * Math.cos(tilt * rad),
        Math.sin(tilt * rad)
      ),
      half = Math.tan((camera.fov / 2) * rad)
    // Seen from this side, how far a turning house reaches to the left, up and down, in tangents.
    const spans = (far: number) => {
      const eye = way.clone().multiplyScalar(far).add(look),
        right = new Vector3().crossVectors(way.clone().negate(), camera.up).normalize(),
        over = new Vector3().crossVectors(right, way.clone().negate()),
        out = { side: 0, low: 0, high: 0 }
      const wide = model.radius * dome,
        rings = [
          [Math.max(model.radius, wide), -PLINTH_DEPTH],
          [model.radius, model.top],
          ...(dome ? [[wide * 0.42, wide * 0.91]] : [])
        ]
      for (let i = 0; i < 24; i++)
        for (const [round, z] of rings) {
          const p = new Vector3(Math.cos(i * 15 * rad) * round, Math.sin(i * 15 * rad) * round, z).sub(eye),
            deep = -p.dot(way)
          out.side = Math.max(out.side, p.dot(right) / deep)
          out.high = Math.max(out.high, p.dot(over) / deep)
          out.low = Math.min(out.low, p.dot(over) / deep)
        }
      return out
    }
    let near = model.radius * 1.5,
      far = model.radius * 400
    for (let i = 0; i < 26; i++) {
      const middle = Math.sqrt(near * far),
        { side, low, high } = spans(middle),
        // A tangent of `half` is half the height of the canvas.
        px = height / 2 / half
      if (2 * side * px > box.width || (high - low) * px > box.height) near = middle
      else far = middle
    }
    const { low, high } = spans(far),
      px = height / 2 / half
    camera.aspect = width / height
    camera.position.copy(way).multiplyScalar(far).add(look)
    camera.near = Math.max(0.5, far - model.radius * 8)
    camera.far = far + model.radius * 12
    camera.lookAt(look)
    camera.setViewOffset(
      width,
      height,
      width / 2 - (box.x + box.width / 2),
      height / 2 - (box.y + box.height / 2) - ((high + low) / 2) * px,
      width,
      height
    )
    camera.updateMatrixWorld()
  }
  /** Where a place of the plot stands on the canvas, in pixels, and how far it lies behind. */
  function spot(at: Vector3 | Vec): [x: number, y: number, deep: number] {
    const p = (Array.isArray(at) ? new Vector3(...at) : at.clone()).project(camera)
    return [((p.x + 1) / 2) * width, ((1 - p.y) / 2) * height, p.z]
  }
  /** The same for a place given in the measures of the house. */
  const inHouse = (at: Vec) => spot(made.house.localToWorld(new Vector3(...at)))

  function setShutters(share: number) {
    for (const { piece, mesh } of made.parts) {
      if (!piece.falls) continue
      const { from, to, aside = [0, 0] } = piece.falls,
        up = 1 - Math.max(shut, share)
      mesh.visible = from > to
      if (mesh.userData.up === up) continue
      mesh.userData.up = up
      // The slats hang from the lintel, in the plane of their window.
      for (const { geometry } of [mesh, ...(mesh.children as LineSegments[])]) {
        const spots = geometry.getAttribute('position') as BufferAttribute,
          open = (geometry.userData.open ??= spots.array.slice()) as Float32Array
        for (let i = 0; i < spots.count; i++) {
          const [x, y, z] = open.subarray(3 * i, 3 * i + 3),
            rises = (from - z) * up
          spots.setXYZ(i, x - aside[0] * rises, y - aside[1] * rises, z + rises)
        }
        spots.needsUpdate = true
        geometry.computeBoundingSphere()
      }
    }
  }
  /** Turns or slides every leaf of the windows. */
  function setLeaves(share: number) {
    for (const { piece, mesh } of made.parts) {
      const { leaf } = piece
      if (!leaf) continue
      if ('slide' in leaf) mesh.position.set(...leaf.slide).multiplyScalar(share)
      else {
        const turn = 82 * rad * share * leaf.way,
          [x, y] = leaf.hinge
        mesh.rotation.z = turn
        mesh.position.set(x - x * Math.cos(turn) + y * Math.sin(turn), y - x * Math.sin(turn) - y * Math.cos(turn), 0)
      }
    }
  }
  /** One edge, without the stretches that the house stands before. */
  function strokeSeen(from: Vector3, to: Vector3) {
    const count = Math.max(1, Math.min(32, Math.ceil(from.distanceTo(to) / 0.4))),
      at = (share: number) => spot(from.clone().lerp(to, share)).slice(0, 2) as [number, number]
    let drawing = false
    for (let i = 0; i < count; i++) {
      // An edge lies in the faces it belongs to: only what stands clearly before it hides it.
      const seen = !hidden(from.clone().lerp(to, (i + 0.5) / count), 0.9)
      if (seen && !drawing) paper.moveTo(...at(i / count))
      if (seen) paper.lineTo(...at((i + 1) / count))
      drawing = seen
    }
  }
  function strokeParts(on: (id: string) => boolean) {
    const eye = camera.position
    paper.strokeStyle = palette.accent
    paper.lineWidth = 2
    paper.lineJoin = 'round'
    for (const { piece } of made.parts) {
      if (!piece.id || !on(piece.id) || !['face', 'glass', 'seam'].includes(piece.stuff)) continue
      const first = made.house.localToWorld(new Vector3(...piece.points[0])),
        way = new Vector3(...facing(piece.points)).transformDirection(made.house.matrixWorld)
      if (way.dot(eye.clone().sub(first)) <= 0) continue
      const corners = piece.points.map(p => made.house.localToWorld(new Vector3(...p)))
      paper.beginPath()
      // A floor or a low roof goes on under the walls that stand on it: there its edge is not drawn.
      if (way.z > 0.3) corners.forEach((from, i) => strokeSeen(from, corners[(i + 1) % corners.length]))
      else {
        corners.forEach((p, i) => paper[i ? 'lineTo' : 'moveTo'](...(spot(p).slice(0, 2) as [number, number])))
        paper.closePath()
      }
      paper.stroke()
    }
  }
  /** Whether the house stands between the eye and a place. */
  function hidden(at: Vector3, slack = 0) {
    made.scene.updateMatrixWorld()
    const way = at.clone().sub(camera.position)
    ray.set(camera.position, way.clone().normalize())
    return ray
      .intersectObjects(made.parts.map(({ mesh }) => mesh))
      .some(({ distance }) => distance < way.length() - slack)
  }
  return {
    canvas,
    model,
    /** The directions of the screens, as the house stands. */
    ways: made.turned,
    spot,
    inHouse,
    hidden,
    width: () => width,
    /** The room of the picture and of the house in it, with the dome of the sun around it when there is one. */
    size(wide: number, tall: number, place: Box, around = 0) {
      const dpr = Math.min(2, globalThis.devicePixelRatio || 1)
      if (width !== wide || height !== tall) {
        Object.assign(canvas, { width: Math.round(wide * dpr), height: Math.round(tall * dpr) })
        canvas.style.width = wide + 'px'
        canvas.style.height = tall + 'px'
      }
      ;[width, height, box, dome] = [wide, tall, place, around]
      made.shared.around.value = dome
      if (dome) made.rim.set(dome * 0.7, dome)
    },
    draw({ azimuth, tilt = 27, sun, shut: closed = 0, ajar = 0, colour, on }: Sight) {
      const gl = context()
      if (!gl || !width || !height) return
      const dpr = canvas.width / width,
        way = wayTo(sun)
      aim(azimuth, tilt)
      made.shared.sun.value.copy(way)
      made.shared.day.value = Math.min(1, Math.max(0, sun[0] / 4))
      made.sun.position.copy(made.sun.target.position).addScaledVector(way, model.radius * 5)
      setShutters(closed)
      setLeaves(ajar)
      model.veils.forEach((veil, i) => (made.veils[i].w = shades(veil, sun[2]) ? veil.height : 0))
      for (const { piece, mesh } of made.parts)
        if (piece.id && ['face', 'glass', 'seam'].includes(piece.stuff))
          mesh.material.uniforms.colour.value = triple(colour(piece.id))
      gl.setPixelRatio(dpr)
      gl.setSize(width, height, false)
      gl.render(made.scene, camera)
      paper.setTransform(1, 0, 0, 1, 0, 0)
      paper.clearRect(0, 0, canvas.width, canvas.height)
      paper.drawImage(gl.domElement, 0, 0)
      paper.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (on) strokeParts(on)
    },
    /** The part of the house under a place of the canvas. */
    pick(x: number, y: number) {
      ray.setFromCamera(new Vector2((2 * x) / width - 1, 1 - (2 * y) / height), camera)
      const [hit] = ray.intersectObjects(
        made.parts.map(({ mesh }) => mesh),
        false
      )
      return hit && made.parts.find(({ mesh }) => mesh === hit.object)?.piece.id
    },
    free() {
      made.scene.traverse(node => {
        if (!(node instanceof Mesh || node instanceof LineSegments)) return
        node.geometry.dispose()
        ;(node.material as ShaderMaterial).dispose()
      })
      made.sun.shadow.map?.dispose()
    }
  }
}
