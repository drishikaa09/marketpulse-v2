import apiClient from './client';

export const loginRequest = async ({ email, password }) => {
  const response = await apiClient.post('/auth/login', { email, password });
  return response.data.data;
};

export const getMeRequest = async () => {
  const response = await apiClient.get('/auth/me');
  return response.data.data.user;
};
