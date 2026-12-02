using System.Globalization;
using System.Security.Claims;
using System.Threading.RateLimiting;
using Partnr.Core.Api;
using Partnr.Core.Api.Internal;
using Partnr.Core.Api.Middleware;
using Partnr.Core.Application;
using Partnr.Core.Application.Interfaces.Services;
using Partnr.Core.Infrastructure;
using Partnr.ServiceDefaults;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.HttpOverrides;
using Scalar.AspNetCore;
using Wolverine;

const string FrontendCorsPolicy = "Frontend";

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();

builder.Services
    .AddApplication()
    .AddInfrastructure(builder.Configuration)
    .AddInternalAuthentication();

builder.Services.AddAuthorizationBuilder()
    .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

// The address of whoever is calling, as far as the proxies in front of the API can tell. X-Forwarded-For is only believed when it
// comes from a trusted proxy, otherwise anyone could pick the address their limit is counted on. By default only the gateway
// next to the API (loopback) is trusted and only its one hop is read, which is the address the gateway saw.
// To get the visitor's own address in production, the reverse proxy in front of the web app must set X-Forwarded-For (replacing
// what the visitor sent), the gateway then appends the web app's address, and these are set to match:
//   ForwardedHeaders:ForwardLimit   how many addresses to read from the right (2 = the web app, then the visitor)
//   ForwardedHeaders:KnownNetworks  the networks of the gateway and the web app, e.g. ["10.0.0.0/8"]
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor;
    options.ForwardLimit = builder.Configuration.GetValue("ForwardedHeaders:ForwardLimit", 1);
    foreach (var network in builder.Configuration.GetSection("ForwardedHeaders:KnownNetworks").Get<string[]>() ?? [])
    {
        options.KnownIPNetworks.Add(System.Net.IPNetwork.Parse(network));
    }
});

var loginPerMinute = builder.Configuration.GetValue("RateLimits:LoginPerMinute", RateLimitPolicies.LoginPerMinute);
var registerPerMinute = builder.Configuration.GetValue("RateLimits:RegisterPerMinute", RateLimitPolicies.RegisterPerMinute);

// Per signed-in user (per address when anonymous); answers 429 with the seconds to wait.
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = (context, _) =>
    {
        // A sliding window does not say when a place frees up; every window here is a minute, so that is the most anyone waits.
        var wait = context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter) ? retryAfter : TimeSpan.FromMinutes(1);
        context.HttpContext.Response.Headers.RetryAfter = ((int)Math.Ceiling(wait.TotalSeconds)).ToString(CultureInfo.InvariantCulture);

        return ValueTask.CompletedTask;
    };
    options.AddPolicy(RateLimitPolicies.Login, context => RateLimitPartition.GetSlidingWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => PerMinute(loginPerMinute)));
    options.AddPolicy(RateLimitPolicies.Register, context => RateLimitPartition.GetSlidingWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => PerMinute(registerPerMinute)));
    options.AddPolicy(RateLimitPolicies.Suggestions, context => RateLimitPartition.GetSlidingWindowLimiter(
        context.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new SlidingWindowRateLimiterOptions
        {
            PermitLimit = RateLimitPolicies.SuggestionsPerMinute,
            Window = TimeSpan.FromMinutes(1),
            SegmentsPerWindow = 6,
            QueueLimit = 0,
        }));
    options.AddPolicy(RateLimitPolicies.PasswordReset, _ => RateLimitPartition.GetFixedWindowLimiter(
        RateLimitPolicies.PasswordReset,
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = RateLimitPolicies.PasswordResetsPerMinute,
            Window = TimeSpan.FromMinutes(1),
            QueueLimit = 0,
        }));
});

// Wolverine looks for handlers in the assembly that called AddWolverine (Infrastructure); the consumers of events live here.
builder.Services.ConfigureWolverine(wolverine => wolverine.Discovery.IncludeAssembly(typeof(Program).Assembly));

builder.Services.AddGrpc();

builder.Services.AddControllers();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();
builder.Services.AddOpenApi();

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(options =>
    options.AddPolicy(FrontendCorsPolicy, policy => policy
        .WithOrigins(allowedOrigins)
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials())); // the browser only sends the auth cookie cross-origin with this

var app = builder.Build();

// `--seed` fills the development database and exits. Never automatic, so tests never get demo accounts.
if (args.Contains("--seed"))
{
    if (!app.Environment.IsDevelopment())
    {
        throw new InvalidOperationException("--seed only works in the Development environment.");
    }

    await app.Services.SeedDevelopmentDataAsync();
    return;
}

// Opt-in via the launch profile: the integration and e2e runs are Development too and must never recreate anything.
if (app.Environment.IsDevelopment() && app.Configuration.GetValue<bool>("Seed:ReseedOnChange"))
{
    await app.Services.ReseedDevelopmentDataIfChangedAsync();
}

app.UseForwardedHeaders(); // first, so everything after sees the visitor's address
app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi().AllowAnonymous();
    app.MapScalarApiReference().AllowAnonymous();
}

app.UseHttpsRedirection();
app.UseCors(FrontendCorsPolicy);
app.UseAuthentication();
app.UseRateLimiter(); // after authentication, so the limit can follow the signed-in user
app.UseAuthorization();

app.MapControllers();
app.MapDefaultEndpoints();
app.MapGrpcService<SessionValidationService>();

app.Run();

static SlidingWindowRateLimiterOptions PerMinute(int limit) => new()
{
    PermitLimit = limit,
    Window = TimeSpan.FromMinutes(1),
    SegmentsPerWindow = 6,
    QueueLimit = 0,
};

// Visible to WebApplicationFactory<Program> in the integration tests.
public partial class Program;
