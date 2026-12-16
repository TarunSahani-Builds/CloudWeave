# CloudWeave
## Hybrid Cloud Deployment Management Platform

CloudWeave is a web-based hybrid cloud deployment management prototype. It provides a centralized dashboard to submit deployment requests, manage deployment records, access privately deployed applications, and manage firewall-rule configurations.

The project demonstrates cloud deployment concepts through Docker, VirtualBox, Nginx, Jenkins, Kubernetes, FastAPI, React and SQLite.

## 1. Project Objectives

- Provide a centralized interface for deployment management.
- Support Private, Public and Hybrid deployment modes.
- Deploy applications as Docker containers on private infrastructure.
- Demonstrate public-cloud deployment through an AWS simulation.
- Provide a common application access point using an Nginx reverse proxy.
- Manage deployment records and firewall-rule configurations.
- Demonstrate CI/CD using Jenkins and platform deployment using Kubernetes.

## 2. Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js |
| Backend | Python, FastAPI |
| Database | SQLite |
| Containerization | Docker |
| Private infrastructure | Ubuntu VM, VirtualBox |
| Reverse proxy | Nginx |
| CI/CD | Jenkins |
| Platform orchestration | Kubernetes |
| Public cloud demonstration | AWS simulation |

## 3. Architecture

The React frontend communicates with the FastAPI backend through REST APIs. The backend validates deployment requests and stores deployment information in SQLite.

For private deployments, the backend uses Docker to create application containers on the CloudWeave Docker network. Nginx acts as a reverse proxy and routes incoming application requests to the corresponding container using its deployment ID.

Jenkins is used for the CloudWeave platform CI/CD pipeline. Kubernetes is used to demonstrate platform deployment and orchestration.

```text
                    User
                     |
                     v
              React Dashboard
                     |
                     v
                FastAPI API
                     |
             +-------+-------+
             |               |
             v               v
          SQLite          Deployment
          Database         Manager
                             |
                  +----------+----------+
                  |                     |
                  v                     v
             Private Target        Public Target
               VirtualBox           AWS Simulation
                  |
                  v
              Docker Network
                  |
                  v
              Nginx Proxy
                  |
                  v
             Deployed App
```

## 4. Deployment Modes

### Private Deployment

Private deployment uses an Ubuntu virtual machine running through VirtualBox.

1. The user submits a Private deployment request.
2. The backend validates the request.
3. Docker creates an application container.
4. The container joins the `cloudweave_default` network.
5. Nginx routes requests to the application using its deployment ID.
6. The dashboard displays the deployment status and application URL.

**Implementation status:** Implemented and tested.

### Public Deployment

Public deployment demonstrates the AWS deployment workflow.

1. The user selects Public and AWS.
2. The backend validates the request.
3. A deployment record is created.
4. The platform records the AWS simulation result.

**Implementation status:** AWS simulation implemented and tested. No actual AWS EC2 instance or public application is provisioned.

### Hybrid Deployment

Hybrid deployment combines private infrastructure with a public-cloud target.

1. The user selects Hybrid.
2. The backend validates both Public and Private targets.
3. A real private Docker application is deployed.
4. The public AWS target is recorded as simulated.
5. The dashboard displays the hybrid deployment status.

**Implementation status:** Implemented and tested. The private target is real; the public AWS target is simulated.

## 5. Nginx Reverse Proxy

CloudWeave uses an Nginx reverse proxy to provide a common application access port.

Instead of requiring a separate host port for every application, the proxy routes requests using deployment IDs.

Example routes:

- `/app/4/`
- `/app/5/`
- `/app/6/`

The proxy listens on host port `8090` and forwards requests to the corresponding application containers on the Docker network.

This reduces the need to configure an additional VirtualBox port-forwarding rule for every new application.

**Implementation status:** Implemented and tested with multiple private application deployments.

## 6. Dashboard Modules

### Overview
Displays deployment information, infrastructure status and platform metrics.

### New Deployment
Allows users to submit Private, Public or Hybrid deployment requests.

### Deployment Management
Displays deployment records and supports viewing details, opening applications, updating application names and deleting deployments.

### Security Rules
Supports creating, viewing, updating and deleting firewall-rule records.

**Important:** Firewall rules are currently stored in SQLite. They are not automatically applied to the Ubuntu operating-system firewall or AWS Security Groups.

### Infrastructure
Displays infrastructure and integration information.

## 7. Backend API

The FastAPI backend exposes REST endpoints for deployment and firewall-rule management.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/` | Backend information |
| GET | `/health` | Health check |
| POST | `/api/deployments` | Create deployment |
| GET | `/api/deployments` | List deployments |
| PUT | `/api/deployments/{deployment_id}` | Update deployment |
| DELETE | `/api/deployments/{deployment_id}` | Delete deployment |
| GET | `/api/firewall-rules` | List firewall rules |
| POST | `/api/firewall-rules` | Create firewall rule |
| PUT | `/api/firewall-rules/{rule_id}` | Update firewall rule |
| DELETE | `/api/firewall-rules/{rule_id}` | Delete firewall rule |

## 8. CI/CD and Kubernetes

Jenkins is configured as the CI/CD engine for the CloudWeave platform. The `CloudWeave-CI` Jenkins job has completed successfully.

Kubernetes platform deployment has also been verified.

The Jenkins pipeline is used for the platform CI/CD workflow. Individual application deployment requests submitted through the dashboard do not currently trigger Jenkins automatically; private application deployment is handled by the backend through Docker.

## 9. Testing and Verification

The following functionality has been tested during project implementation:

| Test | Result |
|---|---|
| Backend health check | Passed |
| Private deployment | Passed |
| Public AWS simulation | Passed |
| Hybrid deployment | Passed |
| Nginx reverse proxy | Passed |
| Multiple application routes | Passed |
| Open App functionality | Passed |
| Deployment listing | Passed |
| Deployment name update | Passed |
| Firewall rule creation | Passed |
| Firewall rule update | Passed |
| Firewall rule deletion | Passed |
| Jenkins CI/CD pipeline | Passed |
| Kubernetes platform deployment | Previously verified |

## 10. Current Limitations

1. Actual AWS EC2 provisioning is not implemented.
2. Hybrid deployment creates a real private application while simulating the public AWS target.
3. Firewall rules are stored in SQLite and are not enforced by operating-system firewalls or AWS Security Groups.
4. Jenkins is not automatically triggered for each individual application deployment.
5. Public deployments do not receive a live application URL.

These limitations are part of the current prototype scope and are not represented as completed integrations.

## 11. Future Enhancements

- Integrate actual AWS EC2 provisioning through AWS APIs.
- Implement AWS Security Group management.
- Apply firewall configurations to real infrastructure.
- Trigger Jenkins pipelines for individual application deployments.
- Support additional cloud providers and hypervisors.
- Add authentication and role-based access control.
- Improve deployment logs, monitoring and error reporting.

## 12. Conclusion

CloudWeave demonstrates the core concepts of hybrid cloud deployment management through a centralized web dashboard. It integrates frontend development, backend APIs, database management, Docker containers, reverse proxy routing, CI/CD and Kubernetes.

The prototype successfully demonstrates private deployment, public-cloud simulation and hybrid deployment workflows. It also identifies the additional integrations required to extend the platform towards real multi-cloud provisioning.

---

**Project:** CloudWeave
**Domain:** Hybrid Cloud Computing and Deployment Management
**Project Type:** Academic Prototype
