namespace Partnr.Core.Api;

internal static class RateLimitPolicies
{
    /// <summary>Looking up accounts while typing. Per signed-in user.</summary>
    public const string Suggestions = "suggestions";

    public const int SuggestionsPerMinute = 60;

    /// <summary>
    /// "Forgot password" for everyone together: behind the web app's proxy the API sees one address for every visitor, so a
    /// per-address limit would be a global one anyway. It protects the mail server; each account is also limited to one email a minute.
    /// </summary>
    public const string PasswordReset = "password-reset";

    public const int PasswordResetsPerMinute = 30;

    /// <summary>
    /// Sign-in and sign-up, per client address. Until the proxy chain in front of the API passes the real address on (the
    /// ForwardedHeaders settings), the API sees one address for every visitor, so these act as global caps: enough for normal use, a
    /// brake on password guessing and on sign-up floods. Both are settings (RateLimits:LoginPerMinute, RateLimits:RegisterPerMinute).
    /// </summary>
    public const string Login = "login";

    public const int LoginPerMinute = 30;

    public const string Register = "register";

    public const int RegisterPerMinute = 10;
}
