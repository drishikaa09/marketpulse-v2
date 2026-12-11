import apiClient from './client';

export const getLeadsRequest = async (params = {}) => {
  const response = await apiClient.get('/leads', { params });
  return response.data.data.leads;
};

export const createLeadRequest = async (payload) => {
  const response = await apiClient.post('/leads', payload);
  return response.data.data.lead;
};

export const updateLeadRequest = async (leadId, payload) => {
  const response = await apiClient.put(`/leads/${leadId}`, payload);
  return response.data.data.lead;
};

export const updateLeadStatusRequest = async (leadId, status) => {
  const response = await apiClient.put(`/leads/${leadId}/status`, { status });
  return response.data.data.lead;
};

export const addLeadNoteRequest = async (leadId, text) => {
  const response = await apiClient.post(`/leads/${leadId}/notes`, { text });
  return response.data.data.lead;
};
