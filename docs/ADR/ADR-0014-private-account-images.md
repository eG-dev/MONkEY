# ADR-0014 Private Account Images

_Creation date_: 2026-10-10
_Updated_: 2026-12-08

## Context

Account images must remain private, accept bounded untrusted input, and survive
interruption without leaving database references to unfinished files. SQLite
and the filesystem cannot share a transaction.

## Decision

- Managers upload, replace, and remove images. Ready authenticated Managers
  may read active and retired account images through the Web-BFF; Members may
  read only images of their assigned active accounts under
  [ADR-0003](ADR-0003-shared-instance-access.md) and
  [ADR-0009](ADR-0009-shared-accounts.md). Apply the account-access check in the
  backend before reading/serving the file, including direct API and SSR requests.
  Inaccessible and nonexistent account IDs use the same `404`/`not_found`
  response. Assignment revocation or account retirement denies subsequent
  Member image requests, even with an existing session.
- Enforce roles and antiforgery in the backend and use no-store responses.
  Never expose the image directory as static content or treat possession of an
  image URL/key as authorization. Previously delivered images cannot be recalled.
- Accept PNG, JPEG, and WebP up to 20 MiB, 16,384 pixels on either axis and
  64 megapixels, so unmodified phone photos work. Reject oversized, malformed,
  unsupported, and animated content. Declared content type must match decoded
  format. The browser checks the selected source and lets Managers select a square
  crop, uploading it as PNG; the original is not sent to the backend. The backend
  validates the actual uploaded content, applies EXIF orientation and scales
  larger images down to at most 512 pixels on the longest side, preserving aspect
  ratio. It does not crop, and direct uploads retain the same validation.
- Use MIT-licensed SkiaSharp with its Linux NoDependencies native assets.
  Decode with bounded pixels, reduced-size decoding where supported, and encode fresh PNGs without source metadata.
- Create immutable PNG files using generated keys, finish and flush the file
  before committing the account reference and audit event atomically. No
  filesystem operations occur inside database transactions. Failure leaves the
  previous reference intact; retries may create harmless unreferenced files.
- Removal clears the reference atomically. Replaced, removed, and interrupted
  upload files are reclaimed only when unreferenced and older than 24 hours,
  with cleanup at startup and hourly. Restrict cleanup to generated image names;
  do not remove unrelated operator files. Interrupted cleanup is retry-safe.
- Historical financial entries are unaffected. Backups include both the
  database and private image directory.

## Alternatives

- ImageSharp offers managed decoding but uses a split license with additional
  commercial-use conditions. SkiaSharp's MIT license is simpler for a shared
  public self-hosted application; Linux native deployment is verified in the
  production image.
- Deleting previous files immediately complicates interrupted-operation and
  concurrent-read recovery; grace-period collection avoids that coupling.

## Change History

- 2026-10-30: Aligned image reads with assigned-active-account Member access and Manager retired-account access; backend checks apply to direct URLs and SSR without changing image storage or cleanup rules.
- 2026-12-06: Raised the upload limit for phone photos and moved resizing to the backend; stored images remain metadata-free PNGs of at most 512 pixels.
- 2026-12-08: Added browser-side crop selection so Managers can choose the visible image area while keeping backend upload validation and storage unchanged.
