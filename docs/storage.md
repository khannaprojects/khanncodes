# Storage Pipeline Overview

This project provides a storage pipeline for handling file uploads with configurable storage backends, antivirus scanning, and automated cleanup.

## Components

- **Upload Middleware** – Uses Multer with disk storage to persist uploads to a temporary directory. File size limits and MIME type filtering (PDF and images by default) are configurable via environment.
- **Storage Service** – Abstraction layer that delegates to pluggable adapters. Supports:
  - Local filesystem storage (default)
  - S3-compatible storage providers using the AWS SDK (AWS S3, MinIO, etc.)
- **Antivirus Hook** – Optional ClamAV-inspired scanner that rejects files containing the EICAR signature. Can be enabled or disabled through configuration.
- **Validation Pipeline** – Ensures uploads conform to allowed MIME types and size restrictions.
- **Temp File Management** – Central utilities manage temporary and processed file paths, enforce naming conventions, and handle cleanup.
- **Cleanup Scheduler** – Cron-based job that removes expired temp and processed files based on retention policies.

## Configuration

All configuration is exposed via the config service (`loadConfig`) and can be overridden through environment variables or programmatically. Key knobs include:

| Environment Variable | Description | Default |
| --- | --- | --- |
| `STORAGE_DRIVER` | `local` or `s3` | `local` |
| `MAX_UPLOAD_SIZE_MB` | Maximum upload size (megabytes) | `10` |
| `ALLOWED_MIME_TYPES` | Comma-separated list of MIME types | `application/pdf,image/png,image/jpeg,image/gif,image/webp` |
| `ENABLE_ANTIVIRUS` | Enable the antivirus scan hook | `false` |
| `TEMP_DIR` | Temporary upload directory | `<project>/storage/temp` |
| `PROCESSED_DIR` | Processed/long-term storage directory | `<project>/storage/processed` |
| `CLEANUP_ENABLED` | Toggle scheduled cleanup | `true` |
| `CLEANUP_SCHEDULE` | Cron expression for cleanup job | `0 * * * *` |
| `TEMP_RETENTION_HOURS` | Hours to retain temp files | `24` |
| `PROCESSED_RETENTION_HOURS` | Hours to retain processed files | `168` |
| `S3_BUCKET` | S3 bucket name (required for `s3` driver) | `""` |
| `S3_REGION` | S3 region | `us-east-1` |
| `S3_ENDPOINT` | Custom endpoint for S3-compatible providers | `undefined` |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | Credentials (optional when using IAM roles) | `undefined` |
| `S3_FORCE_PATH_STYLE` | Use path-style URLs for S3-compatible providers | `false` |
| `S3_BASE_PATH` | Prefix to prepend to stored object keys | `undefined` |

## Usage

1. Instantiate the application via `createApp()`. This sets up the upload route (`POST /upload`), storage service, and optional cleanup scheduler.
2. Send a multipart/form-data request to `/upload` with the `document` field. On success the response contains:
   - `driver` – Selected storage adapter (`local` or `s3`)
   - `location` – Absolute path (local) or `s3://` URI (S3)
   - `key` – Object key (S3 only)
3. Invalid MIME types or antivirus hits return a `400` response with an error message.
4. The cleanup scheduler (cron-based) removes temporary and processed files that exceed the configured retention windows.

## Testing

Jest test suites cover:
- Local and S3 storage adapter behaviour (move/upload operations and cleanup routines)
- Cleanup job retention enforcement
- Upload route acceptance (happy path, invalid MIME types, antivirus rejection)

Run tests with `npm test`.
