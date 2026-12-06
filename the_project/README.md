# ToDo App

## Deployment

Deploy to Kubernetes with Kustomize:
```bash
kubectl apply -k manifests/
```

## Endpoints

- `GET /` - Page for viewing and adding new todos.
- `GET /todos` - List all todos.
- `POST /todos` - Create a new todo.
