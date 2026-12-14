const API_URL = 'http://127.0.0.1:8000'

async function request(path, options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })

  const data = await response.json()

  if (!response.ok) {
    throw new Error(data.detail?.[0]?.msg || data.detail || data.message || 'Request failed')
  }

  return data
}

export const getDeployments = () => request('/api/deployments')

export const createDeployment = (deployment) =>
  request('/api/deployments', {
    method: 'POST',
    body: JSON.stringify(deployment),
  })

export const getFirewallRules = () => request('/api/firewall-rules')

export const createFirewallRule = (rule) =>
  request('/api/firewall-rules', {
    method: 'POST',
    body: JSON.stringify(rule),
  })

export const updateFirewallRule = (id, rule) =>
  request(`/api/firewall-rules/${id}`, {
    method: 'PUT',
    body: JSON.stringify(rule),
  })

export const deleteFirewallRule = (id) =>
  request(`/api/firewall-rules/${id}`, {
    method: 'DELETE',
  })
