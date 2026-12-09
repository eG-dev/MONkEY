FROM node:26.14.0-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c AS web-build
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

FROM mcr.microsoft.com/dotnet/sdk:11.0.101-resolute@sha256:6a14ece77c00a311b43289dd63ba7ae5aec70242374648fb9c32e629a1434f7d AS backend-build
WORKDIR /build

COPY global.json Directory.Build.props Directory.Packages.props NuGet.Config ./
COPY app/backend/PocketMonkey.Host/PocketMonkey.Host.csproj app/backend/PocketMonkey.Host/packages.lock.json ./app/backend/PocketMonkey.Host/
COPY app/backend/PocketMonkey.Storage/PocketMonkey.Storage.csproj app/backend/PocketMonkey.Storage/packages.lock.json ./app/backend/PocketMonkey.Storage/
RUN dotnet restore app/backend/PocketMonkey.Host/PocketMonkey.Host.csproj --locked-mode

COPY app/backend/ ./app/backend/
RUN dotnet publish app/backend/PocketMonkey.Host/PocketMonkey.Host.csproj --configuration Release --no-restore --output /publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:11.0.1-resolute@sha256:ec42ae2b180bd5ac1bb71d9aa746edacde13428a75ebc4d859917742a63edc30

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