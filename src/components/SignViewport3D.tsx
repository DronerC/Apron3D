import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Layers, RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { SignConfig } from '../types/sign';
import { buildSignMeshes } from '../lib/signGeometry';

interface SignViewport3DProps {
  config: SignConfig;
  exploded: number;
  onExplodedChange: (val: number) => void;
  showBuildPlate: boolean;
  onToggleBuildPlate: () => void;
}

type CameraPreset = 'iso' | 'top' | 'side';

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createBambuPeiPlateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Dark textured PEI satin charcoal base
  ctx.fillStyle = '#1E222A';
  ctx.fillRect(0, 0, size, size);

  // Subtle PEI powder-coat micro-grain
  for (let i = 0; i < 9000; i++) {
    const x = (i * 73) % size;
    const y = ((i * 197) + Math.floor(i / 14) * 31) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(x, y, 2, 2);
  }

  // 256mm build plate grid: 10mm minor grid, 50mm major grid
  const pxPerMm = size / 256;
  ctx.lineWidth = 1;
  for (let mm = 0; mm <= 256; mm += 10) {
    const p = mm * pxPerMm;
    const isMajor = mm % 50 === 0;
    ctx.strokeStyle = isMajor ? 'rgba(247, 198, 0, 0.22)' : 'rgba(148, 163, 184, 0.1)';
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Outer perimeter calibration border
  ctx.strokeStyle = 'rgba(247, 198, 0, 0.45)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, size - 16, size - 16);

  // Front edge Bambu 256x256 PEI plate legend
  ctx.fillStyle = 'rgba(226, 232, 240, 0.45)';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('TEXTURED PEI PLATE · 256 × 256 mm', 28, size - 26);

  ctx.textAlign = 'right';
  ctx.fillText('AMS MULTI-COLOR READY', size - 28, size - 26);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function createFilamentRoughnessMap(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Subtle FDM top-layer diagonal ironing/extrusion lines
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  for (let i = -size; i < size * 2; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.needsUpdate = true;
  return tex;
}

export const SignViewport3D: React.FC<SignViewport3DProps> = ({
  config,
  exploded,
  onExplodedChange,
  showBuildPlate,
  onToggleBuildPlate,
}) => {
  const { t } = useTranslation();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>('iso');

  // Mutable refs for zero-teardown reactive updates
  const sceneHandlesRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    signGroup: THREE.Group;
    plateGroup: THREE.Group;
    baseMesh: THREE.Mesh;
    legendMesh: THREE.Mesh;
    accentMesh: THREE.Mesh;
    baseMat: THREE.MeshPhysicalMaterial;
    legendMat: THREE.MeshPhysicalMaterial;
    accentMat: THREE.MeshPhysicalMaterial;
    targetExploded: number;
    currentExploded: number;
    camTargetPos: THREE.Vector3 | null;
    camTargetLook: THREE.Vector3 | null;
    requestRender: () => void;
  } | null>(null);

  const configRef = useRef(config);
  configRef.current = config;

  // Initialize Three.js WebGLRenderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      // 状态里保存 i18n 键而非已翻译文本，保证切换语言时错误提示同步更新
      setWebglError('viewport.webglUnsupported');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#1B2028');
    scene.fog = new THREE.Fog('#1B2028', 380, 900);

    // Studio Environment Reflection (mandatory on all devices)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 1, 1600);
    camera.position.set(0, 145, 175);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 65;
    controls.maxDistance = 460;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(0, 2, 0);

    // Balanced 3-Point Studio Lighting (Warm Key + Cool Hemisphere Fill + Rim)
    const hemiLight = new THREE.HemisphereLight('#DCE8F7', '#252B36', 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF5E4', 2.05);
    keyLight.position.set(110, 180, 120);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 40;
      keyLight.shadow.camera.far = 480;
      keyLight.shadow.camera.left = -150;
      keyLight.shadow.camera.right = 150;
      keyLight.shadow.camera.top = 150;
      keyLight.shadow.camera.bottom = -150;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#C8DCFF', 0.75);
    rimLight.position.set(-120, 90, -140);
    scene.add(rimLight);

    // Bambu Lab 256×256 Textured PEI Build Plate Group
    const plateGroup = new THREE.Group();
    const peiTex = createBambuPeiPlateTexture(renderer.capabilities.getMaxAnisotropy());
    const peiMat = new THREE.MeshStandardMaterial({
      map: peiTex,
      roughness: 0.72,
      metalness: 0.18,
    });
    const plateMesh = new THREE.Mesh(new THREE.BoxGeometry(256, 2.2, 256), peiMat);
    plateMesh.position.y = -1.15;
    plateMesh.receiveShadow = !isSoftwareGl;
    plateGroup.add(plateMesh);

    // Subtle steel spring plate chamfered edge
    const edgeMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      metalness: 0.75,
      roughness: 0.35,
    });
    const edgeRim = new THREE.Mesh(new THREE.BoxGeometry(258, 1.2, 258), edgeMat);
    edgeRim.position.y = -1.75;
    plateGroup.add(edgeRim);

    // Grounded contact shadow plane just above build plate
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sctx = shadowCanvas.getContext('2d')!;
    const grad = sctx.createRadialGradient(128, 128, 25, 128, 128, 124);
    grad.addColorStop(0, 'rgba(0,0,0,0.42)');
    grad.addColorStop(0.7, 'rgba(0,0,0,0.16)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 256, 256);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(220, 120),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = -0.02;
    plateGroup.add(contactShadow);
    scene.add(plateGroup);

    // Sign 3D Assembly Group (Rotated -90° around X so 3MF +Z points to Three.js +Y)
    const signGroup = new THREE.Group();
    signGroup.rotation.x = -Math.PI / 2;
    scene.add(signGroup);

    const roughnessMap = createFilamentRoughnessMap();

    // Distinct PBR roughness contrast: Satin Yellow PLA vs Matte Charcoal PLA
    const baseMat = new THREE.MeshPhysicalMaterial({
      color: '#F7C600',
      roughness: 0.38,
      metalness: 0.04,
      clearcoat: 0.14,
      clearcoatRoughness: 0.45,
      roughnessMap,
    });

    const legendMat = new THREE.MeshPhysicalMaterial({
      color: '#18181B',
      roughness: 0.68,
      metalness: 0.02,
      roughnessMap,
    });

    const accentMat = new THREE.MeshPhysicalMaterial({
      color: '#D62828',
      roughness: 0.42,
      metalness: 0.05,
      clearcoat: 0.12,
      roughnessMap,
    });

    const baseMesh = new THREE.Mesh(new THREE.BufferGeometry(), baseMat);
    baseMesh.castShadow = !isSoftwareGl;
    baseMesh.receiveShadow = !isSoftwareGl;

    const legendMesh = new THREE.Mesh(new THREE.BufferGeometry(), legendMat);
    legendMesh.castShadow = !isSoftwareGl;
    legendMesh.receiveShadow = !isSoftwareGl;

    const accentMesh = new THREE.Mesh(new THREE.BufferGeometry(), accentMat);
    accentMesh.castShadow = !isSoftwareGl;
    accentMesh.receiveShadow = !isSoftwareGl;
    accentMesh.visible = false;

    signGroup.add(baseMesh, legendMesh, accentMesh);

    // On-demand render scheduler with software-WebGL fence pacing
    let frameId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 75);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function requestRender() {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        const h = sceneHandlesRef.current;
        let stillAnimating = false;

        if (h) {
          // Smooth exponential damping for Z-axis AMS layer explosion
          const expDiff = Math.abs(h.targetExploded - h.currentExploded);
          if (expDiff > 0.001) {
            h.currentExploded = isSoftwareGl
              ? h.targetExploded
              : THREE.MathUtils.damp(h.currentExploded, h.targetExploded, 10, dt);
            legendMesh.position.z = h.currentExploded * 16;
            accentMesh.position.z = h.currentExploded * 28;
            if (Math.abs(h.targetExploded - h.currentExploded) > 0.001) {
              stillAnimating = true;
            }
          }

          // Smooth camera preset transition
          if (h.camTargetPos && h.camTargetLook) {
            if (isSoftwareGl) {
              camera.position.copy(h.camTargetPos);
              controls.target.copy(h.camTargetLook);
              h.camTargetPos = null;
              h.camTargetLook = null;
            } else {
              const alpha = 1 - Math.exp(-8 * dt);
              camera.position.lerp(h.camTargetPos, alpha);
              controls.target.lerp(h.camTargetLook, alpha);
              if (
                camera.position.distanceTo(h.camTargetPos) < 0.35 &&
                controls.target.distanceTo(h.camTargetLook) < 0.15
              ) {
                camera.position.copy(h.camTargetPos);
                controls.target.copy(h.camTargetLook);
                h.camTargetPos = null;
                h.camTargetLook = null;
              } else {
                stillAnimating = true;
              }
            }
          }
        }

        const controlsUpdated = controls.update();
        if (controlsUpdated && !isSoftwareGl) {
          stillAnimating = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || stillAnimating) {
            requestRender();
          }
        };

        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    }

    const handleControlStart = () => {
      if (sceneHandlesRef.current) {
        sceneHandlesRef.current.camTargetPos = null;
        sceneHandlesRef.current.camTargetLook = null;
      }
    };
    const handleControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', handleControlStart);
    controls.addEventListener('change', handleControlChange);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('viewport.webglContextLost');
    };
    const handleContextRestored = () => {
      setWebglError(null);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, Math.floor(entry.contentRect.width));
        const h = Math.max(1, Math.floor(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      }
    });
    resizeObserver.observe(container);

    sceneHandlesRef.current = {
      scene,
      camera,
      controls,
      signGroup,
      plateGroup,
      baseMesh,
      legendMesh,
      accentMesh,
      baseMat,
      legendMat,
      accentMat,
      targetExploded: exploded,
      currentExploded: exploded,
      camTargetPos: null,
      camTargetLook: null,
      requestRender,
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('change', handleControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      baseMesh.geometry.dispose();
      legendMesh.geometry.dispose();
      accentMesh.geometry.dispose();
      baseMat.dispose();
      legendMat.dispose();
      accentMat.dispose();
      plateMesh.geometry.dispose();
      edgeRim.geometry.dispose();
      contactShadow.geometry.dispose();
      peiMat.dispose();
      edgeMat.dispose();
      (contactShadow.material as THREE.Material).dispose();
      peiTex.dispose();
      roughnessMap.dispose();
      shadowTex.dispose();
      envRT.dispose();
      renderer.dispose();
      sceneHandlesRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild sign geometry whenever config changes (without tearing down WebGL canvas!)
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;

    const bundle = buildSignMeshes(config);

    h.baseMesh.geometry.dispose();
    h.baseMesh.geometry = bundle.baseGeometry;
    h.baseMat.color.set(bundle.baseColorHex);

    h.legendMesh.geometry.dispose();
    h.legendMesh.geometry = bundle.legendGeometry;
    h.legendMat.color.set(bundle.legendColorHex);

    if (bundle.accentGeometry && bundle.accentColorHex) {
      h.accentMesh.geometry.dispose();
      h.accentMesh.geometry = bundle.accentGeometry;
      h.accentMat.color.set(bundle.accentColorHex);
      h.accentMesh.visible = true;
    } else {
      h.accentMesh.visible = false;
    }

    h.requestRender();
  }, [config]);

  // Sync exploded layer separation
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    h.targetExploded = exploded;
    h.requestRender();
  }, [exploded]);

  // Sync build plate visibility
  useEffect(() => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    h.plateGroup.visible = showBuildPlate;
    h.requestRender();
  }, [showBuildPlate]);

  const applyCameraPreset = (preset: CameraPreset) => {
    const h = sceneHandlesRef.current;
    if (!h) return;
    setActivePreset(preset);
    const maxSpan = Math.max(configRef.current.widthMm, configRef.current.heightMm);
    const distScale = Math.max(0.85, maxSpan / 180);

    if (preset === 'iso') {
      h.camTargetPos = new THREE.Vector3(0, 145 * distScale, 175 * distScale);
      h.camTargetLook = new THREE.Vector3(0, 2, 0);
    } else if (preset === 'top') {
      h.camTargetPos = new THREE.Vector3(0, 225 * distScale, 8);
      h.camTargetLook = new THREE.Vector3(0, 0, 0);
    } else {
      h.camTargetPos = new THREE.Vector3(145 * distScale, 36 * distScale, 115 * distScale);
      h.camTargetLook = new THREE.Vector3(0, 6, 0);
    }
    h.requestRender();
  };

  if (webglError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-[#1B2028] text-slate-300 p-6 text-center">
        <p className="text-sm font-medium max-w-sm">{t(webglError)}</p>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#1B2028] select-none">
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full touch-none cursor-grab active:cursor-grabbing" />

      {/* Collapsible Unified Bottom Control Dock (Zero backdrop-filter over WebGL, zero side occlusion) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 w-[min(94%,580px)] flex flex-col items-center pointer-events-none">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto mb-1.5 px-3 py-1 rounded-t-md rounded-b-sm bg-[#12161E]/95 border border-slate-700/80 text-[11px] font-medium text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
          aria-expanded={!dockCollapsed}
        >
          {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>{dockCollapsed ? t('viewport.expandControls') : t('viewport.collapseControls')}</span>
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full rounded-xl bg-[#12161E]/95 border border-slate-700/80 px-3 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 shadow-lg">
            {/* Camera Presets */}
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'iso', label: t('viewport.presetIso') },
                  { id: 'top', label: t('viewport.presetTop') },
                  { id: 'side', label: t('viewport.presetSide') },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => applyCameraPreset(cam.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    activePreset === cam.id
                      ? 'bg-[#F7C600] text-[#111318]'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {cam.label}
                </button>
              ))}
              <button
                type="button"
                onClick={onToggleBuildPlate}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  showBuildPlate
                    ? 'bg-slate-800 text-slate-100 border border-slate-600'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
                title={t('viewport.buildPlateToggleTitle')}
              >
                {t('viewport.buildPlateLabel')}
              </button>
            </div>

            {/* AMS Exploded Layer Slider */}
            <div className="flex items-center gap-2.5 flex-1 min-w-[165px]">
              <Layers className="w-3.5 h-3.5 text-[#F7C600] shrink-0" />
              <span className="text-[11px] text-slate-300 whitespace-nowrap shrink-0">
                {t('viewport.layerSplitLabel')}
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={exploded}
                onChange={(e) => onExplodedChange(parseFloat(e.target.value))}
                className="w-full"
                aria-label={t('viewport.layerSplitAria')}
              />
              {exploded > 0 && (
                <button
                  type="button"
                  onClick={() => onExplodedChange(0)}
                  className="p-1 text-slate-400 hover:text-white transition-colors"
                  title={t('viewport.resetLayerSplit')}
                  aria-label={t('viewport.resetLayerSplit')}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
