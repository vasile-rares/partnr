using Partnr.Contracts.Sessions;
using Partnr.Gateway.Sessions;
using Partnr.ServiceDefaults;
using Yarp.ReverseProxy.Transforms;

var builder = WebApplication.CreateBuilder(args);

builder.AddServiceDefaults();

builder.Services.AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"))
    .AddTransforms(transforms =>
    {
        // YARP's default replaces X-Forwarded-For with the address of whoever called the gateway (the web app), so the visitor's
        // address, put there by the reverse proxy in front of the web app, would never reach the API's limits. Append keeps it and
        // adds the web app's after it; the API reads as many addresses from the right as ForwardedHeaders:ForwardLimit says.
        transforms.UseDefaultForwarders = false;
        transforms.AddXForwardedFor(action: ForwardedTransformActions.Append);
        transforms.AddXForwardedProto();
        transforms.AddXForwardedHost();
        transforms.AddXForwardedPrefix();
    });

builder.Services.AddInternalAuthOptions();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<InternalTokenIssuer>();

// Sessions belong to the Core service, which holds the accounts.
builder.Services.AddGrpcClient<SessionValidation.SessionValidationClient>(options =>
    options.Address = new Uri(builder.Configuration["Services:Core:GrpcAddress"] ?? throw new InvalidOperationException("Services:Workspaces:GrpcAddress is missing.")));
builder.Services.AddTransient<ISessionValidator, GrpcSessionValidator>();

var app = builder.Build();

// Next's own headers do not reach the answers it proxies, and the gateway is the one door every API answer passes through.
app.Use(async (context, next) =>
{
    context.Response.OnStarting(() =>
    {
        context.Response.Headers.XContentTypeOptions = "nosniff";
        return Task.CompletedTask;
    });
    await next();
});

app.UseWhen(context => context.Request.Path.StartsWithSegments("/api"), api => api.UseMiddleware<SessionMiddleware>());
app.MapDefaultEndpoints();
app.MapReverseProxy();

app.Run();

// Visible to WebApplicationFactory<Program> in the gateway tests.
public partial class Program;
