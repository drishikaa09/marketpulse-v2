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

export const getCompaniesRequest = async (params = {}) => {
  const response = await apiClient.get('/companies', {
    params: cleanQueryParams(params),
  });
  return response.data;
};

export const createCompanyRequest = async (payload) => {
  const response = await apiClient.post('/companies', payload);
  return response.data.data.company;
};
