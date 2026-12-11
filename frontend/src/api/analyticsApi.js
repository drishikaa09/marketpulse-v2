import apiClient from './client';

export const getDashboardRequest = async () => {
  const response = await apiClient.get('/analytics/dashboard');
  return response.data.data;
};
