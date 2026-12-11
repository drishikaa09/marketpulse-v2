import apiClient from './client';

export const getActivitiesRequest = async (params = {}) => {
  const response = await apiClient.get('/activities', { params });
  return response.data.data;
};
