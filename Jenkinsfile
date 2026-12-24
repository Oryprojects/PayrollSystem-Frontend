pipeline {
    agent any

    options {
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '15'))
        timeout(time: 30, unit: 'MINUTES')
    }

    triggers { githubPush() }

    environment {
        IMAGE      = 'oryprojectsdocker/ofps-frontend'
        DEPLOYMENT = 'ofps-frontend'
    }

    stages {
        stage('Build image') {
            steps {
                sh 'docker build --pull -t $IMAGE:latest -t $IMAGE:$BUILD_NUMBER .'
            }
        }

        stage('Push to Docker Hub') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'dockerhub',
                        usernameVariable: 'DH_USER', passwordVariable: 'DH_PASS')]) {
                    sh '''
                        echo "$DH_PASS" | docker login -u "$DH_USER" --password-stdin
                        docker push "$IMAGE:$BUILD_NUMBER"
                        docker push "$IMAGE:latest"
                    '''
                }
            }
        }

        stage('Deploy to k3s') {
            steps {
                withCredentials([file(credentialsId: 'k3s-kubeconfig', variable: 'KUBECONFIG')]) {
                    sh '''
                        kubectl rollout restart deployment/$DEPLOYMENT
                        kubectl rollout status deployment/$DEPLOYMENT --timeout=5m
                    '''
                }
            }
        }
    }

    post {
        always {
            sh 'docker logout || true'
            sh 'docker rmi "$IMAGE:$BUILD_NUMBER" || true'
            sh 'docker image prune -f || true'
        }
    }
}
