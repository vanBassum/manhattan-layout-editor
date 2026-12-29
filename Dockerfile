# One image: the API, which also serves the built viewer.
#   docker build -t manhattan .
# It listens on 8080, behind a reverse proxy with https. README.md has the settings it needs.

FROM node:22-alpine AS frontend
WORKDIR /frontend
RUN corepack enable
COPY frontend/package.json frontend/pnpm-lock.yaml frontend/pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/ ./
# Examples that its tests share with those of the backend; the types of the tests are checked in the build.
COPY shared/ /shared/
RUN pnpm build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS backend
WORKDIR /backend
COPY backend/ ./
# The commit, for /api/health and the MCP server to tell which one runs.
ARG REVISION=""
# The frontend is already generated from the committed OpenAPI document.
RUN dotnet publish src/Manhattan.Api -c Release -o /app -p:UseAppHost=false -p:OpenApiGenerateDocuments=false -p:SourceRevisionId=$REVISION

FROM mcr.microsoft.com/dotnet/aspnet:10.0
RUN apt-get update && apt-get install -y --no-install-recommends ngspice && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=backend /app ./
COPY --from=frontend /frontend/dist ./wwwroot
ENV Database__MigrateOnStartup=true
# A measurement can never take all the memory of the server.
ENV Simulation__Ngspice__0=prlimit Simulation__Ngspice__1=--as=1500000000 Simulation__Ngspice__2=ngspice
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "Manhattan.Api.dll"]
