import { describe, expect, it } from 'vitest';
import { ComponentInstance } from '../../types/circuit';
import { findNearestFreeSpot, getComponentObstacleBox, hasComponentOverlap } from '../geometry';
import {
  checkPinConnectionCompatibility,
  computeOrthogonalPath,
} from '../wireRouter';
import { getStaticPins } from '../../engine/primitives';

describe('Wire Routing, Pin Compatibility & Component Collision Prevention', () => {
  it('routes orthogonal grid wires around intermediate component obstacles', () => {
    const obstacleComp: ComponentInstance = {
      id: 'mid',
      kind: 'RELAY',
      x: 0,
      y: 0,
      rotation: 0,
    };
    const box = getComponentObstacleBox(obstacleComp, {}, 6);
    const pts = computeOrthogonalPath(
      { x: -160, y: 0, edge: 'right' },
      { x: 160, y: 0, edge: 'left' },
      [],
      [box],
    );

    // Every segment must be strictly horizontal or vertical on the 20px grid
    for (let i = 0; i < pts.length; i++) {
      expect(Math.abs(pts[i].x % 20)).toBe(0);
      expect(Math.abs(pts[i].y % 20)).toBe(0);
      if (i > 0) {
        const sameX = pts[i].x === pts[i - 1].x;
        const sameY = pts[i].y === pts[i - 1].y;
        expect(sameX || sameY).toBe(true);
      }
    }

    // Verify wire detours around the center relay body instead of cutting through (0, 0)
    const cutsCenter = pts.some(
      (p, i) =>
        i > 0 &&
        pts[i - 1].y === 0 &&
        p.y === 0 &&
        Math.min(pts[i - 1].x, p.x) < 0 &&
        Math.max(pts[i - 1].x, p.x) > 0,
    );
    expect(cutsCenter).toBe(false);
  });

  it('prevents component bounding-box overlap and finds nearest free grid spot', () => {
    const existing: ComponentInstance[] = [
      { id: 'c1', kind: 'RELAY', x: 0, y: 0, rotation: 0 },
    ];
    expect(
      hasComponentOverlap(
        { x: 20, y: 0 },
        { kind: 'NOT', rotation: 0 },
        existing,
        {},
      ),
    ).toBe(true);

    const free = findNearestFreeSpot(
      { x: 0, y: 0 },
      { kind: 'NOT', rotation: 0 },
      existing,
      {},
    );
    expect(
      hasComponentOverlap(free, { kind: 'NOT', rotation: 0 }, existing, {}),
    ).toBe(false);
  });

  it('rejects output-to-output conflicts, input-to-input links, and +V-to-GND shorts', () => {
    const vcc: ComponentInstance = { id: 'v', kind: 'VCC', x: 0, y: 0, rotation: 0 };
    const gnd: ComponentInstance = { id: 'g', kind: 'GROUND', x: 100, y: 0, rotation: 0 };
    const notA: ComponentInstance = { id: 'n1', kind: 'NOT', x: 0, y: 100, rotation: 0 };
    const andB: ComponentInstance = { id: 'a1', kind: 'AND', x: 120, y: 100, rotation: 0 };

    const vPin = getStaticPins('VCC')[0];
    const gPin = getStaticPins('GROUND')[0];
    const notIn = getStaticPins('NOT')[0];
    const notOut = getStaticPins('NOT')[1];
    const andIn = getStaticPins('AND')[0];
    const andOut = getStaticPins('AND')[2];

    expect(checkPinConnectionCompatibility(vcc, vPin, gnd, gPin, {}).ok).toBe(false);
    expect(checkPinConnectionCompatibility(notA, notOut, andB, andOut, {}).ok).toBe(false);
    expect(checkPinConnectionCompatibility(notA, notIn, andB, andIn, {}).ok).toBe(false);
    expect(checkPinConnectionCompatibility(notA, notOut, andB, andIn, {}).ok).toBe(true);
  });
});
