import apiClient from './client';

export const getContactsRequest = async (params = {}) => {
  const response = await apiClient.get('/contacts', { params });
  return response.data.data.contacts;
};

export const createContactRequest = async (payload) => {
  const response = await apiClient.post('/contacts', payload);
  return response.data.data.contact;
};
