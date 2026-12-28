const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      'ngrok-skip-browser-warning': 'true',
      ...(options.headers || {}),
    },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'Request failed');
  }
  return res.json();
}

export const api = {
  bootstrap: (date) => request(`/bootstrap${date ? `?date=${encodeURIComponent(date)}` : ''}`),
  // Workers & Manage
  createWorker: (data) => request('/workers', { method: 'POST', body: JSON.stringify(data) }),
  updateWorker: (id, data) => request(`/workers/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteWorker: (id) => request(`/workers/${id}`, { method: 'DELETE' }),
  updateWorkerShift: (id, data) => request(`/workers/${id}/shift`, { method: 'PATCH', body: JSON.stringify(data) }),
  createWorkerPayout: (data) => request('/worker-payouts', { method: 'POST', body: JSON.stringify(data) }),
  updateRoster: (id, data) => request(`/roster/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  createAsset: (data) => request('/assets', { method: 'POST', body: JSON.stringify(data) }),
  updateAsset: (id, data) => request(`/assets/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteAsset: (id) => request(`/assets/${id}`, { method: 'DELETE' }),
  createWarranty: (data) => request('/warranties', { method: 'POST', body: JSON.stringify(data) }),
  updateWarranty: (id, data) => request(`/warranties/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  createAssignedWork: (data) => request('/assigned-works', { method: 'POST', body: JSON.stringify(data) }),
  updateAssignedWork: (id, data) => request(`/assigned-works/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteAssignedWork: (id) => request(`/assigned-works/${id}`, { method: 'DELETE' }),
  updateSettings: (data) => request('/settings', { method: 'PATCH', body: JSON.stringify(data) }),
  // Vehicles
  createVehicle: (data) => request('/vehicles', { method: 'POST', body: JSON.stringify(data) }),
  updateVehicle: (id, data) => request(`/vehicles/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  // Work Logs
  createWorkLog: (data) => request('/work-logs', { method: 'POST', body: JSON.stringify(data) }),
  updateWorkLog: (id, data) => request(`/work-logs/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteWorkLog: (id) => request(`/work-logs/${id}`, { method: 'DELETE' }),
  // Cameras & Broadcasts
  createCamera: (data) => request('/cameras', { method: 'POST', body: JSON.stringify(data) }),
  updateCamera: (id, data) => request(`/cameras/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  createBroadcast: (data) => request('/broadcasts', { method: 'POST', body: JSON.stringify(data) }),
  deleteBroadcast: (id) => request(`/broadcasts/${id}`, { method: 'DELETE' }),
  // Calls
  createCall: (data) => request('/calls', { method: 'POST', body: JSON.stringify(data) }),
  updateCall: (id, data) => request(`/calls/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  // Finance & Audit
  createFinanceTx: (data) => request('/finance', { method: 'POST', body: JSON.stringify(data) }),
  auditFinanceTx: (id, data) => request(`/finance/${id}/audit`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteFinanceTx: (id) => request(`/finance/${id}`, { method: 'DELETE' }),
};
