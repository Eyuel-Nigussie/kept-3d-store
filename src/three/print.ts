import * as THREE from "three";

/**
 * The "printed card" look: at uFlat = 1 a model is shaded like an ink-and-wash illustration on paper; at 0 it is the
 * real photoreal material. Ported from the original pop-out card. One shared set of uniforms: only one card is open
 * at a time, and everything else on the site leaves uFlat at 0, where the shader does nothing.
 */
export const PRINT = {
  uFlat: { value: 0 },
  /** 0: the model is pressed flat onto the paper (each point slid along its view ray onto one plane, so it looks
   *  exactly like the print); 1: full depth. uPivotZ is that plane's view-space depth. */
  uDepth: { value: 1 },
  uPivotZ: { value: -3 },
  uPaperCol: { value: new THREE.Color("#efeae1") },
  uInkCol: { value: new THREE.Color("#34332f") },
};

export function patchPrint(m: THREE.Material) {
  const mm = m as THREE.MeshStandardMaterial;
  if (!mm || !(mm.isMeshStandardMaterial || (mm as unknown as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial)) return;
  if (mm.userData.printPatched) return;
  mm.userData.printPatched = true;
  // Glass is pressed flat with the rest but keeps its look, so the print of what is behind it (a dial) shows through.
  const ph = mm as unknown as THREE.MeshPhysicalMaterial;
  const shade = !(ph.transmission > 0 || (mm.transparent && mm.opacity < 0.6));
  const prev = mm.onBeforeCompile;
  mm.onBeforeCompile = (shader, renderer) => {
    prev?.call(mm, shader, renderer);
    shader.uniforms.uFlat = PRINT.uFlat;
    shader.uniforms.uDepth = PRINT.uDepth;
    shader.uniforms.uPivotZ = PRINT.uPivotZ;
    shader.uniforms.uPaperCol = PRINT.uPaperCol;
    shader.uniforms.uInkCol = PRINT.uInkCol;
    shader.vertexShader =
      "varying vec3 vPrintObjNormal;\nuniform float uDepth;\nuniform float uPivotZ;\n" +
      shader.vertexShader
        .replace(
          "#include <beginnormal_vertex>",
          "#include <beginnormal_vertex>\nvPrintObjNormal = normalize(normalMatrix * objectNormal);",
        )
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
if (uDepth < 0.999) {
    vec3 onPaper = mvPosition.xyz * (uPivotZ / min(mvPosition.z, -0.0001));
    mvPosition.xyz = mix(onPaper, mvPosition.xyz, uDepth);
    gl_Position = projectionMatrix * mvPosition;
}`,
        );
    if (!shade) return;
    shader.fragmentShader =
      "varying vec3 vPrintObjNormal;\nuniform float uFlat;\nuniform vec3 uPaperCol;\nuniform vec3 uInkCol;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `if (uFlat > 0.001) {
    vec3 sn = normalize(vPrintObjNormal);
    float drawShade = clamp(dot(sn, normalize(vec3(-0.46, 0.76, 0.45))) * 0.5 + 0.5, 0.0, 1.0);
    float rim = (1.0 - smoothstep(0.05, 0.32, abs(sn.z))) * 0.7;
    float hatchA = sin((gl_FragCoord.x + gl_FragCoord.y) * 0.58) * 0.5 + 0.5;
    float hatchB = sin((gl_FragCoord.x - gl_FragCoord.y) * 0.50) * 0.5 + 0.5;
    float shadeMask = 1.0 - smoothstep(0.20, 0.68, drawShade);
    float hatch = shadeMask * (1.0 - smoothstep(0.30, 0.78, hatchA)) * 0.24;
    float crossH = (1.0 - smoothstep(0.08, 0.36, drawShade)) * (1.0 - smoothstep(0.34, 0.78, hatchB)) * 0.14;
    float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
    vec3 softPigment = mix(vec3(lum), diffuseColor.rgb, 0.68);
    vec3 flatCol = mix(uPaperCol, softPigment, 0.84) * mix(0.72, 1.05, drawShade);
    float ink = clamp(rim * 0.85 + hatch + crossH, 0.0, 0.9);
    flatCol = mix(flatCol, uInkCol, ink);
    outgoingLight = mix(outgoingLight, flatCol, uFlat);
}
#include <opaque_fragment>`,
      );
  };
  const prevKey = mm.customProgramCacheKey?.bind(mm);
  mm.customProgramCacheKey = () => (prevKey ? prevKey() : "") + "|print-v4";
  mm.needsUpdate = true;
}

export const patchAll = (m: THREE.Material | THREE.Material[]) => (Array.isArray(m) ? m.forEach(patchPrint) : patchPrint(m));
