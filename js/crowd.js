// A crowd drawn in a handful of calls. Every infected keeps its own rig (so each one walks, swings and falls for real), but
// instead of twenty meshes apiece the part matrices go into one texture and the whole horde is a few instanced bodies.
import * as THREE from '../three.module.js';
import { bodyParts } from './blocks.js';
const ROW = 48, TINT = 45;
const HEAD = 'attribute float part; attribute float slot; uniform highp sampler2D uB; varying vec3 vTint;\n';
const FETCH = 'int cr=int(slot+.5), cc=int(part+.5)*3; mat4 pm=transpose(mat4(texelFetch(uB,ivec2(cc,cr),0),texelFetch(uB,ivec2(cc+1,cr),0),texelFetch(uB,ivec2(cc+2,cr),0),vec4(0.,0.,0.,1.)));\n';
function merged(P) { // all parts of a body in one buffer, each vertex knowing which part it belongs to
  let n = 0; for (const g of P) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 4), part = new Float32Array(n); let o = 0;
  P.forEach((g, i) => { const c = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 4); part.fill(i, o, o + c); o += c; });
  const r = new THREE.InstancedBufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(pos, 3)); r.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); r.setAttribute('color', new THREE.BufferAttribute(col, 4)); r.setAttribute('part', new THREE.BufferAttribute(part, 1)); return r;
}
const MERGED = new Map(); // body key -> [close, far]
export function createCrowd(scene, N) {
  const data = new Float32Array(ROW * N * 4), tex = new THREE.DataTexture(data, ROW, N, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const uB = { value: tex }, root = new THREE.Group(); root.matrixAutoUpdate = false; scene.add(root);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: 0 });
  m.onBeforeCompile = s => {
    s.uniforms.uB = uB;
    s.vertexShader = HEAD + s.vertexShader.replace('#include <beginnormal_vertex>', FETCH + 'vTint=texelFetch(uB,ivec2(' + TINT + ',cr),0).rgb; mat3 p3=mat3(pm); vec3 objectNormal=normalize(p3*(normal/vec3(dot(p3[0],p3[0]),dot(p3[1],p3[1]),dot(p3[2],p3[2]))));').replace('#include <begin_vertex>', 'vec3 transformed=(pm*vec4(position,1.)).xyz;');
    s.fragmentShader = 'varying vec3 vTint;\n' + s.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vColor.rgb;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * ( vColor.a * 1.3 + .07 ) + vTint;');
  };
  m.customProgramCacheKey = () => 'crowd1';
  const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  dm.onBeforeCompile = s => { s.uniforms.uB = uB; s.vertexShader = HEAD.replace('varying vec3 vTint;', '') + s.vertexShader.replace('#include <begin_vertex>', FETCH + 'vec3 transformed=(pm*vec4(position,1.)).xyz;'); };
  dm.customProgramCacheKey = () => 'crowdD1';
  const add = (geo, mt) => { const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color', 'part']) g.setAttribute(k, geo.attributes[k]); const at = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('slot', at); g.instanceCount = 0; const o = new THREE.Mesh(g, mt); o.frustumCulled = false; o.matrixAutoUpdate = false; o.visible = false; root.add(o); return { o, g, at, n: 0 }; };
  const V = new Map(); let shadow = null;
  const fr = new THREE.Frustum(), pv = new THREE.Matrix4(), sp = new THREE.Sphere(new THREE.Vector3(), 1.5), list = [];
  return {
    root, list,
    add(b, spec) { // take over drawing this figure
      const key = JSON.stringify(spec); let v = V.get(key);
      if (!v) {
        let mg = MERGED.get(key); if (!mg) MERGED.set(key, mg = [merged(bodyParts(spec, false)), merged(bodyParts(spec, true))]);
        V.set(key, v = [add(mg[0], m), add(mg[1], m)]); for (const q of v) q.o.receiveShadow = true;
        if (!shadow) { shadow = add(mg[1], new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); shadow.o.castShadow = true; shadow.o.customDepthMaterial = dm; }
      }
      b.crowd = v; b.g.matrixWorldAutoUpdate = false; for (const p of b.all) p.layers.set(7); list.push(b);
    },
    // once a frame, after everybody has been posed
    draw(cam) {
      cam.updateMatrixWorld(); fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let row = 0; const C = cam.matrixWorld.elements;
      for (const v of V.values()) v[0].n = v[1].n = 0; if (shadow) shadow.n = 0;
      for (const b of list) {
        if (!b.g.visible) continue; const s = b.g.scale.y, dx = b.pos.x - C[12], dy = b.pos.y - C[13], dz = b.pos.z - C[14], d = dx * dx + dy * dy + dz * dz;
        sp.center.set(b.pos.x, b.pos.y + s, b.pos.z); sp.radius = 1.5 * s; const seen = fr.intersectsSphere(sp), cast = d < 700; if (!seen && !(cast && d < 160)) continue;
        b.g.updateMatrixWorld(true); let k = row * ROW * 4; const all = b.all;
        for (let i = 0; i < all.length; i++) { const e = all[i].matrixWorld.elements; data[k++] = e[0]; data[k++] = e[4]; data[k++] = e[8]; data[k++] = e[12]; data[k++] = e[1]; data[k++] = e[5]; data[k++] = e[9]; data[k++] = e[13]; data[k++] = e[2]; data[k++] = e[6]; data[k++] = e[10]; data[k++] = e[14]; }
        k = (row * ROW + TINT) * 4; const em = b._em || 0, t = b.tint; data[k] = em + (t ? t[0] : 0); data[k + 1] = em + (t ? t[1] : 0); data[k + 2] = em + (t ? t[2] : 0);
        if (seen) { const q = b.crowd[d < 170 ? 0 : 1]; q.at.array[q.n++] = row; } if (cast) shadow.at.array[shadow.n++] = row; row++;
      }
      const fin = q => { q.g.instanceCount = q.n; q.o.visible = q.n > 0; if (q.n) { q.at.needsUpdate = true; } };
      for (const v of V.values()) { fin(v[0]); fin(v[1]); } if (shadow) fin(shadow); if (row) tex.needsUpdate = true;
    },
    show() { for (const o of root.children) { o.visible = true; o.geometry.instanceCount = 1; } }, // so the first horde needs no shader or buffer set-up
    dispose() { scene.remove(root); for (const o of root.children) o.geometry.dispose(); tex.dispose(); m.dispose(); dm.dispose(); list.length = 0; },
  };
}
