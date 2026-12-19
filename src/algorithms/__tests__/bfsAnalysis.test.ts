import { describe, expect, it } from 'vitest';
import type { CourseSection, TimeSlot } from '../../types/schedule';
import {
  checkBipartiteBFS,
  findAlternativeSectionBFS,
  findConflictComponentsBFS,
} from '../bfsAnalysis';
import { addUndirectedEdge, createGraphFromNodes } from '../graphModel';

const SLOTS: TimeSlot[] = [
  { id: 'S1', day: 'Senin', startMinutes: 450, endMinutes: 570, label: '07:30 - 09:30' },
  { id: 'S2', day: 'Senin', startMinutes: 585, endMinutes: 705, label: '09:45 - 11:45' },
  { id: 'S3', day: 'Selasa', startMinutes: 450, endMinutes: 570, label: '07:30 - 09:30' },
];

describe('BFS Analysis & Minimum-Swap Solver', () => {
  it('finds connected components and distance layers', () => {
    const g = createGraphFromNodes([
      { id: 'A', label: 'A', shortLabel: 'A', group: 1 },
      { id: 'B', label: 'B', shortLabel: 'B', group: 1 },
      { id: 'C', label: 'C', shortLabel: 'C', group: 1 },
      { id: 'D', label: 'D', shortLabel: 'D', group: 2 },
    ]);
    addUndirectedEdge(g, 'A', 'B', ['TIME_OVERLAP']);
    addUndirectedEdge(g, 'B', 'C', ['TIME_OVERLAP']);

    const comps = findConflictComponentsBFS(g);
    expect(comps.length).toBe(2);
    expect(comps[0].nodeIds.length).toBe(3);
    expect(comps[0].layers).toEqual([['A'], ['B'], ['C']]);
    expect(comps[0].edgeCount).toBe(2);
    expect(comps[1].nodeIds).toEqual(['D']);
  });

  it('distinguishes bipartite even cycle from non-bipartite odd cycle', () => {
    // 4-cycle (bipartite)
    const even = createGraphFromNodes(['1', '2', '3', '4'].map((id) => ({ id, label: id, shortLabel: id, group: 1 })));
    addUndirectedEdge(even, '1', '2', ['TIME_OVERLAP']);
    addUndirectedEdge(even, '2', '3', ['TIME_OVERLAP']);
    addUndirectedEdge(even, '3', '4', ['TIME_OVERLAP']);
    addUndirectedEdge(even, '4', '1', ['TIME_OVERLAP']);

    const resEven = checkBipartiteBFS(even);
    expect(resEven.isBipartite).toBe(true);
    expect(resEven.oddCycle.length).toBe(0);

    // Triangle K3 (non-bipartite)
    const odd = createGraphFromNodes(['1', '2', '3'].map((id) => ({ id, label: id, shortLabel: id, group: 1 })));
    addUndirectedEdge(odd, '1', '2', ['TIME_OVERLAP']);
    addUndirectedEdge(odd, '2', '3', ['TIME_OVERLAP']);
    addUndirectedEdge(odd, '3', '1', ['TIME_OVERLAP']);

    const resOdd = checkBipartiteBFS(odd);
    expect(resOdd.isBipartite).toBe(false);
    expect(resOdd.oddCycle.length).toBeGreaterThanOrEqual(4); // closed triangle [a, b, c, a]
  });

  it('finds minimum parallel-section swap to resolve conflict', () => {
    const mk = (id: string, code: string, cls: string, slotId: string): CourseSection => ({
      id,
      program: 'STATISTIKA',
      courseCode: code,
      name: code,
      sks: 3,
      year: 1,
      semester: 1,
      category: 'Wajib',
      classLabel: cls,
      lecturer: 'D',
      room: 'R',
      slotId,
    });

    const all = [
      mk('C1-A', 'C1', 'Kelas A', 'S1'),
      mk('C1-B', 'C1', 'Kelas B', 'S2'),
      mk('C2-A', 'C2', 'Kelas A', 'S2'),
      mk('C2-B', 'C2', 'Kelas B', 'S3'),
      mk('C3-T', 'C3', 'Kelas Tunggal', 'S1'), // conflicts with C1-A
    ];

    // Selected: C1-A (S1), C2-A (S2). Adding C3-T (S1) requires 2-step chain: C2-A->C2-B (S3) and C1-A->C1-B (S2)
    const res = findAlternativeSectionBFS([all[0], all[2]], 'C3', all, SLOTS);
    expect(res.found).toBe(true);
    expect(res.swapsRequired).toBe(2);
    expect(new Set(res.resultingSections.map((s) => s.id))).toEqual(
      new Set(['C1-B', 'C2-B', 'C3-T'])
    );
  });
});
