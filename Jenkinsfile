pipeline {
    agent any

    options {
        timestamps()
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
                sh '''
                    python3 -m venv .venv
                    .venv/bin/python -m pip install --upgrade pip
                    .venv/bin/pip install -r backend/requirements.txt
                    PYTHONPATH=backend .venv/bin/python -m compileall -q backend/app
                    PYTHONPATH=backend .venv/bin/python -c "from app.main import app; print('CloudWeave API loaded:', app.title)"
                '''
            }
        }
    }

    post {
        success {
            echo 'CloudWeave CI completed successfully.'
        }
        failure {
            echo 'CloudWeave CI failed. Review the stage logs.'
        }
    }
}
