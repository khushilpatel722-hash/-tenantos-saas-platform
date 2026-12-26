import api, { unwrap } from './api';

/** Week 3: team, roles and feature flags. The API enforces every permission again. */
export const usersService = {
  list: () => api.get('/users').then(unwrap),
  invite: (payload) => api.post('/users/invite', payload).then(unwrap),
  reissueInvite: (id) => api.post(`/users/${id}/invite`).then(unwrap),
  update: (id, payload) => api.patch(`/users/${id}`, payload).then(unwrap),
  remove: (id) => api.delete(`/users/${id}`).then(unwrap),
};

export const rolesService = {
  list: () => api.get('/roles').then(unwrap),
  create: (payload) => api.post('/roles', payload).then(unwrap),
  update: (id, payload) => api.put(`/roles/${id}`, payload).then(unwrap),
  remove: (id) => api.delete(`/roles/${id}`).then(unwrap),
};

export const featuresService = {
  get: () => api.get('/features').then(unwrap),
  update: (flags) => api.put('/features', { flags }).then(unwrap),
};
