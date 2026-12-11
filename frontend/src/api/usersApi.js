import apiClient from './client';

export const getUsersRequest = async (params = {}) => {
  const response = await apiClient.get('/users', { params });
  return response.data.data.users;
};

export const getUsersPageRequest = async (params = {}) => {
  const response = await apiClient.get('/users', { params });
  return response.data.data;
};

export const getProfileRequest = async () => {
  const response = await apiClient.get('/users/me');
  return response.data.data.user;
};

export const updateProfileRequest = async (payload) => {
  const response = await apiClient.patch('/users/me', payload);
  return response.data.data.user;
};

export const changePasswordRequest = async (payload) => {
  const response = await apiClient.patch('/users/me/password', payload);
  return response.data.data.user;
};

export const createUserRequest = async (payload) => {
  const response = await apiClient.post('/users', payload);
  return response.data.data.user;
};

export const updateUserRequest = async (userId, payload) => {
  const response = await apiClient.put(`/users/${userId}`, payload);
  return response.data.data.user;
};

export const deactivateUserRequest = async (userId) => {
  const response = await apiClient.patch(`/users/${userId}/deactivate`);
  return response.data.data.user;
};
