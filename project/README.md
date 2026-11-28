# 방명록 DevOps 프로젝트

## 1\. 프로젝트 목표

6주차부터 사용한 Flask 방명록을 Docker, GitHub Actions, GHCR, Kubernetes, Argo CD로 빌드하고 배포했다. 코드와 배포 설정의 변경을 PR로 검증하고, Git을 배포 상태의 기준으로 삼는 과정을 확인했다.

## 2\. 아키텍처

```text
코드 변경 → PR → 필수 CI 검사 → main 병합 → GitHub Actions → GHCR 이미지
                                      ↓
                    이미지 태그를 deployment.yaml에 기록하는 PR
                                      ↓
                              Argo CD 자동 동기화
                                      ↓
사용자 → NodePort 30080 → guestbook Service(80) → Flask Pod 5개(5000)
                                                 ↘ Redis Service(6379) → Redis Pod
                         ConfigMap(APP\_TITLE, THEME\_COLOR)과 Secret 주입
```

|구성 요소|역할|
|-|-|
|Flask|방명록 화면과 `/healthz`, `/readyz` 제공|
|Redis|방명록 데이터 저장|
|Docker / GHCR|애플리케이션 이미지 생성과 보관|
|GitHub Actions|PR 검사, 테스트와 이미지 빌드 및 게시|
|Kubernetes / Minikube|컨테이너 실행, Service 연결, 복제본과 상태 관리|
|Argo CD|Git의 `main` 브랜치와 클러스터 상태를 동기화|

## 3\. 실행 방법

Docker Desktop의 WSL 통합, Minikube, `kubectl`, Git이 필요하다. 이 저장소의 배포 기준 브랜치는 `main`이다. 저장소의 기본 브랜치가 다른 경우에도 아래처럼 `main`으로 전환한다.

```bash
git clone https://github.com/yeon119/devops.git
cd devops
git switch main
minikube start --driver=docker
```

실제 Secret은 Git에 넣지 않는다. 예시 파일을 복사한 뒤 `guestbook/k8s/secret.yaml`의 예시 값을 자신의 로컬 값으로 교체한다. **실제 Secret 값은 화면 캡처나 README에도 넣지 않는다.**

```bash
cp guestbook/k8s/secret.yaml.example guestbook/k8s/secret.yaml
nano guestbook/k8s/secret.yaml
kubectl apply -f guestbook/k8s/redis.yaml
kubectl apply -f guestbook/k8s/configmap.yaml
kubectl apply -f guestbook/k8s/secret.yaml
kubectl apply -f guestbook/k8s/deployment.yaml
kubectl apply -f guestbook/k8s/service.yaml
kubectl rollout status deployment/guestbook --timeout=300s
kubectl get deployment guestbook redis
```

접속하려면 다음 명령을 **열어 둔 터미널에서** 실행하고 브라우저에서 `http://localhost:8080`으로 이동한다.

```bash
kubectl port-forward svc/guestbook 8080:80
```

GitOps를 사용하려면 Argo CD를 설치한 뒤 저장소 루트의 `argocd-application.yaml`을 등록한다. 등록 후 `kubectl get application guestbook -n argocd`에서 `Synced`와 `Healthy`를 확인한다.

## 4\. 배포 절차와 확인 결과

1. 코드를 기능 브랜치에서 수정하고 PR을 만든다. `main`에는 직접 푸시하지 않는다.
2. GitHub Actions의 `build` 검사가 통과하면 PR을 병합한다.
3. `main`의 빌드가 GHCR에 커밋 해시 태그의 이미지를 게시한다.
4. `guestbook/k8s/deployment.yaml`의 `image:`를 새 태그로 바꾸는 별도 PR을 병합한다.
5. Argo CD가 Git의 변경을 감지해 Kubernetes Deployment를 갱신한다.
6. `kubectl get deployment guestbook`의 `READY`, 실제 이미지 태그, Argo CD의 `Synced / Healthy`를 확인한다.

이번 실습에서는 제목을 `CI/CD`로 바꾼 뒤 이미지 `ghcr.io/yeon119/guestbook:054f9b5`를 배포했고, guestbook Deployment `5/5`와 Argo CD `Synced / Healthy`를 확인했다.

## 5\. 설정 변경과 GitOps 실험

|실험|변경과 관찰|
|-|-|
|복제본 변경|PR #9에서 `replicas: 5`를 `4`로 바꾸자 Argo CD가 4개로 배포했다. PR #10으로 되돌린 뒤 5개가 됐다.|
|selfHeal|`kubectl scale deployment guestbook --replicas=10`으로 직접 변경했지만 Git에 적힌 4개로 복구됐다.|
|prune|PR #11로 `hello` ConfigMap을 추가하자 클러스터에 생성됐다. PR #12로 파일을 지우자 ConfigMap도 삭제됐다.|
|코드와 이미지|PR #13으로 제목을 수정했고, PR #14에서 새 이미지 태그를 배포 설정에 기록했다.|

ConfigMap의 현재 설정은 `APP\_TITLE: "방명록 (k8s)"`, `THEME\_COLOR: "#16a34a"`이다. 환경 변수로 주입한 ConfigMap 값을 변경한 경우 기존 Pod에 즉시 반영되지 않을 수 있으므로 새 Pod가 시작됐는지 확인한다.

## 6\. 트러블슈팅 기록

### 사례 1: GHCR 이미지 가져오기 실패

* **증상:** 새 guestbook Pod가 `ImagePullBackOff`였고 배포가 완료되지 않았다.
* **확인:** `kubectl describe pod`의 Events에서 GHCR의 `401 Unauthorized`를 확인했다.
* **원인:** 공개 인증 없이 가져올 수 없는 이미지 패키지였다.
* **조치:** 해당 GHCR 패키지를 Public으로 전환했다.
* **결과:** 이미지를 가져올 수 있었고 이후 배포를 진행했다.

### 사례 2: CI 코드 검사 실패

* **증상:** PR의 `build` 검사가 실패했다.
* **확인:** GitHub Actions의 Ruff 로그에서 `F821 Undefined name APP\_TITL`을 확인했다.
* **원인:** 코드에서 변수 이름을 잘못 적었다.
* **조치:** 변수 이름을 수정하고 PR 검사를 다시 실행했다.
* **결과:** 검사가 통과했다.

### 사례 3: Docker와 Minikube 연결 문제

* **증상:** 며칠 뒤 WSL에서 Minikube API 서버에 연결할 수 없었다.
* **확인:** `minikube status`에서 Docker 명령을 찾지 못한다는 메시지를 확인했다.
* **원인:** Docker Desktop의 WSL 통합이 사용할 수 없는 상태였다.
* **조치:** Docker Desktop과 WSL 통합을 복구하고 Minikube를 시작했다.
* **결과:** API 서버와 Redis, guestbook Deployment 상태를 다시 확인할 수 있었다.

## 7\. 배운 점과 다음 개선

* CI가 이미지를 게시해도 Git의 `image:` 값이 그대로면 Argo CD는 새 이미지를 배포하지 않는다.
* `Synced`만으로 서비스가 정상이라는 뜻은 아니다. `Healthy`, Deployment `READY`, Pod 이벤트와 로그를 함께 확인해야 한다.
* GitOps 환경에서 운영 변경은 Git의 PR과 병합 기록으로 남기는 것이 재현과 되돌리기에 유리하다.

