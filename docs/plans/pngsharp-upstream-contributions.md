# PngSharp upstream contributions

## Purpose

Contribute generally useful decoder improvements to
[PngSharp](https://github.com/Zeejfps/PngSharp) rather than maintaining
duplicate PNG parsing in POCKET MONkEY. These are proposals for upstream
review, not changes accepted by its maintainers. The application remains
responsible for enforcing [ADR-0014](../ADR/ADR-0014-private-account-images.md).

## Candidate contributions

### Bound chunk allocations

In the source associated with PngSharp 0.6.1,
[PngReader](https://github.com/Zeejfps/PngSharp/blob/a91f2b0b98e0facce023ef5d57823f94f2401447/PngSharp/Decoder/PngReader.cs)
allocates arrays for several chunks using their declared length before
reading their contents. A short or malformed input can therefore request an
allocation much larger than the available data. This observation is based on
source inspection; reproduce it with a safely bounded test before proposing a
fix.

- Validate chunk lengths, conversions and format-specific limits before
  allocating. For seekable streams, account for the remaining data and CRC;
  for non-seekable streams, do not assume `Length` or `Position` is available.
- Consider a caller-configurable chunk or total input budget and incremental
  reading for non-seekable streams. Agree API defaults and compatibility with
  the maintainer; do not impose POCKET MONkEY's limits on all consumers.
- Test short reads, truncated chunks, impossible lengths and limits at their
  boundaries without making large allocations. Preserve valid PNG decoding and
  CRC checks for seekable and non-seekable streams.

### Bound dimensions and decoded data

The public [decode API](https://github.com/Zeejfps/PngSharp/blob/a91f2b0b98e0facce023ef5d57823f94f2401447/PngSharp/Api/Png.cs)
returns dimensions after decoding, while the
[Adam7 decoder](https://github.com/Zeejfps/PngSharp/blob/a91f2b0b98e0facce023ef5d57823f94f2401447/PngSharp/Decoder/States/DecodeAdam7PixelDataState.cs)
allocates pixel buffers from the header dimensions. Consider an early header
inspection API or configurable decode limits so callers can reject excessive
width, height, pixel count and decoded bytes before such allocations.

- Validate header fields and use checked size arithmetic before allocating.
  Bound decompressed output as well as the declared dimensions.
- Cover limits exactly at and just beyond the boundary, malformed dimensions,
  arithmetic overflow, and both interlaced and non-interlaced images. Verify
  ordinary decoding and existing API behavior remain compatible.
- Confirm with the maintainer whether one options API, a header-inspection
  API, or another approach best fits the library.

## Contribution and adoption

1. Recheck upstream's current code, issues and contribution guidance; prepare
   minimal reproducible tests and discuss the fixes with its maintainer.
   Coordinate privately first if a finding warrants security handling.
2. Submit focused upstream changes with regression tests and documentation.
   Track the resulting issues and pull requests here when they exist; do not
   assume acceptance or a release date.
3. Before POCKET MONkEY relies on a fix, verify it in a published PngSharp
   version, pin that version, and test the actual backend contract, including
   animation rejection, metadata-free output and the 512-pixel limits. Upstream
   limits do not replace authorization or application-specific validation.
4. If a suitable release is unavailable when needed, revisit the integration
   approach with the project rather than silently weakening validation or
   maintaining an unreviewed parser.

Image-upload transport work is independent.

## Backend integration proposal R1

### Purpose and responsibilities

Implement [ADR-0014](../ADR/ADR-0014-private-account-images.md) using
PngSharp 0.6.1 while preserving the committed Web-BFF transport limit. The
existing `PocketMonkey.Host.Services.AccountImages` in
[AccountImages.cs](../../app/backend/PocketMonkey.Host/Services/AccountImages.cs)
owns upload validation, normalization and image-file lifecycle. Replace its
SkiaSharp processing with PngSharp and a narrow, bounded PNG preflight:
inspect the signature, header dimensions and chunk boundaries before decoding,
reject animation chunks, and prevent declared chunk lengths from exceeding the
available input. The preflight does not replace full decoding and encoding.

Rebuild the output without source metadata while preserving the pixel data,
palette and transparency needed to render it. Retain the current streamed
20 MiB body limit and draining behavior. Map malformed input and size
violations to the existing error codes; do not hide unrelated processing or
storage failures. Keep the existing immutable-file and audit workflow.

### API and data

- The existing `PocketMonkey.Host.Endpoints.AccountImageEndpoints` in
  [AccountImageEndpoints.cs](../../app/backend/PocketMonkey.Host/Endpoints/AccountImageEndpoints.cs)
  keeps the same routes, role checks and response shapes. Manager `PUT`
  accepts only `image/png`, with dimensions from 1 to 512 on each axis;
  direct JPEG, WebP and larger PNG uploads are rejected. The browser continues
  to accept and crop the existing source formats.
- Keep `image_too_large`/413 for the existing body limit,
  `image_dimensions`/400 for unsupported dimensions, and
  `invalid_image`/400 for malformed, animated or unsupported input.
  Preserve the Web-BFF's earlier 413 transport rejection and existing
  authentication, antiforgery and account-access behavior.
- No entity, database schema, migration, job, financial history or existing
  image-file format changes. Previously stored PNGs remain readable; file
  writes, database references, audit rollback and orphan cleanup retain their
  existing recovery behavior.

### Dependencies and verification

- Replace SkiaSharp references in
  [PocketMonkey.Host.csproj](../../app/backend/PocketMonkey.Host/PocketMonkey.Host.csproj)
  and update the affected lock files. Remove SkiaSharp usage from the existing
  `RuntimeChecks.Tests.ImagePersistenceCheck` in
  [ImagePersistenceCheck.cs](../../tests/integration/RuntimeChecks/Tests/ImagePersistenceCheck.cs).
  Review applicable third-party notices and update the
  [account-image guide](../wiki/users/Accounts-and-Transactions.md).
- Extend the existing real-stack checks in
  [images-api.spec.ts](../../tests/e2e/specs/accounts/images-api.spec.ts) for
  dimension boundaries, format and content-type rejection, malformed and
  oversized chunk lengths, animated PNGs, metadata removal, transparency,
  previously stored images, and unchanged authorization and transport errors.
  Keep the persistence and failure-recovery check, replacing its obsolete
  JPEG-orientation expectation with a PNG-compatible check.
- Run the relevant backend build and image E2E/persistence checks against the
  production-style image, including the existing transport regressions.
  Report actual results and compare the shipped image footprint if feasible.

### Review

This proposal temporarily uses a small application preflight because the
upstream limits are not yet available in a released package. Reassess it when
the upstream contributions are released; application-specific limits remain
the backend's responsibility. The upstream proposal does not approve this
backend design. Explicit approval of **backend integration proposal R1** is
required before implementation.

Backend integration proposal R1 was approved on 2026-12-09 for the API,
validation, persistence and verification scope described above.

The backend integration is implemented. Verification passed: the locked
solution build, image persistence probe, E2E TypeScript check, About and
documentation checks, and eight desktop/mobile image API and browser tests
against a production-style image. The upstream contributions remain open.
