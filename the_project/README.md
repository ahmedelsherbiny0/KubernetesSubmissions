# ToDo App

## Deployment

Deploy to Kubernetes with Kustomize:
```bash
kubectl apply -k manifests/
```

## CI/CD Pipeline

The GitHub Actions workflow in `.github/workflows/deploy-the-project.yaml` triggers on pushes to any branch, derives a valid Kubernetes namespace from the branch name (e.g., `assignment-3.7` → `assignment-3-7`, `main` → `main`), builds and pushes `todo-app`, `todo-backend`, and `db-backup` images to Docker Hub, updates the Kustomize namespace and image placeholders (`PROJECT/TODO_APP_IMAGE`, `PROJECT/TODO_BACKEND_IMAGE`, and `PROJECT/DB_BACKUP_IMAGE`), and verifies deployment with `kubectl apply -k` against an ephemeral `k3d` cluster.

When a non-`main` branch is deleted, `.github/workflows/cleanup-branch-env.yaml` removes the corresponding branch namespace (`kubectl delete namespace`) against an ephemeral `k3d` cluster.

## Endpoints

- `GET /` - Page for viewing and adding new todos.
- `GET /todos` - List all todos.
- `POST /todos` - Create a new todo.

## Database Architecture: DBaaS vs DIY (Exercise 3.9)

When running this application in a cloud Kubernetes environment (such as GKE), there are two main ways to host PostgreSQL:

1. **DBaaS (Database-as-a-Service):** A managed cloud database such as **Google Cloud SQL**.
2. **DIY (Do-It-Yourself):** Running PostgreSQL inside the Kubernetes cluster with a `StatefulSet` and `PersistentVolumeClaim` (as currently configured in `manifests/postgres/statefulset.yaml` using `postgres:17.6-alpine`, `replicas: 1`, and a `100Mi` PVC).

### Comparison Overview

| Dimension | DBaaS (e.g., Google Cloud SQL) | DIY in Kubernetes (`StatefulSet` + PVC) |
| :--- | :--- | :--- |
| **Initial setup & work** | Fast to provision via CLI, console, or IaC; main effort is configuring IAM, private VPC networking, or the Cloud SQL Auth Proxy. | Requires authoring and maintaining `StatefulSet`, headless `Service`, `Secret`, and `StorageClass`/PVC manifests; however, the same manifests work locally in `k3d` and CI. |
| **Direct infrastructure cost** | Higher baseline monthly cost due to managed-service markup, dedicated VM pricing, and HA standby fees. | Lower direct bill—you only pay for existing GKE node capacity and persistent disk storage. |
| **Operational / hidden cost** | Low engineering time; team focuses on product features instead of database administration. | Higher hidden cost in developer/SRE hours for upgrades, troubleshooting, monitoring, and incident response. |
| **Maintenance & upgrades** | Automated OS patching, security updates, minor version upgrades, and managed maintenance windows. | Manual image bumps (e.g., upgrading `postgres:17.6-alpine`), major-version data migrations (`pg_upgrade`), and tuning. |
| **High availability & scaling** | Built-in multi-zone failover, automated read replicas, and straightforward vertical/storage scaling. | A single-replica `StatefulSet` is a single point of failure; proper HA requires replication setup or a Kubernetes operator (e.g., CloudNativePG). |
| **Backups & recovery** | Automated daily snapshots, WAL archiving, Point-in-Time Recovery (PITR), and one-click restores out of the box. | Must build, secure, and regularly test custom backup pipelines (e.g., a Kubernetes `CronJob` running `pg_dump` to GCS/S3) and manual restore procedures. |
| **Control & portability** | Limited OS/filesystem access, restricted superuser privileges and extensions, and tighter cloud vendor lock-in. | Full control over PostgreSQL config, extensions, and versions; completely portable across cloud providers, on-premise clusters, and local `k3d`. |

### Pros and Cons

#### DBaaS (e.g., Google Cloud SQL)
- **Pros:**
  - Minimal operational overhead—patching, monitoring metrics, failover, and encryption at rest/in transit are managed by the provider.
  - Reliable, battle-tested automated backups with Point-in-Time Recovery (PITR), drastically lowering the risk of accidental data loss.
  - Faster time to production and predictable reliability for small teams without a dedicated DBA.
- **Cons:**
  - More expensive in direct cloud spend, especially for small dev/branch environments or multi-zone HA setups.
  - Vendor lock-in to cloud-specific networking, IAM, and backup formats.
  - Less flexibility for custom PostgreSQL extensions, low-level kernel/disk tuning, or non-standard configurations.

#### DIY (Self-Hosted PostgreSQL on Kubernetes)
- **Pros:**
  - Cost-efficient for small workloads, ephemeral branch environments (like this repo's per-branch namespaces), and dev/test clusters.
  - Environment parity across local `k3d`, CI pipelines, and cloud clusters with zero vendor lock-in.
  - Full administrative control over database versions, extensions, and resource allocation.
- **Cons:**
  - Heavy Day-2 maintenance burden: upgrades, security patches, disk resizing, and failover are all your team's responsibility.
  - Backups and disaster recovery are error-prone if hand-rolled—an untested `CronJob` backup can fail silently until data is already lost.
  - Achieving production-grade HA in Kubernetes adds significant operational complexity (either manually or via a database operator).

## Database Backups

`manifests/postgres/backup-cronjob.yaml` runs a daily `CronJob` (`0 2 * * *`) using `db-backup/` (`pg_dump` + `@google-cloud/storage`) to upload backups to Google Cloud Storage (`GCS_BUCKET=todo-app-db-backups`).

Create the GCS credentials Secret from the CLI:
```bash
kubectl create secret generic gcs-backup-key --from-file=key.json=/path/to/key.json -n project
```

For local `k3d` testing without GCP, apply `manifests/local-gcs-emulator.yaml` in the target namespace (`fake-gcs-server`).

## Resource Requests & Limits (Exercise 3.11)

All project workloads configure `Burstable` CPU/memory `requests` and `limits`, verified under traffic and CronJob execution with `kubectl top pods -n project`:

| Workload | Requests (CPU / Memory) | Limits (CPU / Memory) |
| :--- | :--- | :--- |
| `todo-app` | `25m` / `64Mi` | `150m` / `128Mi` |
| `todo-backend` | `25m` / `64Mi` | `150m` / `128Mi` |
| `postgres` | `50m` / `128Mi` | `250m` / `256Mi` |
| `todo-cronjob` | `10m` / `32Mi` | `100m` / `64Mi` |
| `postgres-backup` | `25m` / `64Mi` | `200m` / `256Mi` |
| `fake-gcs-server` (local/CI emulator) | `10m` / `32Mi` | `100m` / `128Mi` |
