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

export const getTasksRequest = async (params = {}) => {
  const response = await apiClient.get('/tasks', {
    params: cleanQueryParams(params),
  });
  return response.data.data;
};

export const createTaskRequest = async (payload) => {
  const response = await apiClient.post('/tasks', payload);
  return response.data.data.task;
};

export const getTaskRequest = async (taskId) => {
  const response = await apiClient.get(`/tasks/${taskId}`);
  return response.data.data.task;
};

export const updateTaskRequest = async (taskId, payload) => {
  const response = await apiClient.put(`/tasks/${taskId}`, payload);
  return response.data.data.task;
};

export const updateTaskStatusRequest = async (taskId, status) => {
  const response = await apiClient.patch(`/tasks/${taskId}/status`, { status });
  return response.data.data.task;
};

export const deleteTaskRequest = async (taskId) => {
  const response = await apiClient.delete(`/tasks/${taskId}`);
  return response.data.data.task;
};
