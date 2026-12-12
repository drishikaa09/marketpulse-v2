import apiClient from './client';

const cleanQueryParams = (params = {}) => {
  const cleaned = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      cleaned[key] = value;
    }
  }
  return cleaned;
};

export const getCampaignsRequest = async (params = {}) => {
  const response = await apiClient.get('/campaigns', {
    params: cleanQueryParams(params),
  });
  return response.data.data;
};

export const createCampaignRequest = async (payload) => {
  const response = await apiClient.post('/campaigns', payload);
  return response.data.data.campaign;
};

export const getCampaignRequest = async (campaignId) => {
  const response = await apiClient.get(`/campaigns/${campaignId}`);
  return response.data.data.campaign;
};

export const updateCampaignRequest = async (campaignId, payload) => {
  const response = await apiClient.put(`/campaigns/${campaignId}`, payload);
  return response.data.data.campaign;
};

export const archiveCampaignRequest = async (campaignId) => {
  const response = await apiClient.delete(`/campaigns/${campaignId}`);
  return response.data.data.campaign;
};

export const getCampaignMatchesRequest = async (campaignId, params = {}) => {
  const response = await apiClient.get(`/campaigns/${campaignId}/matches`, {
    params: cleanQueryParams(params),
  });
  return response.data.data;
};

export const getCampaignCompaniesRequest = async (campaignId, params = {}) => {
  const response = await apiClient.get(`/campaigns/${campaignId}/companies`, {
    params: cleanQueryParams(params),
  });
  return response.data.data;
};

export const addCampaignCompaniesRequest = async (campaignId, payload) => {
  const response = await apiClient.post(`/campaigns/${campaignId}/companies`, payload);
  return response.data.data;
};

export const removeCampaignCompanyRequest = async (campaignId, companyId) => {
  const response = await apiClient.delete(`/campaigns/${campaignId}/companies/${companyId}`);
  return response.data.data;
};

export const getCampaignAnalyticsRequest = async (campaignId) => {
  const response = await apiClient.get(`/campaigns/${campaignId}/analytics`);
  return response.data.data;
};
