FROM node:26.15.0-bookworm-slim@sha256:4a5807762790d6e489c993634938788d597859e636be4c5219f4f3690119ba2f AS web-build
WORKDIR /build/app/web

COPY app/web/package.json app/web/package-lock.json ./
RUN npm ci --ignore-scripts

COPY app/web/ ./
COPY .build/about/ /build/.build/about/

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
    MONKEY_BUILD_REPOSITORY="${BUILD_REPOSITORY}" npm run build

FROM mcr.microsoft.com/dotnet/sdk:11.0.101-resolute@sha256:2a660309f71c98a08ed4f643fa97af262918c1ceb692121c05b08ad9b5e36e01 AS backend-build
WORKDIR /build

COPY global.json Directory.Build.props Directory.Packages.props NuGet.Config ./
COPY app/backend/PocketMonkey.Host/PocketMonkey.Host.csproj app/backend/PocketMonkey.Host/packages.lock.json ./app/backend/PocketMonkey.Host/
COPY app/backend/PocketMonkey.Storage/PocketMonkey.Storage.csproj app/backend/PocketMonkey.Storage/packages.lock.json ./app/backend/PocketMonkey.Storage/
RUN dotnet restore app/backend/PocketMonkey.Host/PocketMonkey.Host.csproj --locked-mode

COPY app/backend/ ./app/backend/
RUN dotnet publish app/backend/PocketMonkey.Host/PocketMonkey.Host.csproj --configuration Release --no-restore --output /publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:11.0.1-resolute@sha256:5cc5fe85eb117efd296c76547c44d24ff2aea1e90000a881f0a1c15748efda60

ARG BUILD_VERSION
ARG BUILD_REVISION
ARG BUILD_KIND
ARG BUILD_DIRTY
ARG BUILD_REPOSITORY

LABEL org.opencontainers.image.title="POCKET MONkEY" \
    org.opencontainers.image.description="Self-hosted pocket-money tracking; not ready for production use" \
    org.opencontainers.image.version="${BUILD_VERSION}" \
    org.opencontainers.image.revision="${BUILD_REVISION}" \
    org.opencontainers.image.source="${BUILD_REPOSITORY}" \
    org.pocketmonkey.build.kind="${BUILD_KIND}" \
    org.pocketmonkey.build.dirty="${BUILD_DIRTY}"

RUN apt-get update \
    && apt-get install --yes --no-install-recommends libatomic1 supervisor tini tzdata util-linux \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --uid 10001 --user-group --no-create-home --shell /usr/sbin/nologin pocketmonkey \
    && mkdir /data /exports \
    && chown 10001:10001 /data /exports \
    && chmod 0700 /data /exports

COPY --from=web-build /usr/local/bin/node /usr/local/bin/node
COPY --from=web-build /usr/local/LICENSE /usr/local/share/licenses/node/LICENSE

COPY --from=web-build /build/app/web/dist/web /app/web
COPY --from=backend-build /publish /app/backend

COPY deploy/supervisord.conf deploy/process_events.py /app/
COPY --chmod=755 deploy/start.sh /app/start.sh
COPY --chmod=755 deploy/entrypoint.sh /app/entrypoint.sh

WORKDIR /app
USER 10001:10001

ENV NODE_ENV=production \
    ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_URLS=http://127.0.0.1:5080 \
    MONKEY_BACKEND_URL=http://127.0.0.1:5080 \
    HOST=0.0.0.0 \
    PORT=8080 \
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

HEALTHCHECK --interval=15s --timeout=6s --start-period=20s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:8080/health/ready',{signal:AbortSignal.timeout(5000)}).then(response=>process.exit(response.ok?0:1)).catch(()=>process.exit(1))"]

ENTRYPOINT ["/app/entrypoint.sh"]