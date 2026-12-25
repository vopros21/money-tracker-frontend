import axios from 'axios'

// Same origin by default: on prazo-pi the API serves this build.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '',
  timeout: 20_000, // a request that hangs must end in an error, or the form stays locked
})

export default api
