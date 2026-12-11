import apiClient from './client';

export const getUsersRequest = async (params = {}) => {
  const response = await apiClient.get('/users', { params });
  return response.data.data.users;
};
