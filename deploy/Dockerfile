FROM mcr.microsoft.com/dotnet/sdk:11.0.101-resolute@sha256:d50f6bd1a60bcc7a16eb0ea542e5663a7ddba5308a35f106c53e5c4465873831 AS sdk
WORKDIR /build
COPY global.json Directory.Build.props Directory.Packages.props NuGet.Config ./

FROM sdk AS metadata-build
COPY tools/PocketMonkey.Tools/PocketMonkey.Tools.csproj tools/PocketMonkey.Tools/packages.lock.json ./tools/PocketMonkey.Tools/
RUN dotnet restore tools/PocketMonkey.Tools --locked-mode

COPY tools/PocketMonkey.Tools/ ./tools/PocketMonkey.Tools/
RUN dotnet build tools/PocketMonkey.Tools -c Release --no-restore
COPY .build/about/build-info.json .build/about/LICENSE .build/about/THIRD-PARTY-NOTICES.txt ./.build/about/
COPY .build/about/inputs/notices/dependency-graph.spdx.json ./.build/about/inputs/notices/

ARG BUILD_VERSION
ARG BUILD_REVISION
ARG BUILD_KIND
ARG BUILD_DIRTY
ARG BUILD_REPOSITORY

RUN MONKEY_PACKAGED_BUILD=1 \
    MONKEY_BUILD_VERSION="${BUILD_VERSION}" \
    MONKEY_BUILD_REVISION="${BUILD_REVISION}" \
    MONKEY_BUILD_KIND="${BUILD_KIND}" \
    MONKEY_BUILD_DIRTY="${BUILD_DIRTY}" \
    MONKEY_BUILD_REPOSITORY="${BUILD_REPOSITORY}" dotnet run --project tools/PocketMonkey.Tools -c Release --no-build -- prepare-about

FROM sdk AS host-build
COPY app/PocketMonkey.Host/PocketMonkey.Host.csproj app/PocketMonkey.Host/packages.lock.json ./app/PocketMonkey.Host/
COPY app/PocketMonkey.Storage/PocketMonkey.Storage.csproj app/PocketMonkey.Storage/packages.lock.json ./app/PocketMonkey.Storage/
COPY app/PocketMonkey.Host/Components/App.razor ./app/PocketMonkey.Host/Components/
RUN dotnet restore app/PocketMonkey.Host/PocketMonkey.Host.csproj --locked-mode

COPY app/PocketMonkey.Host/ ./app/PocketMonkey.Host/
COPY app/PocketMonkey.Storage/ ./app/PocketMonkey.Storage/
COPY --from=metadata-build /build/.build/generated/about/ ./.build/generated/about/
RUN dotnet publish app/PocketMonkey.Host/PocketMonkey.Host.csproj --configuration Release --no-restore --output /publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:11.0.1-resolute@sha256:7307feb1b08419ff3d001b9f0280fbc090f5ec31f8de3caddac5b460e9e284a9

ARG BUILD_VERSION
ARG BUILD_REVISION
ARG BUILD_KIND
ARG BUILD_DIRTY
ARG BUILD_REPOSITORY

LABEL org.opencontainers.image.title="POCKET MONkEY" \
    org.opencontainers.image.description="Self-hosted pocket-money tracking" \
    org.opencontainers.image.version="${BUILD_VERSION}" \
    org.opencontainers.image.revision="${BUILD_REVISION}" \
    org.opencontainers.image.source="${BUILD_REPOSITORY}" \
    org.pocketmonkey.build.kind="${BUILD_KIND}" \
    org.pocketmonkey.build.dirty="${BUILD_DIRTY}"

RUN apt-get update \
    && apt-get install --yes --no-install-recommends curl tini tzdata util-linux \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --uid 10001 --user-group --no-create-home --shell /usr/sbin/nologin pocketmonkey \
    && mkdir /data /exports \
    && chown 10001:10001 /data /exports \
    && chmod 0700 /data /exports

COPY --from=host-build /publish /app

COPY --chmod=755 deploy/entrypoint.sh /app/entrypoint.sh

WORKDIR /app
USER 10001:10001

ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_URLS=http://0.0.0.0:8080 \
    TZ=UTC \
    MONKEY_BUILD_VERSION=${BUILD_VERSION} \
    MONKEY_DATA_PATH=/data \
    MONKEY_DEFAULT_LOCALE=de-DE \
    MONKEY_LOG_LEVEL=Information \
    MONKEY_TRUSTED_PROXIES= \
    USERMAP_UID=10001 \
    USERMAP_GID=10001

EXPOSE 8080
VOLUME /data

HEALTHCHECK --interval=15s --timeout=6s --start-period=20s --retries=3 CMD ["curl", "--fail", "--silent", "--max-time", "5", "http://127.0.0.1:8080/health/ready"]

ENTRYPOINT ["/app/entrypoint.sh"]
