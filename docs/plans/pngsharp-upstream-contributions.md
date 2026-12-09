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

Image-upload transport work is independent. Backend integration and its API
changes require their own reviewed implementation proposal; this upstream plan
does not approve them.
