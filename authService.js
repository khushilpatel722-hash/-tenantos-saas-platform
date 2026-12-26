import api, { unwrap } from './api';

export const authService = {
  login: (email, password) => api.post('/auth/login', { email, password }).then(unwrap),
  logout: () => api.post('/auth/logout').then(unwrap),
  me: () => api.get('/auth/me').then(unwrap),
  updateProfile: (name) => api.patch('/auth/me', { name }).then(unwrap),
  inviteInfo: (token) => api.post('/auth/invite-info', { token }).then(unwrap),
  acceptInvite: (payload) => api.post('/auth/accept-invite', payload).then(unwrap),
  changePassword: (payload) => api.patch('/auth/password', payload).then(unwrap),
};
