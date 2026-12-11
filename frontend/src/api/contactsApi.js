import apiClient from './client';

export const getContactsRequest = async (params = {}) => {
  const response = await apiClient.get('/contacts', { params });
  return response.data.data.contacts;
};

export const createContactRequest = async (payload) => {
  const response = await apiClient.post('/contacts', payload);
  return response.data.data.contact;
};

export const updateContactRequest = async (contactId, payload) => {
  const response = await apiClient.put(`/contacts/${contactId}`, payload);
  return response.data.data.contact;
};

export const deleteContactRequest = async (contactId) => {
  const response = await apiClient.delete(`/contacts/${contactId}`);
  return response.data.data.contact;
};
