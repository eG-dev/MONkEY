# PngSharp upstream contributions

Focus on two decoder fixes that benefit all PngSharp callers. Neither requires
a new public API or application-specific limits.

## 1. Validate chunk lengths before allocation

[Upstream PR #16](https://github.com/Zeejfps/PngSharp/pull/16) is open.

Check declared lengths against PNG format rules before allocating. On seekable
streams, verify that the remaining bytes cover the payload and CRC. On
non-seekable streams, buffer large metadata chunks as bytes arrive. Regression
tests cover truncation, short reads, palette limits and CRC validation.

## 2. Validate IHDR fields and pixel buffer sizes

Planned as a separate PR. The first PR checks the IHDR chunk length; this
one checks its contents and the sizes derived from them.

- Validate dimensions, color type and bit depth combinations, compression,
  filter and interlace methods before decoding pixels.
- Use overflow-safe arithmetic for scanlines, Adam7 passes and final pixel
  buffers. Reject invalid headers and sizes the decoder cannot represent
  with a clear format error, without imposing arbitrary image size limits.
- Test valid and invalid boundaries without large allocations. Cover both
  interlaced and non-interlaced images, including packed samples.
- Only extend decompressed-length validation if a regression test demonstrates
  a mismatch between the expected and decoded pixel data.

## Scope and adoption

Configurable resource budgets and a separate header inspection API are not
part of this plan. POCKET MONkEY retains its upload limits, animation rejection
and metadata removal under [ADR-0014](../ADR/ADR-0014-private-account-images.md).

Before removing any duplicate validation, verify the relevant fix in a
published PngSharp version and run the [image workflow checks](../../tests/PocketMonkey.E2E/Accounts/ImagesWorkflowTests.cs)
against that version as described in [ADR-0005](../ADR/ADR-0005-e2e-first-verification.md).
