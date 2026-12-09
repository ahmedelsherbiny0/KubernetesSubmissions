# ToDo App

## Deployment

Deploy to Kubernetes with Kustomize:
```bash
kubectl apply -k manifests/
```

## CI/CD Pipeline

The GitHub Actions workflow in `.github/workflows/deploy-the-project.yaml` triggers on pushes to any branch, derives a valid Kubernetes namespace from the branch name (e.g., `assignment-3.7` → `assignment-3-7`, `main` → `main`), builds and pushes `todo-app` and `todo-backend` images to Docker Hub, updates the Kustomize namespace and image placeholders (`PROJECT/TODO_APP_IMAGE` and `PROJECT/TODO_BACKEND_IMAGE`), and verifies deployment with `kubectl apply -k` against an ephemeral `k3d` cluster.

When a non-`main` branch is deleted, `.github/workflows/cleanup-branch-env.yaml` removes the corresponding branch namespace (`kubectl delete namespace`) against an ephemeral `k3d` cluster.

## Endpoints

- `GET /` - Page for viewing and adding new todos.
- `GET /todos` - List all todos.
- `POST /todos` - Create a new todo.
