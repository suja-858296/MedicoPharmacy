const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

// Session token held strictly in memory (never localStorage or sessionStorage)
let authToken = null;

async function request(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    const message = payload?.error || `Request failed (${response.status})`;
    throw new Error(message);
  }

  return payload;
}

function buildBranchQuery(branchId, extra = {}) {
  const params = new URLSearchParams();
  if (branchId) params.set('branchId', branchId);
  for (const [k, v] of Object.entries(extra)) {
    if (v !== undefined && v !== null) {
      params.set(k, String(v));
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const pharmacyApi = {
  async bootstrap() {
    return request('/bootstrap');
  },

  async createSession(staffId, password) {
    const data = await request('/auth/session', {
      method: 'POST',
      body: JSON.stringify({ staffId, password }),
    });
    authToken = data.token;
    return {
      user: data.user,
      permissions: data.permissions || [],
    };
  },

  async getAnalytics(branchId = 'all') {
    return request(`/analytics${buildBranchQuery(branchId)}`);
  },

  async getInventory(branchId = 'all', fefo = false) {
    return request(`/inventory${buildBranchQuery(branchId, { fefo })}`);
  },

  async lookupBarcode(code) {
    const params = new URLSearchParams({ code: String(code || '') });
    return request(`/inventory/barcode?${params.toString()}`);
  },

  async addMedicine(body = {}) {
    return request('/inventory', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async deleteMedicine(id) {
    return request(`/inventory/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async transferStock(body) {
    return request('/inventory/transfer', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async checkInteractions(patientId, medicineName) {
    return request('/interactions/check', {
      method: 'POST',
      body: JSON.stringify({ patientId, medicineName }),
    });
  },

  async getPrescriptions(branchId = 'all') {
    return request(`/prescriptions${buildBranchQuery(branchId)}`);
  },

  async createPrescription(body = {}) {
    return request('/prescriptions', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async refillPrescription(id) {
    return request(`/prescriptions/${encodeURIComponent(id)}/refill`, {
      method: 'POST',
    });
  },

  async updatePrescription(id, body = {}) {
    return request(`/prescriptions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  async getPatients(branchId = 'all') {
    return request(`/patients${buildBranchQuery(branchId)}`);
  },

  async createPatient(body = {}) {
    return request('/patients', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async getReminders(branchId = 'all') {
    return request(`/reminders${buildBranchQuery(branchId)}`);
  },

  async sendReminder(body) {
    return request('/reminders', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async autoDispatchReminders() {
    return request('/reminders/auto-dispatch', {
      method: 'POST',
    });
  },

  async getSales(branchId = 'all') {
    return request(`/sales${buildBranchQuery(branchId)}`);
  },

  async createSale(body = {}) {
    return request('/sales', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async getClaims(branchId = 'all') {
    return request(`/claims${buildBranchQuery(branchId)}`);
  },

  async createClaim(body = {}) {
    return request('/claims', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async updateClaimStatus(id, status, rejectionReason) {
    return request(`/claims/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, rejectionReason }),
    });
  },

  async getReorders(branchId = 'all') {
    return request(`/reorders${buildBranchQuery(branchId)}`);
  },

  async createReorder(medicineId, orderQty) {
    return request('/reorders', {
      method: 'POST',
      body: JSON.stringify({ medicineId, orderQty }),
    });
  },

  async updateReorderStatus(id, status) {
    return request(`/reorders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  async getInvoices(branchId = 'all') {
    return request(`/invoices${buildBranchQuery(branchId)}`);
  },

  async payInvoice(id, paymentMethod) {
    return request(`/invoices/${encodeURIComponent(id)}/pay`, {
      method: 'POST',
      body: JSON.stringify({ paymentMethod }),
    });
  },

  async getBranches() {
    return request('/branches');
  },

  async createBranch(body = {}) {
    return request('/branches', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async getStaff() {
    return request('/staff');
  },

  async createStaff(body = {}) {
    return request('/staff', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async updateStaff(id, body = {}) {
    return request(`/staff/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  async login(email, password) {
    const data = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    authToken = data.token;
    return {
      user: data.user,
      permissions: data.permissions || [],
    };
  },

  logout() {
    authToken = null;
  },

  async getAdminOverview() {
    return request('/admin/overview');
  },

  async updateSystemSettings(body) {
    return request('/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  async deleteStaff(id) {
    return request(`/admin/staff/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  async bulkApproveReorders() {
    return request('/admin/approvals/bulk-reorders', {
      method: 'POST',
    });
  },

  async exportSystemBackup() {
    return request('/admin/export');
  },
};
