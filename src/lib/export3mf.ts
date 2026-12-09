import JSZip from 'jszip';
import * as THREE from 'three';
import type { SignConfig } from '../types/sign';
import { COLOR_SCHEMES, sanitizeAviationText } from './geoFormat';
import { buildSignMeshes } from './signGeometry';

interface ExtractedMesh {
  vertices: Array<[number, number, number]>;
  triangles: Array<[number, number, number]>;
}

/**
 * Extracts deduplicated vertices & valid non-degenerate triangles from a THREE.BufferGeometry.
 * Deduplicating vertices ensures watertight shared edges in Bambu Studio / OrcaSlicer.
 */
function extractCleanMesh(geometry: THREE.BufferGeometry, flipFaceDown = false, totalHeightMm = 0): ExtractedMesh {
  const pos = geometry.getAttribute('position');
  if (!pos || pos.count === 0) {
    return { vertices: [], triangles: [] };
  }

  const vertMap = new Map<string, number>();
  const vertices: Array<[number, number, number]> = [];
  const triangles: Array<[number, number, number]> = [];

  const addVertex = (x: number, y: number, z: number): number => {
    // Flip 180 deg around X axis if face-down inlay printing is requested
    const fx = x;
    const fy = flipFaceDown ? -y : y;
    const fz = flipFaceDown ? totalHeightMm - z : z;

    // Quantize to 0.001 mm (1 micron) for clean watertight vertex welding
    const qx = Math.round(fx * 1000) / 1000;
    const qy = Math.round(fy * 1000) / 1000;
    const qz = Math.round(fz * 1000) / 1000;
    const key = `${qx}|${qy}|${qz}`;
    const existing = vertMap.get(key);
    if (existing !== undefined) return existing;
    const idx = vertices.length;
    vertices.push([qx, qy, qz]);
    vertMap.set(key, idx);
    return idx;
  };

  const index = geometry.getIndex();
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);

  for (let i = 0; i < triCount; i++) {
    const i0 = index ? index.getX(i * 3) : i * 3;
    const i1 = index ? index.getX(i * 3 + 1) : i * 3 + 1;
    const i2 = index ? index.getX(i * 3 + 2) : i * 3 + 2;

    const v0 = addVertex(pos.getX(i0), pos.getY(i0), pos.getZ(i0));
    const v1 = addVertex(pos.getX(i1), pos.getY(i1), pos.getZ(i1));
    const v2 = addVertex(pos.getX(i2), pos.getY(i2), pos.getZ(i2));

    // Skip degenerate zero-area triangles
    if (v0 === v1 || v1 === v2 || v2 === v0) continue;

    // Rotating 180° around X preserves orientation (det = +1)
    triangles.push([v0, v1, v2]);
  }

  return { vertices, triangles };
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatHexWithAlpha(hex: string): string {
  const clean = hex.replace('#', '').trim().toUpperCase();
  return clean.length === 6 ? `#${clean}FF` : `#${clean}`;
}

function buildObjectXml(
  id: number,
  name: string,
  colorIndex: number,
  mesh: ExtractedMesh
): string {
  const vertsXml = mesh.vertices
    .map(([x, y, z]) => `          <vertex x="${x}" y="${y}" z="${z}" />`)
    .join('\n');
  const trisXml = mesh.triangles
    .map(
      ([v1, v2, v3]) =>
        `          <triangle v1="${v1}" v2="${v2}" v3="${v3}" pid="1" p1="${colorIndex}" />`
    )
    .join('\n');

  return `    <object id="${id}" name="${escapeXml(name)}" type="model" pid="1" pindex="${colorIndex}">
      <mesh>
        <vertices>
${vertsXml}
        </vertices>
        <triangles>
${trisXml}
        </triangles>
      </mesh>
    </object>`;
}

export interface Generated3MFResult {
  blob: Blob;
  filename: string;
  triangleCount: number;
  partCount: number;
  filamentColors: string[];
}

export function buildExportFilename(config: SignConfig, ext: '3mf' | 'stl' = '3mf'): string {
  const icao = sanitizeAviationText(config.icaoCode || 'ICAO', 6).replace(/\s+/g, '');
  const stand = sanitizeAviationText(config.standId || 'STAND', 7).replace(/\s+/g, '');
  const modeTag = config.printMode === 'inlay' ? 'AMS_Inlay' : 'MultiColor';
  return `${icao || 'ICAO'}_STAND_${stand || '001'}_${Math.round(config.widthMm)}x${Math.round(config.heightMm)}mm_${modeTag}.${ext}`;
}

/**
 * Generates a full Bambu Studio & 3MF Core Spec compliant multi-color `.3mf` file.
 * Includes:
 *  - 3MF Material Extension `<m:colorgroup>` for universal color-aware viewers & slicers
 *  - Separate watertight multi-part `<object>` components assembled under a composite `<object>`
 *  - Bambu Studio `Metadata/model_settings.config` with per-part `extruder` AMS slot mapping
 *  - Bambu Studio `Metadata/project_settings.config` with filament colors, PLA material & layer height
 */
export async function generateMultiColor3MF(
  config: SignConfig,
  options?: { flipFaceDownForInlay?: boolean }
): Promise<Generated3MFResult> {
  const bundle = buildSignMeshes(config);
  const scheme = COLOR_SCHEMES[config.colorScheme];
  const flipFaceDown = Boolean(options?.flipFaceDownForInlay && config.printMode === 'inlay');
  const totalZ = bundle.zLegendRange[1];

  const baseMesh = extractCleanMesh(bundle.baseGeometry, flipFaceDown, totalZ);
  const legendMesh = extractCleanMesh(bundle.legendGeometry, flipFaceDown, totalZ);
  const accentMesh = bundle.accentGeometry
    ? extractCleanMesh(bundle.accentGeometry, flipFaceDown, totalZ)
    : null;

  // Release temporary Three.js buffers immediately
  bundle.baseGeometry.dispose();
  bundle.legendGeometry.dispose();
  bundle.accentGeometry?.dispose();

  interface PartEntry {
    id: number;
    name: string;
    extruder: number;
    colorIndex: number;
    hex: string;
    mesh: ExtractedMesh;
  }

  const parts: PartEntry[] = [];
  const filamentColors: string[] = [scheme.base.hex, scheme.legend.hex];

  if (baseMesh.triangles.length > 0) {
    parts.push({
      id: 1,
      name: `Base_Plate_${scheme.base.name}`,
      extruder: 1,
      colorIndex: 0,
      hex: scheme.base.hex,
      mesh: baseMesh,
    });
  }

  if (legendMesh.triangles.length > 0) {
    parts.push({
      id: 2,
      name: `Legend_Border_${scheme.legend.name}`,
      extruder: 2,
      colorIndex: 1,
      hex: scheme.legend.hex,
      mesh: legendMesh,
    });
  }

  if (accentMesh && accentMesh.triangles.length > 0 && scheme.accent) {
    filamentColors.push(scheme.accent.hex);
    parts.push({
      id: 3,
      name: `Heading_Accent_${scheme.accent.name}`,
      extruder: 3,
      colorIndex: 2,
      hex: scheme.accent.hex,
      mesh: accentMesh,
    });
  }

  const assemblyId = 10;
  const standLabel = `${sanitizeAviationText(config.icaoCode || 'ICAO', 6)}_${sanitizeAviationText(config.standId || '204', 7)}`.replace(/\s+/g, '_');

  const colorEntriesXml = filamentColors
    .map((hex) => `      <m:color color="${formatHexWithAlpha(hex)}" />`)
    .join('\n');

  const objectsXml = parts
    .map((p) => buildObjectXml(p.id, p.name, p.colorIndex, p.mesh))
    .join('\n');

  const componentsXml = parts
    .map((p) => `        <component objectid="${p.id}" />`)
    .join('\n');

  // Center the sign on standard Bambu Lab 256×256mm build plate (X=128, Y=128, Z=0)
  const buildTransform = '1 0 0 0 1 0 0 0 1 128 128 0';

  const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02" xmlns:BambuStudio="http://schemas.bambulab.com/package/2021">
  <metadata name="Application">BambuStudio-01.09.07.52</metadata>
  <metadata name="Title">${escapeXml(`ICAO Stand Sign ${standLabel}`)}</metadata>
  <metadata name="Designer">Apron3D Aviation Sign Studio</metadata>
  <metadata name="Description">${escapeXml(`ICAO Annex 14 Stand Sign | ${bundle.plan.formattedLat} ${bundle.plan.formattedLon} | HDG ${bundle.plan.formattedHeading} | Mode: ${config.printMode}`)}</metadata>
  <metadata name="CreationDate">${new Date().toISOString().slice(0, 10)}</metadata>
  <resources>
    <m:colorgroup id="1">
${colorEntriesXml}
    </m:colorgroup>
${objectsXml}
    <object id="${assemblyId}" name="${escapeXml(`ICAO_Stand_${standLabel}`)}" type="model">
      <components>
${componentsXml}
      </components>
    </object>
  </resources>
  <build>
    <item objectid="${assemblyId}" transform="${buildTransform}" printable="1" />
  </build>
</model>`;

  // Bambu Studio / OrcaSlicer native multi-extruder part mapping
  const modelSettingsPartsXml = parts
    .map(
      (p) => `    <part id="${p.id}" subtype="normal_part">
      <metadata key="name" value="${escapeXml(p.name)}"/>
      <metadata key="extruder" value="${p.extruder}"/>
      <metadata key="source_object_id" value="${p.id - 1}"/>
      <metadata key="source_volume_id" value="0"/>
    </part>`
    )
    .join('\n');

  const modelSettingsConfig = `<?xml version="1.0" encoding="UTF-8"?>
<config>
  <object id="${assemblyId}">
    <metadata key="name" value="${escapeXml(`ICAO_Stand_${standLabel}`)}"/>
    <metadata key="extruder" value="1"/>
${modelSettingsPartsXml}
  </object>
  <plate>
    <metadata key="plater_id" value="1"/>
    <metadata key="plater_name" value="ICAO_Stand_Sign"/>
    <metadata key="locked" value="false"/>
    <model_instance>
      <metadata key="object_id" value="${assemblyId}"/>
      <metadata key="instance_id" value="0"/>
      <metadata key="identify_id" value="${assemblyId}"/>
    </model_instance>
  </plate>
</config>`;

  // Bambu Studio AMS Filament Color & Slicing Project Settings
  const n = filamentColors.length;
  const flushMatrix: string[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) flushMatrix.push('0');
      else if (i === 1 && j === 0) flushMatrix.push('420'); // Black -> Yellow needs thorough purge!
      else flushMatrix.push('240');
    }
  }

  const projectSettingsConfig = JSON.stringify(
    {
      from: 'User',
      version: '01.09.07.52',
      layer_height: String(config.layerHeightMm),
      initial_layer_print_height: '0.2',
      filament_colour: filamentColors,
      filament_type: filamentColors.map(() => 'PLA'),
      filament_vendor: filamentColors.map(() => 'Bambu'),
      filament_settings_id: filamentColors.map((_, idx) =>
        idx === 0 ? 'Bambu PLA Basic @BBL X1C' : 'Bambu PLA Matte @BBL X1C'
      ),
      flush_volumes_matrix: flushMatrix,
      flush_volumes_vector: filamentColors.flatMap(() => ['140', '140']),
      enable_prime_tower: '1',
      wall_loops: '3',
      sparse_infill_density: '20%',
      top_shell_layers: '4',
      bottom_shell_layers: '3',
    },
    null,
    2
  );

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml" />
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml" />
  <Default Extension="config" ContentType="text/xml" />
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel" />
</Relationships>`;

  const zip = new JSZip();
  zip.file('[Content_Types].xml', contentTypesXml);
  zip.file('_rels/.rels', relsXml);
  zip.file('3D/3dmodel.model', modelXml);
  zip.file('Metadata/model_settings.config', modelSettingsConfig);
  zip.file('Metadata/project_settings.config', projectSettingsConfig);

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'model/3mf',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  const triangleCount = parts.reduce((sum, p) => sum + p.mesh.triangles.length, 0);

  return {
    blob,
    filename: buildExportFilename(config, '3mf'),
    triangleCount,
    partCount: parts.length,
    filamentColors,
  };
}

/**
 * Generates a Binary STL of the full combined relief sign for single-extruder pause-at-layer printers.
 */
export function generateCombinedSTL(config: SignConfig): { blob: Blob; filename: string } {
  const bundle = buildSignMeshes(config);
  const parts = [bundle.baseGeometry, bundle.legendGeometry];
  if (bundle.accentGeometry) parts.push(bundle.accentGeometry);

  const meshes = parts.map((g) => extractCleanMesh(g, false, 0));
  bundle.baseGeometry.dispose();
  bundle.legendGeometry.dispose();
  bundle.accentGeometry?.dispose();

  const totalTris = meshes.reduce((sum, m) => sum + m.triangles.length, 0);
  const buffer = new ArrayBuffer(84 + totalTris * 50);
  const view = new DataView(buffer);

  const header = 'Apron3D ICAO Stand Sign Binary STL (mm)';
  for (let i = 0; i < header.length && i < 80; i++) {
    view.setUint8(i, header.charCodeAt(i));
  }
  view.setUint32(80, totalTris, true);

  let offset = 84;
  for (const m of meshes) {
    for (const [i0, i1, i2] of m.triangles) {
      const a = m.vertices[i0];
      const b = m.vertices[i1];
      const c = m.vertices[i2];

      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;

      view.setFloat32(offset, nx, true); offset += 4;
      view.setFloat32(offset, ny, true); offset += 4;
      view.setFloat32(offset, nz, true); offset += 4;

      for (const p of [a, b, c]) {
        view.setFloat32(offset, p[0], true); offset += 4;
        view.setFloat32(offset, p[1], true); offset += 4;
        view.setFloat32(offset, p[2], true); offset += 4;
      }
      view.setUint16(offset, 0, true); offset += 2;
    }
  }

  return {
    blob: new Blob([buffer], { type: 'model/stl' }),
    filename: buildExportFilename(config, 'stl'),
  };
}
