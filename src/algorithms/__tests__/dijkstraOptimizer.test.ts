import { describe, expect, it } from 'vitest';
import type { CourseSection, TimeSlot } from '../../types/schedule';
import { optimizeScheduleDijkstra } from '../dijkstraOptimizer';
import { solveMaxSksConflictFree } from '../independentSet';

const SLOTS: TimeSlot[] = [
  { id: 'SEN-1', day: 'Senin', startMinutes: 450, endMinutes: 570, label: '07:30 - 09:30' },
  { id: 'SEN-2', day: 'Senin', startMinutes: 585, endMinutes: 705, label: '09:45 - 11:45' },
  { id: 'SEN-3', day: 'Senin', startMinutes: 780, endMinutes: 900, label: '13:00 - 15:00' },
  { id: 'SEN-4', day: 'Senin', startMinutes: 915, endMinutes: 1035, label: '15:15 - 17:15' },
  { id: 'SEL-2', day: 'Selasa', startMinutes: 585, endMinutes: 705, label: '09:45 - 11:45' },
];

const mk = (id: string, code: string, cls: string, slotId: string, sks = 3): CourseSection => ({
  id,
  program: 'STATISTIKA',
  courseCode: code,
  name: code,
  sks,
  year: 2,
  semester: 3,
  category: 'Wajib',
  classLabel: cls,
  lecturer: 'D',
  room: 'T-101',
  slotId,
});

describe('Dijkstra Schedule Optimizer & Independent Set', () => {
  it('picks the parallel combination with lowest gap and avoids early morning', () => {
    const all = [
      mk('M1-A', 'M1', 'Kelas A', 'SEN-1'), // early morning + huge gap to SEN-4
      mk('M1-B', 'M1', 'Kelas B', 'SEN-2'), // 09:45-11:45
      mk('M2-A', 'M2', 'Kelas A', 'SEN-4'), // 15:15-17:15 (gap from SEN-1 = 345 mnt)
      mk('M2-B', 'M2', 'Kelas B', 'SEN-3'), // 13:00-15:00 (gap from SEN-2 = 75 mnt)
    ];

    const result = optimizeScheduleDijkstra([all[0], all[2]], all, SLOTS, {
      minimizeGaps: true,
      avoidEarlyMorning: true,
      balanceDailyLoad: true,
      preferCompactDays: true,
    });

    expect(result.found).toBe(true);
    expect(new Set(result.optimalSectionIds)).toEqual(new Set(['M1-B', 'M2-B']));
    expect(result.optimalMetrics.totalGapMinutes).toBe(75);
    expect(result.originalMetrics.totalGapMinutes).toBe(345);
    expect(result.savedGapMinutes).toBe(270);
    expect(result.optimalMetrics.totalCost).toBeLessThan(result.originalMetrics.totalCost);
  });

  it('prioritizes mandatory D-grade retakes inside Independent Set SKS maximization', () => {
    const candidates = [
      mk('RETAKE-A', 'RETAKE', 'Kelas A', 'SEN-1', 2), // smaller SKS, MUST be pinned!
      mk('BIG-A', 'BIG', 'Kelas A', 'SEN-1', 5), // conflicts with RETAKE-A, larger SKS
      mk('REG-A', 'REG', 'Kelas A', 'SEN-2', 3),
    ];

    const res = solveMaxSksConflictFree(candidates, SLOTS, 6, ['RETAKE']);
    expect(res.placedMandatoryCodes).toEqual(['RETAKE']);
    expect(res.unplacedMandatoryCodes).toEqual([]);
    expect(new Set(res.selectedSectionIds)).toEqual(new Set(['RETAKE-A', 'REG-A']));
    expect(res.totalSks).toBe(5);
  });
});
