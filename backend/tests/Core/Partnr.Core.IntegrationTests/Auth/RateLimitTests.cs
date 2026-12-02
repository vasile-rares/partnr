using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;

namespace Partnr.Core.IntegrationTests.Auth;

[Collection(ApiCollection.Name)]
public sealed class RateLimitTests(ApiFactory factory)
{
    // The API trusts X-Forwarded-For only from a trusted proxy: the loopback address is, like the gateway next to the API.
    private static readonly IPAddress Gateway = IPAddress.Loopback;

    private WebApplicationFactory<Program> Limited(IPAddress peer) => factory.WithWebHostBuilder(builder =>
    {
        builder.UseSetting("RateLimits:LoginPerMinute", "3");
        builder.UseSetting("RateLimits:RegisterPerMinute", "2");
        builder.ConfigureTestServices(services => services.AddSingleton<IStartupFilter>(new PeerAddressFilter(peer)));
    });

    private static HttpClient VisitorAt(WebApplicationFactory<Program> api, string address)
    {
        var client = api.CreateClient();
        client.DefaultRequestHeaders.Add("X-Forwarded-For", address);
        return client;
    }

    private static Task<HttpResponseMessage> WrongLogin(HttpClient client) =>
        client.PostAsJsonAsync("/api/auth/login", new { email = $"nobody-{Guid.NewGuid():N}@example.com", password = "wrong password" });

    [Fact]
    public async Task Login_IsLimitedPerAddress_AndSaysHowLongToWait()
    {
        using var api = Limited(Gateway);
        var busy = VisitorAt(api, "203.0.113.1");
        var statuses = new List<HttpStatusCode>();
        HttpResponseMessage? last = null;

        for (var i = 0; i < 5; i++)
        {
            last = await WrongLogin(busy);
            statuses.Add(last.StatusCode);
        }

        Assert.Equal([.. Enumerable.Repeat(HttpStatusCode.Unauthorized, 3), HttpStatusCode.TooManyRequests, HttpStatusCode.TooManyRequests], statuses);
        var seconds = int.Parse(Assert.Single(last!.Headers.GetValues("Retry-After")));
        Assert.InRange(seconds, 1, 60);
        Assert.Equal(HttpStatusCode.Unauthorized, (await WrongLogin(VisitorAt(api, "203.0.113.2"))).StatusCode);
    }

    [Fact]
    public async Task ASignInThatWorks_CountsToo()
    {
        var email = $"limit-{Guid.NewGuid():N}@example.com";
        var registered = await factory.CreateClient().PostAsJsonAsync("/api/auth/register", new { email, password = "correct horse", fullName = "Limit Test" });
        Assert.Equal(HttpStatusCode.Created, registered.StatusCode);
        using var api = Limited(Gateway);
        var visitor = VisitorAt(api, "203.0.113.3");
        var statuses = new List<HttpStatusCode>();

        for (var i = 0; i < 4; i++)
        {
            statuses.Add((await visitor.PostAsJsonAsync("/api/auth/login", new { email, password = "correct horse" })).StatusCode);
        }

        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.OK, HttpStatusCode.OK, HttpStatusCode.TooManyRequests], statuses);
    }

    [Fact]
    public async Task Register_IsLimitedPerAddress()
    {
        using var api = Limited(Gateway);
        var visitor = VisitorAt(api, "203.0.113.4");
        var statuses = new List<HttpStatusCode>();

        for (var i = 0; i < 3; i++)
        {
            var response = await visitor.PostAsJsonAsync("/api/auth/register", new { email = $"flood-{Guid.NewGuid():N}@example.com", password = "correct horse", fullName = "Flood" });
            statuses.Add(response.StatusCode);
        }

        Assert.Equal([HttpStatusCode.Created, HttpStatusCode.Created, HttpStatusCode.TooManyRequests], statuses);
    }

    [Fact]
    public async Task AnAddressSentByAnUntrustedCaller_IsNotBelieved()
    {
        // Not the gateway: a caller from outside could write anything in X-Forwarded-For to get a fresh allowance each time.
        using var api = Limited(IPAddress.Parse("198.51.100.9"));
        var statuses = new List<HttpStatusCode>();

        for (var i = 0; i < 4; i++)
        {
            statuses.Add((await WrongLogin(VisitorAt(api, $"203.0.113.{100 + i}"))).StatusCode);
        }

        Assert.Equal([.. Enumerable.Repeat(HttpStatusCode.Unauthorized, 3), HttpStatusCode.TooManyRequests], statuses);
    }

    /// <summary>Gives the test server a peer address (it has none), before anything reads the forwarded headers.</summary>
    private sealed class PeerAddressFilter(IPAddress peer) : IStartupFilter
    {
        public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
        {
            app.Use((context, nextMiddleware) =>
            {
                context.Connection.RemoteIpAddress = peer;
                return nextMiddleware(context);
            });
            next(app);
        };
    }
}
