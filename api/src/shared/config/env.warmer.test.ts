import { describe, expect, it } from 'vitest';
import { env } from './env';

describe('flags do Aquecedor', () => {
  it('nasce fechado: motor desligado e audiência só super admin', () => {
    expect(env.WARMER_ENGINE_JOB_ENABLED).toBe(false);
    expect(env.WARMER_AUDIENCE).toBe('super_admin');
  });
});
