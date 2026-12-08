import { describe, expect, it } from 'vitest';
import { foundItemSchema, joinColors, lostItemSchema, registerSchema } from './schemas';
import { statusForGroup, statusGroup } from './reports';

const base = {
  title: 'Black backpack',
  category: 'Bags',
  brand: '',
  primaryColor: 'Black',
  secondaryColors: '',
  description: 'A black backpack with a laptop sleeve',
  distinctiveFeatures: '',
  location: 'Library',
  dateTime: '2020-01-01T10:00',
};

describe('schemas', () => {
  it('accepts a valid lost report and rejects short/future values', () => {
    expect(lostItemSchema.safeParse(base).success).toBe(true);
    expect(lostItemSchema.safeParse({ ...base, title: 'ab' }).success).toBe(false);
    const future = new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString().slice(0, 16);
    expect(lostItemSchema.safeParse({ ...base, dateTime: future }).success).toBe(false);
  });

  it('limits private details to three valid pairs', () => {
    const pd = { question: 'What is inside?', answer: 'A red pen' };
    expect(foundItemSchema.safeParse({ ...base, privateDetails: [pd, pd, pd] }).success).toBe(true);
    expect(foundItemSchema.safeParse({ ...base, privateDetails: [pd, pd, pd, pd] }).success).toBe(false);
    expect(foundItemSchema.safeParse({ ...base, privateDetails: [{ question: 'x', answer: '' }] }).success).toBe(false);
  });

  it('checks password confirmation', () => {
    const ok = { fullName: 'Asha Rao', email: 'a@b.co', password: 'longenough1', confirmPassword: 'longenough1' };
    expect(registerSchema.safeParse(ok).success).toBe(true);
    expect(registerSchema.safeParse({ ...ok, confirmPassword: 'nope' }).success).toBe(false);
  });

  it('joins colours into the single backend field', () => {
    expect(joinColors('Black', 'silver, red')).toBe('Black, silver, red');
    expect(joinColors('Black')).toBe('Black');
  });
});

describe('status groups', () => {
  it('maps lost and found statuses consistently', () => {
    expect(statusGroup({ kind: 'lost', status: 'OPEN' })).toBe('active');
    expect(statusGroup({ kind: 'found', status: 'CLAIMED' })).toBe('matched');
    expect(statusForGroup('found', 'recovered')).toBe('RETURNED');
  });
});
