import api from './api'

export const register = (payload) => api.post('/api/auth/register', payload)
export const login = (payload) => api.post('/api/auth/login', payload)
export const googleLogin = (credential) => api.post('/api/auth/google', { credential })
export const googleDemoLogin = (payload) => api.post('/api/auth/google/demo', payload)
export const getMe = () => api.get('/api/auth/me')
export const logout = () => api.post('/api/auth/logout')
