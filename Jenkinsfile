
pipeline {
    agent any

    environment {
        K8S_NAMESPACE = 'cloudweave'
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

        stage('Verify Deployment') {
            steps {
                sh '''
                    kubectl get pods -n ${K8S_NAMESPACE}
                    kubectl get services -n ${K8S_NAMESPACE}
                '''
            }
        }
    }

    post {
        success {
            echo 'CloudWeave CI/CD pipeline completed successfully!'
        }

        failure {
            echo 'CloudWeave pipeline failed. Check the stage logs.'
        }

        always {
            echo 'CloudWeave pipeline execution finished.'
        }
    }
}
