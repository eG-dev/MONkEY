using System.Data;
using Microsoft.EntityFrameworkCore;
using PocketMonkey.Host.Configuration;
using PocketMonkey.Storage.Entities;
using PocketMonkey.Storage;
using SkiaSharp;

namespace PocketMonkey.Host.Services;

public sealed class AccountImages
{
    public const int MaximumBytes = 20 * 1024 * 1024;
    public const int MaximumSourceDimension = 16384;
    public const long MaximumSourcePixels = 64_000_000;
    public const int StoredDimension = 512;
    private readonly PocketMonkeyDbContext database;
    private readonly InstanceSettings settings;
    private readonly ILogger<AccountImages> logger;

    public AccountImages(PocketMonkeyDbContext database, InstanceSettings settings, ILogger<AccountImages> logger)
    {
        this.database = database ?? throw new ArgumentNullException(nameof(database));
        this.settings = settings ?? throw new ArgumentNullException(nameof(settings));
        this.logger = logger ?? throw new ArgumentNullException(nameof(logger));
    }

    public async Task<string?> ReplaceAsync(string id, string actor, HttpRequest request, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(request);
        var account = await database.Accounts.SingleOrDefaultAsync(account => account.Id == id, cancellationToken);

        if (account is null)
        {
            return "not_found";
        }

        if (account.RetiredAtUtc is not null)
        {
            return "account_retired";
        }

        using var input = new MemoryStream();
        var buffer = new byte[8192];

        while (true)
        {
            var read = await request.Body.ReadAsync(buffer, cancellationToken);

            if (read == 0)
            {
                break;
            }

            if (input.Length + read > MaximumBytes)
            {
                try
                {
                    await request.Body.CopyToAsync(Stream.Null, cancellationToken);
                }
                catch (BadHttpRequestException failure) when (failure.StatusCode == StatusCodes.Status413PayloadTooLarge)
                {
                    return "image_too_large";
                }

                return "image_too_large";
            }

            input.Write(buffer, 0, read);
        }

        input.Position = 0;
        using var codec = SKCodec.Create(input);

        if (codec is null)
        {
            return "invalid_image";
        }

        var contentType = codec.EncodedFormat switch
        {
            SKEncodedImageFormat.Png => "image/png",
            SKEncodedImageFormat.Jpeg => "image/jpeg",
            SKEncodedImageFormat.Webp => "image/webp",

            _ => null
        };

        if (contentType is null || request.ContentType?.Split(';')[0].Trim().ToLowerInvariant() != contentType || codec.FrameCount > 1)
        {
            return "invalid_image";
        }

        var width = codec.Info.Width;
        var height = codec.Info.Height;

        if (width is < 1 or > MaximumSourceDimension || height is < 1 or > MaximumSourceDimension || (long)width * height > MaximumSourcePixels)
        {
            return "image_dimensions";
        }

        using var encoded = Normalize(codec);

        if (encoded is null)
        {
            return "invalid_image";
        }

        var key = $"{Guid.NewGuid():N}.png";
        var path = Path.Combine(settings.ImagesPath, key);

        try
        {
            var options = new FileStreamOptions
            {
                Mode = FileMode.CreateNew,
                Access = FileAccess.Write,
                Share = FileShare.None,
                Options = FileOptions.Asynchronous
            };

            if (!OperatingSystem.IsWindows())
            {
                options.UnixCreateMode = UnixFileMode.UserRead | UnixFileMode.UserWrite;
            }

            await using (var output = new FileStream(path, options))
            {
                await output.WriteAsync(encoded.ToArray(), cancellationToken);
                output.Flush(true);
            }

            await using var transaction = await database.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
            await database.Entry(account).ReloadAsync(cancellationToken);

            if (database.Entry(account).State == EntityState.Detached || account.RetiredAtUtc is not null)
            {
                File.Delete(path);
                return database.Entry(account).State == EntityState.Detached ? "not_found" : "account_retired";
            }

            account.ImageKey = key;
            AddAudit(id, actor, "account_image_replaced");
            await database.SaveChangesAsync(cancellationToken);
            await transaction.CommitAsync(cancellationToken);

            return null;
        }
        catch (Exception failure) when (failure is IOException or UnauthorizedAccessException or DbUpdateException)
        {
            logger.LogError(failure, "Account image replacement failed for {AccountId}", id);
            return "image_unavailable";
        }
    }

    public async Task<string?> RemoveAsync(string id, string actor, CancellationToken cancellationToken)
    {
        await using var transaction = await database.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var account = await database.Accounts.SingleOrDefaultAsync(account => account.Id == id, cancellationToken);

        if (account is null)
        {
            return "not_found";
        }

        if (account.RetiredAtUtc is not null)
        {
            return "account_retired";
        }

        if (account.ImageKey is null)
        {
            return null;
        }

        account.ImageKey = null;
        AddAudit(id, actor, "account_image_removed");
        await database.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);

        return null;
    }

    public async Task<Stream?> OpenAsync(string id, CancellationToken cancellationToken, string? memberId = null)
    {
        var key = await AccountReadAccess.Accounts(database, memberId)
            .Where(account => account.Id == id)
            .Select(account => account.ImageKey)
            .SingleOrDefaultAsync(cancellationToken);

        if (!IsGeneratedKey(key))
        {
            return null;
        }

        try
        {
            return new FileStream(Path.Combine(settings.ImagesPath, key!), FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
        }
        catch (Exception failure) when (failure is IOException or UnauthorizedAccessException)
        {
            logger.LogWarning(failure, "Account image unavailable for {AccountId}", id);
            return null;
        }
    }

    public async Task CollectPendingAsync(CancellationToken cancellationToken)
    {
        var pending = await database.PendingImageDeletions.AsNoTracking().ToListAsync(cancellationToken);

        foreach (var item in pending)
        {
            cancellationToken.ThrowIfCancellationRequested();

            if (!IsGeneratedKey(item.ImageKey))
            {
                throw new InvalidDataException("Invalid pending account image key.");
            }

            if (await database.Accounts.AnyAsync(account => account.ImageKey == item.ImageKey, cancellationToken))
            {
                continue;
            }

            File.Delete(Path.Combine(settings.ImagesPath, item.ImageKey));
            await database.PendingImageDeletions.Where(candidate => candidate.ImageKey == item.ImageKey)
                .ExecuteDeleteAsync(cancellationToken);
        }
    }

    public async Task CollectAsync(CancellationToken cancellationToken)
    {
        var referenced = (await database.Accounts
            .Where(account => account.ImageKey != null)
            .Select(account => account.ImageKey!)
            .ToListAsync(cancellationToken)).ToHashSet(StringComparer.Ordinal);
        var cutoff = DateTime.UtcNow.AddHours(-24);

        foreach (var path in Directory.EnumerateFiles(settings.ImagesPath, "*.png"))
        {
            cancellationToken.ThrowIfCancellationRequested();
            var key = Path.GetFileName(path);

            if (IsGeneratedKey(key) && !referenced.Contains(key) && File.GetLastWriteTimeUtc(path) < cutoff)
            {
                File.Delete(path);
            }
        }
    }

    // Decodes at a reduced size where the codec supports it, applies EXIF orientation and fits the longest side to StoredDimension.
    private static SKData? Normalize(SKCodec codec)
    {
        var source = codec.Info;
        var decodeSize = ScaledDecodeSize(codec);
        var decodeInfo = new SKImageInfo(Math.Max(1, decodeSize.Width), Math.Max(1, decodeSize.Height), SKColorType.Bgra8888, SKAlphaType.Premul);
        using var bitmap = new SKBitmap(decodeInfo);

        if (codec.GetPixels(decodeInfo, bitmap.GetPixels()) != SKCodecResult.Success)
        {
            return null;
        }

        var origin = codec.EncodedOrigin;
        var swapped = origin is SKEncodedOrigin.LeftTop or SKEncodedOrigin.RightTop or SKEncodedOrigin.RightBottom or SKEncodedOrigin.LeftBottom;
        var orientedWidth = swapped ? decodeInfo.Height : decodeInfo.Width;
        var orientedHeight = swapped ? decodeInfo.Width : decodeInfo.Height;
        var fit = Math.Min(1f, (float)StoredDimension / Math.Max(orientedWidth, orientedHeight));
        var targetWidth = Math.Max(1, (int)Math.Round(orientedWidth * fit));
        var targetHeight = Math.Max(1, (int)Math.Round(orientedHeight * fit));
        using var target = new SKBitmap(new SKImageInfo(targetWidth, targetHeight, SKColorType.Bgra8888, SKAlphaType.Premul));
        using var canvas = new SKCanvas(target);
        using var image = SKImage.FromBitmap(bitmap);
        var w = (float)decodeInfo.Width;
        var h = (float)decodeInfo.Height;

        canvas.Scale((float)targetWidth / orientedWidth, (float)targetHeight / orientedHeight);
        canvas.Concat(OrientationMatrix(origin, w, h));
        canvas.DrawImage(image, 0, 0, new SKSamplingOptions(SKFilterMode.Linear, SKMipmapMode.Linear));

        using var oriented = SKImage.FromBitmap(target);

        return oriented.Encode(SKEncodedImageFormat.Png, 100);
    }

    // Codecs may round the requested scale down, so pick the smallest supported size that still covers StoredDimension.
    private static SKSizeI ScaledDecodeSize(SKCodec codec)
    {
        var source = codec.Info;

        if (Math.Max(source.Width, source.Height) <= StoredDimension)
        {
            return new SKSizeI(source.Width, source.Height);
        }

        var scale = (float)StoredDimension / Math.Max(source.Width, source.Height);

        for (var candidate = scale; candidate < 1f; candidate *= 1.25f)
        {
            var size = codec.GetScaledDimensions(candidate);

            if (Math.Max(size.Width, size.Height) >= StoredDimension)
            {
                return size;
            }
        }

        return new SKSizeI(source.Width, source.Height);
    }

    // Maps source pixel (x, y) of a w x h image to its upright position.
    private static SKMatrix OrientationMatrix(SKEncodedOrigin origin, float w, float h) => origin switch
    {
        SKEncodedOrigin.TopRight => new SKMatrix(-1, 0, w, 0, 1, 0, 0, 0, 1),
        SKEncodedOrigin.BottomRight => new SKMatrix(-1, 0, w, 0, -1, h, 0, 0, 1),
        SKEncodedOrigin.BottomLeft => new SKMatrix(1, 0, 0, 0, -1, h, 0, 0, 1),
        SKEncodedOrigin.LeftTop => new SKMatrix(0, 1, 0, 1, 0, 0, 0, 0, 1),
        SKEncodedOrigin.RightTop => new SKMatrix(0, -1, h, 1, 0, 0, 0, 0, 1),
        SKEncodedOrigin.RightBottom => new SKMatrix(0, -1, h, -1, 0, w, 0, 0, 1),
        SKEncodedOrigin.LeftBottom => new SKMatrix(0, 1, 0, -1, 0, w, 0, 0, 1),

        _ => SKMatrix.Identity
    };

    private static bool IsGeneratedKey(string? key) => key is { Length: 36 } && key.EndsWith(".png", StringComparison.Ordinal)
        && Guid.TryParseExact(key[..32], "N", out _);

    private void AddAudit(string id, string actor, string action) => database.AuditEvents.Add(new AuditEvent
    {
        ActorId = actor,
        SubjectId = id,
        Action = action,
        OccurredAtUtc = DateTimeOffset.UtcNow
    });
}