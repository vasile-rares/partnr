# syntax=docker/dockerfile:1
# One image recipe for every .NET app (Core, Integrations, Notifications, Storage, Gateway):
#   docker build --build-arg PROJECT=Partnr.Core.Api -t partnr-core backend
# Build from backend/ (the context). Settings (connection strings, keys, broker) come in as environment variables.

FROM mcr.microsoft.com/dotnet/sdk:10.0.404 AS build
ARG PROJECT
WORKDIR /src

# Only the project files first: the restore layer is reused until a package or reference changes, not on every code edit.
# No cache mount for the packages: a mount is not part of the layer, so on a machine where the layer comes from a cache but the
# mount is empty (CI) the packages would be missing and `--no-restore` below would fail.
COPY global.json Directory.Build.props Directory.Packages.props ./
COPY --parents src/**/*.csproj ./
RUN dotnet restore "$(find src -name "$PROJECT.csproj")"

COPY src ./src
RUN dotnet publish "$(find src -name "$PROJECT.csproj")" -c Release -o /app --no-restore -p:UseAppHost=false

# Runtime only: no SDK, no compilers. Same runtime version as the one the packages were tested with.
FROM mcr.microsoft.com/dotnet/aspnet:10.0.15 AS final
ARG PROJECT
WORKDIR /app
COPY --from=build /app ./

ENV APP_DLL=$PROJECT.dll \
    ASPNETCORE_HTTP_PORTS=8080
EXPOSE 8080

# Not root: a break-in gets the permissions of `app`, not of the container.
USER $APP_UID
ENTRYPOINT ["sh", "-c", "exec dotnet \"$APP_DLL\""]
