import { useEffect, useState } from 'react'
import {
  Cloud, LayoutDashboard, Rocket, GitBranch, Shield, Server,
  Boxes, Activity, Bell, Search, Globe, Lock, Layers, Plus,
  ArrowUpRight, RefreshCw, Trash2, Pencil, X, ExternalLink} from 'lucide-react'
import {
  getDeployments, createDeployment, updateDeployment, deleteDeployment, getFirewallRules,
  createFirewallRule, updateFirewallRule, deleteFirewallRule
} from './api'
import './App.css'

const navigation = [
  { name: 'Overview', icon: LayoutDashboard },
  { name: 'Deployments', icon: Rocket },
  { name: 'CI/CD Pipelines', icon: GitBranch },
  { name: 'Security & Firewall', icon: Shield },
  { name: 'Hypervisors', icon: Server },
  { name: 'Containers', icon: Boxes },
  { name: 'Cloud Providers', icon: Cloud },
]

const titles = {
  Overview: 'Infrastructure Overview',
  Deployments: 'Deployment Management',
  'CI/CD Pipelines': 'CI/CD Pipeline Management',
  'Security & Firewall': 'Security & Firewall',
  Hypervisors: 'Hypervisor Management',
  Containers: 'Container Management',
  'Cloud Providers': 'Cloud Provider Integrations',
}

function App() {
  const [page, setPage] = useState('Overview')
  const [environment, setEnvironment] = useState('Public')
  const [applicationName, setApplicationName] = useState('')
  const [hybridTargets, setHybridTargets] = useState(['Public', 'Private'])
  const [provider, setProvider] = useState('AWS')
  const [service, setService] = useState('EC2')
  const [pipeline, setPipeline] = useState('Jenkins')
  const [hypervisor, setHypervisor] = useState('VirtualBox')

  const [deployments, setDeployments] = useState([])
  const [selectedDeployment, setSelectedDeployment] = useState(null)
  const [rules, setRules] = useState([])
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [editingRule, setEditingRule] = useState(null)

  const [ruleForm, setRuleForm] = useState({
    name: '',
    port: 80,
    protocol: 'TCP',
    source_ip: '192.168.1.0/24',
    action: 'ALLOW',
  })

  const loadDeployments = async () => {
    try {
      setDeployments(await getDeployments())
    } catch (err) {
      setError(err.message)
    }
  }

  const editDeployment = async (item) => {
    const name = window.prompt('Update application name:', item.application_name)
    if (name === null || !name.trim()) return
    try {
      await updateDeployment(item.id, { application_name: name.trim() })
      await loadDeployments()
      setNotice(`Deployment #${item.id} updated.`)
      setSelectedDeployment(null)
    } catch (err) {
      showError(err)
    }
  }

  const removeDeployment = async (item) => {
    if (!window.confirm(`Delete deployment #${item.id} (${item.application_name})? Its running Docker container will also be removed.`)) return
    try {
      await deleteDeployment(item.id)
      await loadDeployments()
      setSelectedDeployment(null)
      setNotice(`Deployment #${item.id} deleted.`)
    } catch (err) {
      showError(err)
    }
  }

  const loadRules = async () => {
    try {
      setRules(await getFirewallRules())
    } catch (err) {
      setError(err.message)
    }
  }

  useEffect(() => {
    loadDeployments()
    loadRules()
  }, [])

  const showError = (err) => {
    setNotice('')
    setError(err.message || 'Something went wrong')
  }

  const submitDeployment = async (e) => {
    e.preventDefault()
    if (!applicationName.trim()) {
      setError('Enter an application name before proceeding.')
      return
    }
    if (environment === 'Hybrid' && (hybridTargets.length !== 2 || !hybridTargets.includes('Public') || !hybridTargets.includes('Private'))) {
      setError('Hybrid deployment requires both Public and Private targets.')
      return
    }
    setLoading(true)
    setError('')
    setNotice('')

    try {
      const result = await createDeployment({
        application_name: applicationName,
        targets: environment === 'Hybrid' ? hybridTargets : [environment],
        environment,
        provider: environment === 'Private' ? 'VirtualBox' : 'AWS',
        service: environment === 'Private' ? 'Docker Compose' : environment === 'Hybrid' ? 'EC2 + Docker Compose' : service,
        pipeline: 'Jenkins',
        hypervisor: environment === 'Public' ? 'None' : 'VirtualBox',
      })
      setNotice(`Deployment #${result.id} created. Status: ${result.status}.`)
      await loadDeployments()
    } catch (err) {
      showError(err)
    } finally {
      setLoading(false)
    }
  }

  const submitRule = async (e) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setNotice('')

    try {
      if (editingRule) {
        await updateFirewallRule(editingRule.id, ruleForm)
        setNotice('Firewall rule updated successfully.')
      } else {
        await createFirewallRule(ruleForm)
        setNotice('Firewall rule created successfully.')
      }

      setEditingRule(null)
      setRuleForm({
        name: '',
        port: 80,
        protocol: 'TCP',
        source_ip: '192.168.1.0/24',
        action: 'ALLOW',
      })
      await loadRules()
    } catch (err) {
      showError(err)
    } finally {
      setLoading(false)
    }
  }

  const startEditing = (rule) => {
    setEditingRule(rule)
    setRuleForm({
      name: rule.name,
      port: rule.port,
      protocol: rule.protocol,
      source_ip: rule.source_ip,
      action: rule.action,
    })
    setNotice('')
    setError('')
  }

  const removeRule = async (id) => {
    if (!window.confirm('Delete this firewall rule?')) return

    setError('')
    setNotice('')
    try {
      await deleteFirewallRule(id)
      setNotice('Firewall rule deleted.')
      if (editingRule?.id === id) setEditingRule(null)
      await loadRules()
    } catch (err) {
      showError(err)
    }
  }

  const refreshData = async () => {
    setError('')
    setNotice('')
    setLoading(true)
    await Promise.all([loadDeployments(), loadRules()])
    setLoading(false)
    if (!error) setNotice('Data refreshed.')
  }

  const activeTargets = [...new Set(deployments.flatMap(item => {
    try {
      const targets = typeof item.targets === 'string' ? JSON.parse(item.targets) : item.targets
      return Array.isArray(targets) && targets.length ? targets : [item.environment]
    } catch {
      return [item.environment]
    }
  }))]

  const privateCount = deployments.filter(item =>
    item.environment === 'Private' || item.environment === 'Hybrid'
  ).length

  const runningContainers = deployments.filter(item => item.container_id).length

  const infrastructureStatuses = [
    ['Backend API', 'Connected'],
    ['AWS', 'Public deployment simulated'],
    ['Jenkins', 'Pipeline configured; app trigger not linked'],
    ['Docker', runningContainers ? `${runningContainers} deployment container(s) recorded` : 'Runtime available on VM'],
    ['VirtualBox', privateCount ? `${privateCount} private/hybrid deployment(s)` : 'Available on VM'],
    ['Kubernetes', 'Platform deployment verified'],
  ]

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><Cloud size={25} /></div>
          <div><h2>CloudWeave</h2><span>Hybrid Cloud Platform</span></div>
        </div>

        <div className="nav-label">WORKSPACE</div>
        <nav>
          {navigation.map(({ name, icon: Icon }) => (
            <button key={name}
              className={`nav-link ${page === name ? 'active' : ''}`}
              onClick={() => { setPage(name); setNotice(''); setError('') }}>
              <Icon size={18} /><span>{name}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="connection-dot"><span /> Local development environment</div>
          <div className="version">CLOUDWEAVE · v1.0</div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumb">Workspace <span>/</span> {page}</div>
          <div className="top-actions">
            <div className="search"><Search size={16} /><span>CloudWeave</span></div>
            <button className="icon-button" aria-label="Refresh data" onClick={refreshData}>
              <RefreshCw size={18} />
            </button>
            <button className="icon-button" aria-label="Notifications"><Bell size={19} /></button>
            <div className="avatar">CW</div>
          </div>
        </header>

        <section className="content">
          <div className="page-heading">
            <div>
              <div className="eyebrow">CLOUD INFRASTRUCTURE CONTROL</div>
              <h1>{titles[page]}</h1>
              <p>Configure and coordinate your public and private cloud infrastructure.</p>
            </div>
            <div className="environment-badge"><span /> Local workspace</div>
          </div>

          {notice && <div className="notice">{notice}</div>}
          {error && <div className="notice" role="alert">Error: {error}</div>}

          {page === 'Overview' && (
            <>
              <div className="metric-grid">
                <Metric icon={Cloud} label="Active Deployment Targets" value={activeTargets.length} detail={activeTargets.length ? activeTargets.join(' · ') : 'No deployments yet'} />
                <Metric icon={Rocket} label="Deployment Requests" value={deployments.length} detail={`${runningContainers} with recorded containers`} />
                <Metric icon={GitBranch} label="CI/CD Engine" value="Jenkins" detail="Platform pipeline configured" />
                <Metric icon={Shield} label="Security Rules" value={rules.length} detail="Live records from API" />
              </div>

              <div className="section-grid">
                <div className="panel deployment-panel">
                  <div className="panel-heading">
                    <div><h3>Quick Deployment</h3><p>Configure a deployment request</p></div>
                    <Rocket size={20} />
                  </div>
                  <form onSubmit={submitDeployment}>
                    <div style={{marginBottom:18}}>
                      <label htmlFor="application-name">Application Name</label>
                      <input id="application-name" value={applicationName}
                        onChange={e => setApplicationName(e.target.value)}
                        placeholder="Enter application name" maxLength={60} required />
                    </div>
                    <label>Deployment environment</label>
                    <div className="choice-grid">
                      {['Public', 'Private', 'Hybrid'].map(item => (
                        <button type="button" key={item}
                          onClick={() => setEnvironment(item)}
                          className={`choice ${environment === item ? 'selected' : ''}`}>
                          {item === 'Public' ? <Globe /> : item === 'Private' ? <Lock /> : <Layers />}
                          {item}
                        </button>
                      ))}
                    </div>
                    <div className="form-grid">
                      {environment === 'Public' ? (
                        <>
                          <div>
                            <label>Cloud provider</label>
                            <select value={provider} onChange={e => {
                              setProvider(e.target.value)
                              setService(e.target.value === 'AWS' ? 'EC2' : 'Compute instance')
                            }}>
                              <option>AWS</option>
                              <option>Azure</option>
                              <option>Google Cloud</option>
                              <option>Oracle Cloud</option>
                            </select>
                          </div>
                          <div>
                            <label>Deployment service</label>
                            <select value={service} onChange={e => setService(e.target.value)}>
                              {provider === 'AWS' ? (
                                <>
                                  <option>EC2</option>
                                  <option>Lambda</option>
                                </>
                              ) : (
                                <>
                                  <option>Compute instance</option>
                                  <option>Serverless function</option>
                                </>
                              )}
                            </select>
                          </div>
                          <div>
                            <label>CI/CD pipeline</label>
                            <input value="Jenkins" readOnly />
                          </div>
                        </>
                      ) : environment === 'Private' ? (
                        <>
                          <div>
                            <label>Private infrastructure</label>
                            <input value="VirtualBox" readOnly />
                          </div>
                          <div>
                            <label>CI/CD pipeline</label>
                            <input value="Jenkins" readOnly />
                          </div>
                        </>
                      ) : (
                        <>
                          <div>
                            <label>Hybrid infrastructure</label>
                            <input value="AWS + VirtualBox" readOnly />
                          </div>
                          <div>
                            <label>CI/CD pipeline</label>
                            <input value="Jenkins" readOnly />
                          </div>
                        </>
                      )}
                    </div>
                    <button className="primary-button" type="submit" disabled={loading}>
                      <Plus size={17} /> {loading ? 'Saving...' : 'Create deployment request'}
                    </button>
                  </form>
                </div>

                <div className="panel status-panel">
                  <div className="panel-heading">
                    <div><h3>Infrastructure Status</h3><p>Current recorded platform capabilities</p></div>
                    <Activity size={20} />
                  </div>
                  {infrastructureStatuses.map(([name, status]) => (
                    <div className="status-row" key={name}>
                      <span>{name}</span><span className="status-pending">{status}</span>
                    </div>
                  ))}
                  <div className="panel-foot">Statuses reflect recorded deployments and verified platform configuration; AWS provisioning and per-application Jenkins triggering remain unimplemented.</div>
                </div>
              </div>

              <div className="panel bottom-panel">
                <div className="panel-heading">
                  <div><h3>Platform Modules</h3><p>CloudWeave management capabilities</p></div>
                </div>
                <div className="module-grid">
                  {[
                    ['Public Cloud', 'AWS EC2 and Lambda deployment', Globe],
                    ['Private Cloud', 'Hypervisor-based infrastructure', Server],
                    ['CI/CD Automation', 'Jenkins pipeline execution', GitBranch],
                    ['Security', 'Editable firewall configurations', Shield],
                  ].map(([name, desc, Icon]) => (
                    <button className="module-card" key={name}
                      onClick={() => setPage(name === 'Security' ? 'Security & Firewall' : name === 'CI/CD Automation' ? 'CI/CD Pipelines' : name === 'Private Cloud' ? 'Hypervisors' : 'Cloud Providers')}>
                      <Icon size={21} /><div><strong>{name}</strong><span>{desc}</span></div><ArrowUpRight size={16} />
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {page === 'Deployments' && (
            <div className="panel">
              <div className="panel-heading">
                <div><h3>Deployment Requests</h3><p>Records retrieved from the CloudWeave API</p></div>
                <button className="secondary-button" onClick={loadDeployments}><RefreshCw size={16} /> Refresh</button>
              </div>
              <button className="secondary-button" onClick={() => setPage('Overview')}>Create deployment <Plus size={16} /></button>
              {deployments.length === 0 ? <EmptyState text="No deployment records found." /> :
                <div className="table-wrap"><table>
                  <thead><tr><th>ID</th><th>Application</th><th>Environment</th><th>Provider</th><th>Service</th><th>Pipeline</th><th>Hypervisor</th><th>Status</th><th>Details</th></tr></thead>
                  <tbody>{deployments.map(item => (
                    <tr key={item.id}>
                      <td>{item.id}</td><td>{item.application_name || 'CloudWeave Application'}</td><td>{item.environment}</td><td>{item.provider}</td>
                      <td>{item.service}</td><td>{item.pipeline}</td><td>{item.hypervisor}</td>
                      <td>{item.status}</td>
                      <td style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}>
                        <button className="secondary-button" onClick={() => setSelectedDeployment(item)}>View</button>
                        {item.url && <button className="secondary-button" onClick={() => window.open(item.url, '_blank', 'noopener,noreferrer')}>Open App <ExternalLink size={14}/></button>}
                        <button className="secondary-button" onClick={() => editDeployment(item)}><Pencil size={14}/> Update</button>
                        <button className="secondary-button" onClick={() => removeDeployment(item)}><Trash2 size={14}/> Delete</button>
                      </td>
                    </tr>
                  ))}</tbody>
                </table></div>}
              {selectedDeployment && (
                <div className="panel" style={{marginTop:20}}>
                  <div className="panel-heading">
                    <div><h3>{selectedDeployment.application_name || 'CloudWeave Application'}</h3><p>Deployment #{selectedDeployment.id}</p></div>
                    <button className="icon-button" onClick={() => setSelectedDeployment(null)} aria-label="Close details"><X size={18}/></button>
                  </div>
                  <div className="form-grid">
                    <div><label>Deployment method</label><strong>{selectedDeployment.environment}</strong></div>
                    <div><label>Provider / target</label><strong>{selectedDeployment.provider}</strong></div>
                    <div><label>Service</label><strong>{selectedDeployment.service}</strong></div>
                    <div><label>CI/CD</label><strong>{selectedDeployment.pipeline}</strong></div>
                    <div><label>Hypervisor</label><strong>{selectedDeployment.hypervisor}</strong></div>
                    <div><label>Current status</label><strong>{selectedDeployment.status}</strong></div>
                  </div>
                  {selectedDeployment.url ? (
                    <div className="notice">
                      <p><strong>Application is deployed and available.</strong></p>
                      <p>Deployment URL: {selectedDeployment.url}</p>
                      {selectedDeployment.port && <p>Port: {selectedDeployment.port}</p>}
                      <a
                        className="primary-button"
                        href={selectedDeployment.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{display: 'inline-flex', alignItems: 'center', gap: 8, textDecoration: 'none', marginTop: 12}}
                      >
                        <ExternalLink size={17} /> View Application
                      </a>
                    </div>
                  ) : (
                    <div className="notice">
                      {selectedDeployment.provider?.includes('AWS')
                        ? 'AWS deployment is currently simulated. No live public application URL is available.'
                        : 'No live application URL is available for this deployment.'}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {page === 'CI/CD Pipelines' && (
            <div className="panel">
              <h3>Pipeline Configuration</h3>
              <p className="muted">Jenkins is the primary CI/CD execution engine. Azure Pipelines is an additional selectable option. GitHub Actions is not used.</p>
              <div className="form-grid">
                <div><label>Pipeline provider</label>
                  <select value={pipeline} onChange={e => setPipeline(e.target.value)}>
                    <option>Jenkins</option><option>Azure Pipelines</option>
                  </select>
                </div>
                <div><label>Source control</label><input value="GitHub repository" readOnly /></div>
              </div>
              <div className="notice">Pipeline execution is unavailable until the selected CI/CD server is configured.</div>
              <EmptyState text="No pipeline runs recorded." />
            </div>
          )}

          {page === 'Security & Firewall' && (
            <div className="panel">
              <div className="panel-heading">
                <div><h3>Firewall Rule Management</h3><p>Create, edit and delete firewall rule records</p></div>
                <Shield size={20} />
              </div>
              <form onSubmit={submitRule}>
                <div className="form-grid">
                  <div><label>Rule name</label>
                    <input required value={ruleForm.name} onChange={e => setRuleForm({...ruleForm, name: e.target.value})} placeholder="e.g. Web HTTP" />
                  </div>
                  <div><label>Port</label>
                    <input required type="number" min="1" max="65535" value={ruleForm.port} onChange={e => setRuleForm({...ruleForm, port: Number(e.target.value)})} />
                  </div>
                  <div><label>Protocol</label>
                    <select value={ruleForm.protocol} onChange={e => setRuleForm({...ruleForm, protocol: e.target.value})}>
                      <option>TCP</option><option>UDP</option><option>ICMP</option>
                    </select>
                  </div>
                  <div><label>Source IP / CIDR</label>
                    <input required value={ruleForm.source_ip} onChange={e => setRuleForm({...ruleForm, source_ip: e.target.value})} placeholder="192.168.1.0/24" />
                  </div>
                  <div><label>Action</label>
                    <select value={ruleForm.action} onChange={e => setRuleForm({...ruleForm, action: e.target.value})}>
                      <option>ALLOW</option><option>DENY</option>
                    </select>
                  </div>
                </div>
                <div className="form-actions">
                  <button className="primary-button" type="submit" disabled={loading}>
                    {editingRule ? <Pencil size={16} /> : <Plus size={16} />}
                    {loading ? 'Saving...' : editingRule ? 'Update rule' : 'Create rule'}
                  </button>
                  {editingRule && <button type="button" className="secondary-button" onClick={() => {
                    setEditingRule(null)
                    setRuleForm({name: '', port: 80, protocol: 'TCP', source_ip: '192.168.1.0/24', action: 'ALLOW'})
                  }}><X size={16} /> Cancel edit</button>}
                </div>
              </form>

              <div className="notice">Important: These rules are stored in the database only. They are not yet applied to an operating-system firewall or cloud security group.</div>
              <div className="panel-heading">
                <div><h3>Saved Firewall Rules</h3><p>{rules.length} rule(s) retrieved from API</p></div>
                <button className="secondary-button" onClick={loadRules}><RefreshCw size={16} /> Refresh</button>
              </div>
              {rules.length === 0 ? <EmptyState text="No firewall rules found." /> :
                <div className="table-wrap"><table>
                  <thead><tr><th>ID</th><th>Name</th><th>Port</th><th>Protocol</th><th>Source IP</th><th>Action</th><th>Manage</th></tr></thead>
                  <tbody>{rules.map(rule => (
                    <tr key={rule.id}>
                      <td>{rule.id}</td><td>{rule.name}</td><td>{rule.port}</td>
                      <td>{rule.protocol}</td><td>{rule.source_ip}</td><td>{rule.action}</td>
                      <td>
                        <button className="icon-button" aria-label="Edit rule" onClick={() => startEditing(rule)}><Pencil size={16}/></button>
                        <button className="icon-button" aria-label="Delete rule" onClick={() => removeRule(rule.id)}><Trash2 size={16}/></button>
                      </td>
                    </tr>
                  ))}</tbody>
                </table></div>}
            </div>
          )}

          {page === 'Hypervisors' && (
            <div className="panel">
              <h3>Hypervisor Selection</h3>
              <p className="muted">Choose the private infrastructure platform. Multiple targets can be configured for multi-hypervisor deployment.</p>
              <div className="provider-grid">
                {['VirtualBox', 'VMware', 'Hyper-V', 'KVM'].map(item => (
                  <button className={`provider-card ${hypervisor === item ? 'chosen' : ''}`} key={item} onClick={() => setHypervisor(item)}>
                    <Server size={22}/><strong>{item}</strong><span>{hypervisor === item ? 'Selected' : 'Not connected'}</span>
                  </button>
                ))}
              </div>
              <div className="notice">Selected hypervisor: {hypervisor}. Connect its host or management API before deployment.</div>
            </div>
          )}

          {page === 'Containers' && (
            <div className="panel">
              <h3>Container Management</h3>
              <p className="muted">Docker is required for image builds and container lifecycle management. Kubernetes is available as a separate orchestration layer.</p>
              <div className="provider-grid">
                <div className="provider-card"><Boxes/><strong>Docker</strong><span>Not installed</span></div>
                <div className="provider-card"><Layers/><strong>Kubernetes</strong><span>Not configured</span></div>
              </div>
            </div>
          )}

          {page === 'Cloud Providers' && (
            <div className="panel">
              <h3>Cloud Provider Integrations</h3>
              <p className="muted">CloudWeave is designed for public, private and hybrid infrastructure.</p>
              <div className="provider-grid">
                {['AWS · EC2 / Lambda', 'Microsoft Azure', 'Google Cloud Platform', 'Oracle Cloud'].map(item => (
                  <div className="provider-card" key={item}><Cloud size={22}/><strong>{item}</strong><span>Integration not configured</span></div>
                ))}
              </div>
              <div className="notice">Provider credentials must be configured securely before live deployments.</div>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}

function Metric({ icon: Icon, label, value, detail }) {
  return <div className="metric-card">
    <div className="metric-top"><span>{label}</span><Icon size={19}/></div>
    <strong>{value}</strong><p>{detail}</p>
  </div>
}

function EmptyState({ text }) {
  return <div className="empty-state"><Activity size={22}/><span>{text}</span></div>
}

export default App
