FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS base
WORKDIR /app
EXPOSE 80
EXPOSE 443

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY ["CardGame.API.csproj", "./"]
RUN dotnet restore "./CardGame.API.csproj"
COPY . .
RUN dotnet build "CardGame.API.csproj" -c Release -o /app/build

FROM build AS publish
RUN dotnet publish "CardGame.API.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM base AS final
WORKDIR /app
COPY --from=publish /app/publish .

RUN mkdir -p /app/logs

ENTRYPOINT ["dotnet", "CardGame.API.dll"]
