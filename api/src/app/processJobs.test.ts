import { describe, expect, it } from 'vitest';
import { jobsFor, type ProcessJob } from './processJobs';

const ALL: ProcessJob[] = [
  'uploadSweeper', 'interruptedUploads', 'pendingMediaBoot', 'pendingMediaSweep',
  'offerDispatch', 'hubOutbox', 'extensionRetention', 'billingReconcile',
  'linkRotationSync', 'sessionBootstrap', 'sessionReconciler', 'leaseKeeper',
  'sessionAdoption', 'workerHeartbeat', 'capacityAlert', 'outboundTmpSweep',
  'opsMetricsSampler', 'workerAutoscaler', 'inactiveTenantSweep', 'infraCostSnapshot', 'offerHunterScheduler',
  'saverExtraction', 'featureUsageRollup', 'warmerEngine',
];

describe('jobsFor', () => {
  it('all liga os 24 jobs', () => {
    expect([...jobsFor('all')].sort()).toEqual([...ALL].sort());
  });

  it('http e worker não compartilham job', () => {
    const worker = jobsFor('worker');
    expect([...jobsFor('http')].filter((j) => worker.has(j))).toEqual([]);
  });

  it('http ∪ worker = all', () => {
    const union = new Set([...jobsFor('http'), ...jobsFor('worker')]);
    expect([...union].sort()).toEqual([...jobsFor('all')].sort());
  });

  it('http fica com uploads e mídia pendente; worker com sessões e lease', () => {
    expect([...jobsFor('http')].sort()).toEqual(
      ['interruptedUploads', 'pendingMediaBoot', 'pendingMediaSweep', 'uploadSweeper'],
    );
    const worker = jobsFor('worker');
    for (const j of ['sessionBootstrap', 'sessionReconciler', 'leaseKeeper', 'offerDispatch'] as const) {
      expect(worker.has(j)).toBe(true);
    }
  });

  it('varredura de outbound-tmp/ é job do worker, nunca do http', () => {
    expect(jobsFor('worker').has('outboundTmpSweep')).toBe(true);
    expect(jobsFor('http').has('outboundTmpSweep')).toBe(false);
  });

  it('adoção, heartbeat e alerta só nos papéis com sessões (worker/all)', () => {
    for (const j of ['sessionAdoption', 'workerHeartbeat', 'capacityAlert'] as const) {
      expect(jobsFor('worker').has(j)).toBe(true);
      expect(jobsFor('all').has(j)).toBe(true);
      expect(jobsFor('http').has(j)).toBe(false);
    }
  });

  it('sampler de métricas só em worker/all, nunca no http (MQ-22)', () => {
    expect(jobsFor('worker').has('opsMetricsSampler')).toBe(true);
    expect(jobsFor('all').has('opsMetricsSampler')).toBe(true);
    expect(jobsFor('http').has('opsMetricsSampler')).toBe(false);
  });

  it('motor do aquecedor só em worker/all, nunca no http (WARM-05)', () => {
    expect(jobsFor('worker').has('warmerEngine')).toBe(true);
    expect(jobsFor('all').has('warmerEngine')).toBe(true);
    expect(jobsFor('http').has('warmerEngine')).toBe(false);
  });

  it('snapshot de custos só em worker/all, nunca no http (COST-09)', () => {
    expect(jobsFor('worker').has('infraCostSnapshot')).toBe(true);
    expect(jobsFor('all').has('infraCostSnapshot')).toBe(true);
    expect(jobsFor('http').has('infraCostSnapshot')).toBe(false);
  });

  it('consolidação do uso só em worker/all, nunca no http (usage-metrics P2)', () => {
    expect(jobsFor('worker').has('featureUsageRollup')).toBe(true);
    expect(jobsFor('all').has('featureUsageRollup')).toBe(true);
    expect(jobsFor('http').has('featureUsageRollup')).toBe(false);
  });

  it('subida automática só em worker/all, nunca no http (WSCALE-15)', () => {
    expect(jobsFor('worker').has('workerAutoscaler')).toBe(true);
    expect(jobsFor('all').has('workerAutoscaler')).toBe(true);
    expect(jobsFor('http').has('workerAutoscaler')).toBe(false);
  });

  it('varredura de tenant inativo só em worker/all, nunca no http (OWN-04)', () => {
    expect(jobsFor('worker').has('inactiveTenantSweep')).toBe(true);
    expect(jobsFor('all').has('inactiveTenantSweep')).toBe(true);
    expect(jobsFor('http').has('inactiveTenantSweep')).toBe(false);
  });

  it('caçadas agendadas só em worker/all, nunca no http (offer-hunter T11)', () => {
    expect(jobsFor('worker').has('offerHunterScheduler')).toBe(true);
    expect(jobsFor('all').has('offerHunterScheduler')).toBe(true);
    expect(jobsFor('http').has('offerHunterScheduler')).toBe(false);
  });

  it('extração do Saver só em worker/all, nunca no http (T14)', () => {
    expect(jobsFor('worker').has('saverExtraction')).toBe(true);
    expect(jobsFor('all').has('saverExtraction')).toBe(true);
    expect(jobsFor('http').has('saverExtraction')).toBe(false);
  });
});
