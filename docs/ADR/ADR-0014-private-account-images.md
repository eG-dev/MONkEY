# ADR-0014 Private Account Images

_Creation date_: 2026-10-10
_Updated_: 2026-12-25

## Context

Account images must remain private, accept bounded untrusted input, and survive
interruption without leaving database references to unfinished files. SQLite
and the filesystem cannot share a transaction.

## Decision

- Managers upload, replace, and remove images. Ready authenticated Managers
  may read active and retired account images through the ASP.NET Core host; Members may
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
- The host may reject image requests exceeding its transport limit before
  authentication or antiforgery checks; the backend still enforces all access
  and image-validation rules on forwarded and direct requests.
- The browser accepts PNG, JPEG, and WebP source images up to 20 MiB, 16,384
  pixels on either axis and 64 megapixels, so unmodified phone photos work.
  It rejects malformed and animated sources. Managers select a square crop,
  which the browser uploads as a PNG no larger than 512 pixels on either axis;
  the original is not sent to the backend.
- The backend accepts only PNG uploads up to 20 MiB and 512 pixels on either
  axis, including direct API uploads. Reject malformed, unsupported, oversized,
  and animated content, and require the declared content type to match. Validate
  dimensions and chunk lengths before allocating from them and fully decode the
  image. Store a freshly encoded PNG without source metadata. Existing stored
  PNGs remain readable.
- Use MIT-licensed, managed PngSharp for PNG decoding and encoding. The backend
  remains responsible for its input limits and validation even when the library
  provides those checks.
- Create immutable PNG files using generated keys, finish and flush the file
  before committing the account reference atomically. No filesystem operations
  occur inside database transactions. Failure leaves the previous reference
  intact; retries may create harmless unreferenced files.
- Removal clears the reference atomically. Replaced, removed, and interrupted
  upload files are reclaimed only when unreferenced and older than 24 hours,
  with cleanup at startup and hourly. Restrict cleanup to generated image names;
  do not remove unrelated operator files. Interrupted cleanup is retry-safe.
- Historical financial entries are unaffected. Backups include both the
  database and private image directory.

## Alternatives

- SkiaSharp supports the previous direct-upload formats and image resizing, but
  its native assets are unnecessary for browser-prepared PNG uploads. PngSharp
  provides a smaller managed PNG codec.
- ImageSharp offers managed decoding but uses a split license with additional
  commercial-use conditions. PngSharp's MIT license is simpler for a shared
  public self-hosted application.
- Deleting previous files immediately complicates interrupted-operation and
  concurrent-read recovery; grace-period collection avoids that coupling.

## Change History

- 2026-12-25: Consolidate rendering and HTTP handling in the ASP.NET Core host to simplify deployment and dependency maintenance.

- 2026-12-09: Removed image audit-event persistence; file/reference atomicity, authorization and durable cleanup remain unchanged.
- 2026-10-30: Aligned image reads with assigned-active-account Member access and Manager retired-account access; backend checks apply to direct URLs and SSR without changing image storage or cleanup rules.
- 2026-12-06: Raised the upload limit for phone photos and moved resizing to the backend; stored images remain metadata-free PNGs of at most 512 pixels.
- 2026-12-08: Added browser-side crop selection so Managers can choose the visible image area while keeping backend upload validation and storage unchanged.
- 2026-12-09: Permit a Web-BFF transport limit to reject oversized uploads before backend checks, avoiding truncated responses.
- 2026-12-09: Limit backend uploads to browser-sized PNGs and replace SkiaSharp
  with PngSharp to reduce the image-processing footprint.
