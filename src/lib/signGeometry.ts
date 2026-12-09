import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SignConfig } from '../types/sign';
import {
  COLOR_SCHEMES,
  formatCoordinate,
  formatHeadingCode,
  getDisplayHeading,
  sanitizeAviationText,
} from './geoFormat';
import {
  createAircraftShape,
  createAviationTextShapes,
  createCircleHolePath,
  createHeadingArrowShape,
  createRoundedRectHolePath,
  createRoundedRectShape,
} from './aviationFont';

export interface Sign2DPlan {
  plateShape: THREE.Shape;
  mountingHoles: Array<{ x: number; y: number; r: number }>;
  borderShape: THREE.Shape | null;
  borderOuterRect: { w: number; h: number; r: number } | null;
  borderInnerRect: { w: number; h: number; r: number } | null;
  legendShapes: THREE.Shape[];
  legendIslands: THREE.Shape[];
  accentShapes: THREE.Shape[];
  accentIslands: THREE.Shape[];
  formattedLat: string;
  formattedLon: string;
  formattedHeading: string;
  standText: string;
  headerText: string;
}

export interface SignMeshBundle {
  plan: Sign2DPlan;
  baseGeometry: THREE.BufferGeometry;
  legendGeometry: THREE.BufferGeometry;
  accentGeometry: THREE.BufferGeometry | null;
  baseColorHex: string;
  legendColorHex: string;
  accentColorHex: string | null;
  zBaseRange: [number, number];
  zLegendRange: [number, number];
}

function getBorderMetrics(config: SignConfig) {
  const minDim = Math.min(config.widthMm, config.heightMm);
  const outerPad = Math.max(2.0, Math.min(3.4, minDim * 0.038));
  const borderStroke = Math.max(1.5, Math.min(2.6, minDim * 0.028));
  const borderInnerEdge = outerPad + (config.showBorderFrame ? borderStroke : 0);
  return { outerPad, borderStroke, borderInnerEdge };
}

function getMountingHoles(config: SignConfig): Array<{ x: number; y: number; r: number }> {
  const hw = config.widthMm * 0.5;
  const hh = config.heightMm * 0.5;
  const { borderInnerEdge } = getBorderMetrics(config);
  const holes: Array<{ x: number; y: number; r: number }> = [];

  if (config.mounting === 'corners-4') {
    const r = 1.75; // M3 clearance hole (3.5mm dia)
    const inset = borderInnerEdge + r + 2.4;
    holes.push(
      { x: -hw + inset, y: hh - inset, r },
      { x: hw - inset, y: hh - inset, r },
      { x: -hw + inset, y: -hh + inset, r },
      { x: hw - inset, y: -hh + inset, r }
    );
  } else if (config.mounting === 'sides-2') {
    const r = 2.0; // M4 clearance
    const inset = borderInnerEdge + r + 2.6;
    holes.push({ x: -hw + inset, y: 0, r }, { x: hw - inset, y: 0, r });
  } else if (config.mounting === 'keychain') {
    const r = 2.2;
    const inset = borderInnerEdge + r + 2.6;
    holes.push({ x: -hw + inset, y: 0, r });
  }

  return holes;
}

/**
 * Generates the exact 2D engineering vector layout (in mm, origin at center of plate)
 * according to ICAO Annex 14 stand identification sign standards.
 */
export function buildSign2DPlan(config: SignConfig): Sign2DPlan {
  const W = config.widthMm;
  const H = config.heightMm;
  const scheme = COLOR_SCHEMES[config.colorScheme];
  const hasAccent = Boolean(scheme.accent);

  const standText = sanitizeAviationText(config.standId || '204', 7) || '204';
  const icaoText = sanitizeAviationText(config.icaoCode || '', 6);
  const subText = sanitizeAviationText(config.subLabel || '', 14);
  const displayHeading = getDisplayHeading(
    config.headingDeg,
    config.magneticDeclination,
    config.headingRef
  );
  const formattedLat = formatCoordinate(config.latitude, true, config.coordFormat);
  const formattedLon = formatCoordinate(config.longitude, false, config.coordFormat);
  const formattedHeading = formatHeadingCode(displayHeading, config.headingRef);
  const headerText = icaoText ? `${icaoText} STAND` : 'AIRCRAFT STAND';

  const mountingHoles = getMountingHoles(config);
  const plateShape = createRoundedRectShape(0, 0, W, H, config.cornerRadiusMm);
  mountingHoles.forEach((h) => {
    plateShape.holes.push(createCircleHolePath(h.x, h.y, h.r, 24));
  });

  // Safe inner margin keeping strictly clear of border and mounting holes
  const hasSideHole = config.mounting === 'sides-2' || config.mounting === 'keychain';
  const hasCornerHole = config.mounting === 'corners-4';
  const { outerPad, borderStroke, borderInnerEdge } = getBorderMetrics(config);

  const borderW = W - outerPad * 2;
  const borderH = H - outerPad * 2;
  const borderOuterR = Math.max(1.5, config.cornerRadiusMm - outerPad * 0.55);
  const borderInnerW = borderW - borderStroke * 2;
  const borderInnerH = borderH - borderStroke * 2;
  const borderInnerR = Math.max(0.8, borderOuterR - borderStroke * 0.7);

  let borderShape: THREE.Shape | null = null;
  let borderOuterRect: { w: number; h: number; r: number } | null = null;
  let borderInnerRect: { w: number; h: number; r: number } | null = null;

  if (config.showBorderFrame) {
    borderShape = createRoundedRectShape(0, 0, borderW, borderH, borderOuterR);
    borderShape.holes.push(createRoundedRectHolePath(0, 0, borderInnerW, borderInnerH, borderInnerR));
    borderOuterRect = { w: borderW, h: borderH, r: borderOuterR };
    borderInnerRect = { w: borderInnerW, h: borderInnerH, r: borderInnerR };
  }

  const legendShapes: THREE.Shape[] = [];
  const legendIslands: THREE.Shape[] = [];
  const accentShapes: THREE.Shape[] = [];
  const accentIslands: THREE.Shape[] = [];

  const pushText = (
    res: { shapes: THREE.Shape[]; islands: THREE.Shape[] },
    useAccent = false
  ) => {
    if (useAccent && hasAccent) {
      accentShapes.push(...res.shapes);
      accentIslands.push(...res.islands);
    } else {
      legendShapes.push(...res.shapes);
      legendIslands.push(...res.islands);
    }
  };

  const pushSymbol = (shape: THREE.Shape, useAccent = false) => {
    if (useAccent && hasAccent) accentShapes.push(shape);
    else legendShapes.push(shape);
  };

  // Safe content bounds inside the border & mounting holes
  const holeClearX = hasSideHole ? 9.5 : hasCornerHole ? 8.2 : 3.8;
  const holeClearY = hasCornerHole ? 4.2 : 3.4;
  const innerInsetX = borderInnerEdge + holeClearX;
  const innerInsetY = borderInnerEdge + holeClearY;
  const contentW = Math.max(40, W - innerInsetX * 2);
  const contentH = Math.max(24, H - innerInsetY * 2);
  const leftX = -contentW * 0.5;
  const rightX = contentW * 0.5;
  const topY = contentH * 0.5;
  const bottomY = -contentH * 0.5;

  if (config.layout === 'standard-split') {
    // Classic ICAO Horizontal Two-Column Apron Stand Sign
    // Left Column (42%): Top small "ZSPD STAND", Large Bold Stand ID, Bottom sublabel
    // Vertical Divider Rule
    // Right Column (58%): INS/GPS Lat & Lon stacked + Bottom Heading & Directional Arrow/Aircraft
    const dividerX = leftX + contentW * 0.43;
    const ruleW = Math.max(1.4, borderStroke * 0.72);
    const dividerShape = createRoundedRectShape(dividerX, 0, ruleW, contentH * 0.92, 0.3);
    legendShapes.push(dividerShape);

    const leftCenterX = (leftX + (dividerX - ruleW * 1.5)) * 0.5;
    const leftMaxW = dividerX - leftX - ruleW * 3.2;

    // Small top kicker
    const kickerH = Math.max(4.5, Math.min(7.5, contentH * 0.125));
    pushText(
      createAviationTextShapes(headerText, leftCenterX, topY - kickerH - contentH * 0.04, kickerH, {
        align: 'center',
        maxWidthMm: leftMaxW,
      })
    );

    // Hero Stand ID
    const standH = Math.max(14, contentH * (subText ? 0.48 : 0.58));
    const standY = subText ? -standH * 0.36 : -standH * 0.56;
    pushText(
      createAviationTextShapes(standText, leftCenterX, standY, standH, {
        align: 'center',
        maxWidthMm: leftMaxW,
      })
    );

    // Optional bottom sub-label (CODE E / ELEV)
    if (subText) {
      const subH = Math.max(4.2, Math.min(6.8, contentH * 0.115));
      pushText(
        createAviationTextShapes(subText, leftCenterX, bottomY + contentH * 0.04, subH, {
          align: 'center',
          maxWidthMm: leftMaxW,
        })
      );
    }

    // Right Column: Coordinates (upper 56%) + Horizontal rule + Heading (lower 44%)
    const rightStartX = dividerX + ruleW * 2.8;
    const rightColW = rightX - rightStartX;
    const hRuleY = bottomY + contentH * 0.41;

    // Horizontal divider on right column
    const hRule = createRoundedRectShape(
      rightStartX + rightColW * 0.5,
      hRuleY,
      rightColW,
      Math.max(1.2, ruleW * 0.75),
      0.25
    );
    legendShapes.push(hRule);

    // Coordinates (LAT & LON)
    const coordZoneH = topY - hRuleY - contentH * 0.08;
    const coordH = Math.max(5.5, Math.min(11, coordZoneH * 0.36));
    const latY = hRuleY + coordZoneH * 0.58;
    const lonY = hRuleY + coordZoneH * 0.12;

    pushText(
      createAviationTextShapes(formattedLat, rightStartX, latY, coordH, {
        align: 'left',
        maxWidthMm: rightColW,
      })
    );
    pushText(
      createAviationTextShapes(formattedLon, rightStartX, lonY, coordH, {
        align: 'left',
        maxWidthMm: rightColW,
      })
    );

    // Lower Right: Heading + Directional Icon
    const headingZoneH = hRuleY - bottomY - contentH * 0.06;
    const hdgTextH = Math.max(6.2, Math.min(12.5, headingZoneH * 0.55));
    const hdgY = bottomY + (headingZoneH - hdgTextH) * 0.52;

    const iconSize = Math.min(headingZoneH * 0.85, rightColW * 0.24, 18);
    const hasIcon = config.showHeadingArrow || config.showAircraftGlyph;
    const hdgMaxW = hasIcon ? rightColW - iconSize - 4.5 : rightColW;

    pushText(
      createAviationTextShapes(`HDG ${formattedHeading}`, rightStartX, hdgY, hdgTextH, {
        align: 'left',
        maxWidthMm: hdgMaxW,
      }),
      false
    );

    if (hasIcon) {
      const iconCx = rightX - iconSize * 0.55;
      const iconCy = bottomY + headingZoneH * 0.54;
      if (config.showAircraftGlyph) {
        pushSymbol(createAircraftShape(iconCx, iconCy, iconSize, displayHeading), true);
      } else {
        pushSymbol(createHeadingArrowShape(iconCx, iconCy, iconSize, displayHeading), true);
      }
    }
  } else if (config.layout === 'apron-square') {
    // ICAO Apron Coordinate Pedestal Board (Stacked vertical hierarchy)
    // Row 1: Top Header Band (ZSPD · AIRCRAFT STAND)
    // Row 2: Giant Stand ID + Aircraft/Arrow Icon
    // Horizontal Rule
    // Row 3: INS Coordinates (Lat / Lon)
    // Row 4: Nose-In Heading + Elevation
    const topH = Math.max(5, contentH * 0.11);
    pushText(
      createAviationTextShapes(
        subText ? `${headerText} / ${subText}` : headerText,
        0,
        topY - topH - contentH * 0.02,
        topH,
        { align: 'center', maxWidthMm: contentW }
      )
    );

    const ruleTopY = topY - topH - contentH * 0.07;
    legendShapes.push(
      createRoundedRectShape(0, ruleTopY, contentW, Math.max(1.2, borderStroke * 0.65), 0.25)
    );

    const midTop = ruleTopY - contentH * 0.04;
    const ruleMidY = bottomY + contentH * 0.42;
    const standZoneH = midTop - ruleMidY;
    const standH = Math.max(14, standZoneH * 0.72);
    const standY = ruleMidY + (standZoneH - standH) * 0.5;

    const showIcon = config.showHeadingArrow || config.showAircraftGlyph;
    const iconSize = showIcon ? Math.min(standH * 0.92, contentW * 0.22) : 0;

    if (showIcon) {
      const textX = leftX + (contentW - iconSize - 6) * 0.5;
      pushText(
        createAviationTextShapes(standText, textX, standY, standH, {
          align: 'center',
          maxWidthMm: contentW - iconSize - 8,
        })
      );
      const iconCx = rightX - iconSize * 0.56;
      const iconCy = ruleMidY + standZoneH * 0.5;
      if (config.showAircraftGlyph) {
        pushSymbol(createAircraftShape(iconCx, iconCy, iconSize, displayHeading), true);
      } else {
        pushSymbol(createHeadingArrowShape(iconCx, iconCy, iconSize, displayHeading), true);
      }
    } else {
      pushText(
        createAviationTextShapes(standText, 0, standY, standH, {
          align: 'center',
          maxWidthMm: contentW,
        })
      );
    }

    // Horizontal rule before telemetry block
    legendShapes.push(
      createRoundedRectShape(0, ruleMidY, contentW, Math.max(1.2, borderStroke * 0.65), 0.25)
    );

    // Coordinates + Heading stacked cleanly
    const botZoneH = ruleMidY - bottomY - contentH * 0.04;
    const lineH = Math.max(5, Math.min(9.5, botZoneH * 0.25));
    const latY = bottomY + botZoneH * 0.68;
    const lonY = bottomY + botZoneH * 0.36;
    const hdgY = bottomY + botZoneH * 0.04;

    pushText(
      createAviationTextShapes(formattedLat, 0, latY, lineH, {
        align: 'center',
        maxWidthMm: contentW,
      })
    );
    pushText(
      createAviationTextShapes(formattedLon, 0, lonY, lineH, {
        align: 'center',
        maxWidthMm: contentW,
      })
    );
    const elevSuffix =
      config.elevationMeters !== null ? `  ELV ${Math.round(config.elevationMeters)}M` : '';
    pushText(
      createAviationTextShapes(`HDG ${formattedHeading}${elevSuffix}`, 0, hdgY, lineH * 0.95, {
        align: 'center',
        maxWidthMm: contentW,
      }),
      true
    );
  } else {
    // Compact Plate / Keychain / Desk Strip (Ultra-legible minimal layout)
    // Left: Big Stand ID, Middle-Right: Lat / Lon / HDG tight stack + Arrow
    const leftBlockW = contentW * 0.36;
    const standH = Math.max(12, contentH * 0.68);
    const standCenterX = leftX + leftBlockW * 0.5;
    pushText(
      createAviationTextShapes(standText, standCenterX, -standH * 0.5, standH, {
        align: 'center',
        maxWidthMm: leftBlockW - 3,
      })
    );

    const dividerX = leftX + leftBlockW + 2;
    legendShapes.push(
      createRoundedRectShape(dividerX, 0, Math.max(1.3, borderStroke * 0.7), contentH * 0.88, 0.25)
    );

    const infoStartX = dividerX + 4.5;
    const showIcon = config.showHeadingArrow || config.showAircraftGlyph;
    const iconSize = showIcon ? Math.min(contentH * 0.58, contentW * 0.16, 18) : 0;
    const infoW = rightX - infoStartX - (showIcon ? iconSize + 3.5 : 0);

    const lineH = Math.max(4.5, Math.min(9.5, contentH * 0.23));
    pushText(
      createAviationTextShapes(formattedLat, infoStartX, topY - lineH - contentH * 0.06, lineH, {
        align: 'left',
        maxWidthMm: infoW,
      })
    );
    pushText(
      createAviationTextShapes(formattedLon, infoStartX, -lineH * 0.5, lineH, {
        align: 'left',
        maxWidthMm: infoW,
      })
    );
    pushText(
      createAviationTextShapes(`HDG ${formattedHeading}`, infoStartX, bottomY + contentH * 0.06, lineH, {
        align: 'left',
        maxWidthMm: infoW,
      }),
      false
    );

    if (showIcon) {
      const iconCx = rightX - iconSize * 0.52;
      if (config.showAircraftGlyph) {
        pushSymbol(createAircraftShape(iconCx, 0, iconSize, displayHeading), true);
      } else {
        pushSymbol(createHeadingArrowShape(iconCx, 0, iconSize, displayHeading), true);
      }
    }
  }

  return {
    plateShape,
    mountingHoles,
    borderShape,
    borderOuterRect,
    borderInnerRect,
    legendShapes,
    legendIslands,
    accentShapes,
    accentIslands,
    formattedLat,
    formattedLon,
    formattedHeading,
    standText,
    headerText,
  };
}

function extrudeShapesList(
  shapes: THREE.Shape[],
  depth: number,
  zOffset: number,
  curveSegments = 12
): THREE.BufferGeometry | null {
  if (shapes.length === 0 || depth <= 0.01) return null;

  const geos: THREE.BufferGeometry[] = [];
  for (const shape of shapes) {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: false,
      curveSegments,
      steps: 1,
    });
    if (zOffset !== 0) {
      g.translate(0, 0, zOffset);
    }
    // Strip UV if inconsistent and keep clean non-indexed for safe merging
    const nonIndexed = g.index ? g.toNonIndexed() : g;
    if (nonIndexed !== g) g.dispose();
    nonIndexed.computeVertexNormals();
    geos.push(nonIndexed);
  }

  if (geos.length === 1) return geos[0];
  const merged = mergeGeometries(geos, false);
  geos.forEach((g) => g.dispose());
  return merged;
}

function shapeOuterToHolePath(shape: THREE.Shape): THREE.Path {
  const pts = shape.getPoints(10).reverse();
  const path = new THREE.Path();
  pts.forEach((p, idx) => {
    if (idx === 0) path.moveTo(p.x, p.y);
    else path.lineTo(p.x, p.y);
  });
  path.closePath();
  return path;
}

/**
 * Builds watertight, print-ready multi-color 3D BufferGeometries in exact millimeter coordinates.
 * Z = 0 is the build plate surface; +Z points upward.
 *
 * - In 'relief' mode:
 *     Yellow base plate: Z = 0 .. baseThicknessMm
 *     Black legend & border: Z = baseThicknessMm .. baseThicknessMm + legendHeightMm
 *     Optional Red accent: Z = baseThicknessMm .. baseThicknessMm + legendHeightMm
 * - In 'inlay' mode (flush face-down AMS printing):
 *     Yellow backing: Z = 0 .. (baseThicknessMm - inlayDepth)
 *     Yellow top surround + inner glyph islands: Z = (baseThicknessMm - inlayDepth) .. baseThicknessMm
 *     Black legend & border: Z = (baseThicknessMm - inlayDepth) .. baseThicknessMm
 *     Optional Red accent: Z = (baseThicknessMm - inlayDepth) .. baseThicknessMm
 */
export function buildSignMeshes(config: SignConfig): SignMeshBundle {
  const plan = buildSign2DPlan(config);
  const scheme = COLOR_SCHEMES[config.colorScheme];

  const allBlackShapes: THREE.Shape[] = [
    ...(plan.borderShape ? [plan.borderShape] : []),
    ...plan.legendShapes,
  ];
  const allAccentShapes: THREE.Shape[] = [...plan.accentShapes];

  if (config.printMode === 'relief') {
    const zBaseEnd = config.baseThicknessMm;
    const zLegendEnd = config.baseThicknessMm + config.legendHeightMm;

    const baseGeometry =
      extrudeShapesList([plan.plateShape], config.baseThicknessMm, 0, 16) ??
      new THREE.BoxGeometry(config.widthMm, config.heightMm, config.baseThicknessMm);

    const legendGeometry =
      extrudeShapesList(allBlackShapes, config.legendHeightMm, zBaseEnd, 10) ??
      new THREE.BufferGeometry();

    const accentGeometry =
      allAccentShapes.length > 0
        ? extrudeShapesList(allAccentShapes, config.legendHeightMm, zBaseEnd, 10)
        : null;

    return {
      plan,
      baseGeometry,
      legendGeometry,
      accentGeometry,
      baseColorHex: scheme.base.hex,
      legendColorHex: scheme.legend.hex,
      accentColorHex: scheme.accent ? scheme.accent.hex : null,
      zBaseRange: [0, zBaseEnd],
      zLegendRange: [zBaseEnd, zLegendEnd],
    };
  }

  // Flush Inlay Mode (exact non-overlapping geometric partitioning for AMS face-down printing!)
  const inlayDepth = Math.min(config.legendHeightMm, Math.max(0.4, config.baseThicknessMm - 0.8));
  const backingThickness = Math.max(0.6, config.baseThicknessMm - inlayDepth);

  const baseParts: THREE.BufferGeometry[] = [];
  const backingGeo = extrudeShapesList([plan.plateShape], backingThickness, 0, 16);
  if (backingGeo) baseParts.push(backingGeo);

  // Partition the top inlay layer (Z = backingThickness .. baseThicknessMm)
  const topYellowShapes: THREE.Shape[] = [];
  if (plan.borderOuterRect && plan.borderInnerRect) {
    // 1. Yellow outer rim outside the border frame
    const outerRim = createRoundedRectShape(0, 0, config.widthMm, config.heightMm, config.cornerRadiusMm);
    outerRim.holes.push(
      createRoundedRectHolePath(0, 0, plan.borderOuterRect.w, plan.borderOuterRect.h, plan.borderOuterRect.r)
    );
    // Mounting holes that fall in the outer rim or inner field
    const innerHalfW = plan.borderInnerRect.w * 0.5;
    const innerHalfH = plan.borderInnerRect.h * 0.5;
    const innerField = createRoundedRectShape(
      0,
      0,
      plan.borderInnerRect.w,
      plan.borderInnerRect.h,
      plan.borderInnerRect.r
    );

    plan.mountingHoles.forEach((h) => {
      if (Math.abs(h.x) + h.r < innerHalfW && Math.abs(h.y) + h.r < innerHalfH) {
        innerField.holes.push(createCircleHolePath(h.x, h.y, h.r, 24));
      } else {
        outerRim.holes.push(createCircleHolePath(h.x, h.y, h.r, 24));
      }
    });

    // Cut every legend & accent outer contour out of the yellow inner field
    [...plan.legendShapes, ...plan.accentShapes].forEach((s) => {
      innerField.holes.push(shapeOuterToHolePath(s));
    });

    topYellowShapes.push(outerRim, innerField, ...plan.legendIslands, ...plan.accentIslands);
  } else {
    // No border frame: cut all glyphs directly from plate top surface
    const topFace = createRoundedRectShape(0, 0, config.widthMm, config.heightMm, config.cornerRadiusMm);
    plan.mountingHoles.forEach((h) => {
      topFace.holes.push(createCircleHolePath(h.x, h.y, h.r, 24));
    });
    [...plan.legendShapes, ...plan.accentShapes].forEach((s) => {
      topFace.holes.push(shapeOuterToHolePath(s));
    });
    topYellowShapes.push(topFace, ...plan.legendIslands, ...plan.accentIslands);
  }

  const topYellowGeo = extrudeShapesList(topYellowShapes, inlayDepth, backingThickness, 10);
  if (topYellowGeo) baseParts.push(topYellowGeo);

  const baseGeometry =
    baseParts.length > 1
      ? mergeGeometries(baseParts, false)
      : baseParts[0] ?? new THREE.BoxGeometry(config.widthMm, config.heightMm, config.baseThicknessMm);
  if (baseParts.length > 1) baseParts.forEach((g) => g.dispose());

  const legendGeometry =
    extrudeShapesList(allBlackShapes, inlayDepth, backingThickness, 10) ?? new THREE.BufferGeometry();

  const accentGeometry =
    allAccentShapes.length > 0
      ? extrudeShapesList(allAccentShapes, inlayDepth, backingThickness, 10)
      : null;

  return {
    plan,
    baseGeometry,
    legendGeometry,
    accentGeometry,
    baseColorHex: scheme.base.hex,
    legendColorHex: scheme.legend.hex,
    accentColorHex: scheme.accent ? scheme.accent.hex : null,
    zBaseRange: [0, config.baseThicknessMm],
    zLegendRange: [backingThickness, config.baseThicknessMm],
  };
}
