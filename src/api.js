import axios from 'axios'

// Same origin by default: on prazo-pi the API serves this build.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '',
})

export default api
