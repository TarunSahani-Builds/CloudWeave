
pipeline {
    agent any

    environment {
        K8S_NAMESPACE = 'cloudweave'
        VM_HOST = 'host.docker.internal'
        VM_PORT = '2222'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Frontend Build') {
            steps {
                dir('frontend') {
                    sh 'npm ci'
                    sh 'npm run build'
                }
            }
        }

        stage('Backend Validation') {
            steps {
                dir('backend') {
                    sh '''
                        python3 -m venv venv
                        venv/bin/pip install -r requirements.txt
                        venv/bin/python -m compileall -q app
                    '''
                }
            }
        }

        stage('Build Docker Images') {
            steps {
                sh '''
                    docker build -t cloudweave-backend:latest ./backend
                    docker build -t cloudweave-frontend:latest ./frontend
                '''
            }
        }

        stage('Load Images into Kubernetes') {
            steps {
                sh '''
                    docker save cloudweave-backend:latest cloudweave-frontend:latest -o cloudweave-images.tar
                    docker exec -i desktop-control-plane ctr -n k8s.io images import - < cloudweave-images.tar
                    rm cloudweave-images.tar
                '''
            }
        }

        stage('Deploy to Kubernetes') {
            steps {
                sh '''
                    kubectl apply -f k8s/cloudweave.yaml

                    kubectl rollout restart deployment/backend deployment/frontend -n ${K8S_NAMESPACE}

                    kubectl rollout status deployment/backend -n ${K8S_NAMESPACE} --timeout=180s

                    kubectl rollout status deployment/frontend -n ${K8S_NAMESPACE} --timeout=180s
                '''
            }
        }

        stage('Verify Kubernetes Deployment') {
            steps {
                sh '''
                    kubectl get pods -n ${K8S_NAMESPACE}
                    kubectl get services -n ${K8S_NAMESPACE}
                '''
            }
        }

        stage('Deploy to Private VM') {
            steps {
                withCredentials([
                    sshUserPrivateKey(
                        credentialsId: 'cloudweave-vm-ssh',
                        keyFileVariable: 'VM_SSH_KEY',
                        usernameVariable: 'VM_USER'
                    )
                ]) {
                    sh '''
                        set -e

                        echo "Checking private VM SSH connection..."

                        ssh -i "$VM_SSH_KEY" \
                            -o BatchMode=yes \
                            -o ConnectTimeout=10 \
                            -o StrictHostKeyChecking=accept-new \
                            -p "$VM_PORT" \
                            "$VM_USER@$VM_HOST" "hostname"

                        echo "Preparing CloudWeave deployment package..."

                        tar \
                            --exclude='.git' \
                            --exclude='node_modules' \
                            --exclude='venv' \
                            --exclude='.venv' \
                            --exclude='__pycache__' \
                            --exclude='*.db' \
                            -czf - . |
                        ssh -i "$VM_SSH_KEY" \
                            -o BatchMode=yes \
                            -o StrictHostKeyChecking=accept-new \
                            -p "$VM_PORT" \
                            "$VM_USER@$VM_HOST" '
                                set -e
                                mkdir -p ~/CloudWeave
                                tar -xzf - -C ~/CloudWeave
                                cd ~/CloudWeave
                                docker compose up --build -d
                            '

                        echo "Private VM deployment command completed."
                    '''
                }
            }
        }

        stage('Verify Private VM Deployment') {
            steps {
                withCredentials([
                    sshUserPrivateKey(
                        credentialsId: 'cloudweave-vm-ssh',
                        keyFileVariable: 'VM_SSH_KEY',
                        usernameVariable: 'VM_USER'
                    )
                ]) {
                    sh '''
                        ssh -i "$VM_SSH_KEY" \
                            -o BatchMode=yes \
                            -o StrictHostKeyChecking=accept-new \
                            -p "$VM_PORT" \
                            "$VM_USER@$VM_HOST" '
                                cd ~/CloudWeave
                                docker compose ps
                                curl -fsS http://localhost:8000/health
                                echo
                                curl -fsSI http://localhost:8081
                            '
                    '''
                }
            }
        }
    }

    post {
        success {
            echo 'CloudWeave CI/CD pipeline completed successfully!'
            echo 'Kubernetes and Private VM deployment stages completed.'
        }

        failure {
            echo 'CloudWeave pipeline failed. Check the stage logs.'
        }

        always {
            echo 'CloudWeave pipeline execution finished.'
        }
    }
}
