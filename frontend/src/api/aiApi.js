import apiClient from './client';

export const getCompanySummaryRequest = async (companyId) => {
  const response = await apiClient.post('/ai/company-summary', { companyId });
  return response.data.data;
};

export const searchCompaniesWithAiRequest = async (query) => {
  const response = await apiClient.post('/ai/search', { query });
  return response.data;
};

export const askAssistantRequest = async (question) => {
  const response = await apiClient.post('/ai/assistant', { question });
  return response.data.data;
};
