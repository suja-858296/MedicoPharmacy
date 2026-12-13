import { hashPassword } from '../middleware/auth.js';

function offsetIsoDate(base, daysDelta) {
  const d = new Date(base.getTime() + daysDelta * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function offsetIsoDateTime(base, daysDelta, hourOffset = 10) {
  const d = new Date(base.getTime() + daysDelta * 24 * 60 * 60 * 1000);
  d.setUTCHours(hourOffset, 15, 0, 0);
  return d.toISOString();
}

export function createSeedDatabase(now = new Date()) {
  return {
    branches: [],

    staff: [
      {
        _id: 'stfadmin1',
        name: 'Sujauddin',
        email: 'suja1234@gmail.com',
        passwordHash: hashPassword('pharma@123'),
        role: 'admin',
        branchId: 'KH-MEDS',
        licenseId: 'RPH-449201',
        status: 'active',
        lastActiveAt: offsetIsoDateTime(now, 0, 9),
      },

    ],

    medicines: [],

    patients: [],

    prescriptions: [],

    sales: [],

    claims: [],

    invoices: [],

    reminders: [],

    reorders: [],
  };
}
